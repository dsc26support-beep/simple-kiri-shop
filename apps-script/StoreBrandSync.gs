/**
 * Store name and logo, kept in step with the Mwakete POS (Dec 2026).
 *
 * The seller changes the name or logo on mwakete.com (Settings) or in the POS;
 * whichever was changed LAST wins, and the other side picks it up the next time
 * the POS is open and online (about a minute).
 *
 * Security: this is a public action (no seller session) that proves who is
 * calling the same way the POS push API does - the seller's own POS connection
 * (IntegrationHub.gs, type pushApi) and an HMAC-SHA256 signature over
 * connectionId.timestamp.payload, inside a 5 minute window. The signature
 * only ever reaches THAT seller's store, and only these two fields. Off unless
 * POS_HUB is on, like the rest of the hub.
 *
 * Replay: a repeated copy of a signed request is harmless. A change is applied
 * only if it is NEWER than the stamp already on the store, and applying it
 * stamps the store with the time of the change, so the same request cannot win twice.
 *
 * Additive: two new Owners columns (NameUpdatedAt, LogoUpdatedAt), appended
 * past the last header with ensureColumn like every other late field. No row is
 * rewritten; no header moves. Existing stores have no stamp (0) until edited.
 *
 * Request payload (JSON text, signed): { type:'brand', name, nameAt, logoAt,
 *   hasLogo, logo?, wantLogo? }
 *   name/nameAt  the POS's store name and when it was last changed (ms).
 *   logoAt       when the POS's logo was last changed (ms); hasLogo = it has one.
 *   logo         a small PNG/JPEG/WebP data URL; sent only when the POS changed it (or on the first link).
 *                hasLogo:false with a logo means "treat me as empty" - the store's own logo then wins a tie.
 * Reply: the store's name and stamps after applying, plus the store's logo as a
 *   data URL when the store's is newer than the POS's.
 */

var BRAND_MAX_PAYLOAD = 300000;               // characters of signed payload (a 150 KB logo as base64 fits)
var BRAND_MAX_LOGO_IN = 200000;               // characters of data URL accepted from the POS
var BRAND_MAX_LOGO_OUT_BYTES = 1536 * 1024;   // largest stored logo handed back to the POS (it shrinks it again)
var BRAND_RATE_PER_MINUTE = 30;
var BRAND_FUTURE_SKEW_MS = 5 * 60 * 1000;

/** A time from the POS as milliseconds, never in the future beyond clock drift, never negative. */
function brandAt(v, now) {
  var n = Number(v);
  if (!isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), now + BRAND_FUTURE_SKEW_MS);
}

function brandStamp(row, field) {
  var n = Number(row[field]);
  return isFinite(n) && n > 0 ? n : 0;
}

/** The store's logo as { dataUrl } or { none:true } / { tooLarge:true } / { unsupported:true } / { unreadable:true }. */
function brandServerLogo(row) {
  if (!row.LogoUrl) return { none: true };
  var blob = null;
  try {
    var id = String(row.LogoFileId || '');
    if (id && id.indexOf('cld:') !== 0) blob = DriveApp.getFileById(id).getBlob();
    else if (/^https:\/\/res\.cloudinary\.com\//.test(String(row.LogoUrl))) blob = UrlFetchApp.fetch(String(row.LogoUrl), { muteHttpExceptions: false }).getBlob();
  } catch (e) {
    blob = null;
  }
  if (!blob) return { unreadable: true };
  var bytes = blob.getBytes();
  if (bytes.length > BRAND_MAX_LOGO_OUT_BYTES) return { tooLarge: true };
  var type = sniffImageType(bytes);
  if (type !== 'image/png' && type !== 'image/jpeg' && type !== 'image/webp') return { unsupported: true };
  return { dataUrl: 'data:' + type + ';base64,' + Utilities.base64Encode(bytes) };
}

/** Stores a logo sent by the POS. { ok:true } or { error }. Same checks and storage as the seller's own upload. */
function brandApplyLogo(ownersSheet, row, dataUrl, now) {
  var m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+\/]+={0,2})$/.exec(String(dataUrl));
  if (!m || String(dataUrl).length > BRAND_MAX_LOGO_IN) return { error: 'The logo must be a small PNG, JPG or WebP picture.' };
  var bytes;
  try { bytes = Utilities.base64Decode(m[2]); } catch (e) { return { error: 'The logo picture could not be read.' }; }
  // The file's own first bytes decide what it is, not the type the sender claims.
  var kind = sniffImageType(bytes);
  if (kind !== 'image/' + m[1]) return { error: 'The logo must be a small PNG, JPG or WebP picture.' };
  var uploaded = uploadImage(bytes, kind, 'logo_' + row.OwnerId + '_' + Date.now(), getImageFolder);
  var oldFileId = row.LogoFileId;
  updateRowFromObject(ownersSheet, row.__row, { LogoUrl: uploaded.imageUrl, LogoFileId: uploaded.imageFileId, LogoUpdatedAt: now });
  if (oldFileId) deleteStoredImage(oldFileId);
  return { ok: true };
}

function brandRemoveLogo(ownersSheet, row, now) {
  var oldFileId = row.LogoFileId;
  updateRowFromObject(ownersSheet, row.__row, { LogoUrl: '', LogoFileId: '', LogoUpdatedAt: now });
  if (oldFileId) deleteStoredImage(oldFileId);
}

/**
 * body: { connectionId, timestamp, payload (JSON text), signature } - the same envelope as posPush.
 * signature = hex HMAC-SHA256(secret, connectionId + "." + timestamp + "." + payload).
 */
function actionPosBrandSync(body) {
  if (!posHubEnabled()) return hubPushFail('not_enabled', 'This feature is not switched on.');
  var connectionId = hubStr(body && body.connectionId, 60);
  var payloadText = typeof (body && body.payload) === 'string' ? body.payload : '';
  var signature = hubStr(body && body.signature, 100).toLowerCase();
  if (!connectionId || !payloadText || !signature) return hubPushFail('bad_request', 'connectionId, timestamp, payload and signature are required.');
  if (payloadText.length > BRAND_MAX_PAYLOAD) return hubPushFail('too_large', 'The request is too large.');
  var ts = hubParseTime(body.timestamp);
  if (!isFinite(ts)) return hubPushFail('bad_request', 'A valid timestamp is required.');
  // Unknown connection and bad signature look the same to the caller.
  var secret = PropertiesService.getScriptProperties().getProperty(hubSecretKey(connectionId));
  var conRow = secret ? findRowById(getInventoryConnectionsSheet(), 'ConnectionId', connectionId) : null;
  var expected = secret ? hubHmacHex(secret, hubSignedText(connectionId, String(body.timestamp), payloadText)) : '';
  var good = posTillOrPush(conRow) && conRow.Status !== 'disconnected' && hubSafeEqual(expected, signature);
  if (!good) {
    if (rateLimitHit('ratelimit:posbrand:bad', HUB_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
    return hubPushFail('invalid_signature', 'The signature is not valid.');
  }
  if (rateLimitHit('ratelimit:posbrand:' + connectionId, BRAND_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
  var now = Date.now();
  if (Math.abs(now - ts) > HUB_TIMESTAMP_WINDOW_MS) return hubPushFail('stale_timestamp', 'The clock on this device is more than 5 minutes out. Fix the date and time, then try again.');
  if (conRow.Status === 'paused') return hubPushFail('paused', 'This connection is paused on mwakete.com.');
  var p = hubParse(payloadText, null);
  if (!p || typeof p !== 'object' || Array.isArray(p) || hubStr(p.type, 20).toLowerCase() !== 'brand') return hubPushFail('bad_payload', 'type must be brand.');

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    conRow = findRowById(getInventoryConnectionsSheet(), 'ConnectionId', connectionId);
    if (!conRow || conRow.Status === 'disconnected') return hubPushFail('invalid_signature', 'The signature is not valid.');
    var conn = hubConn(conRow);
    var ownersSheet = getSheet('Owners');
    ensureColumn(ownersSheet, 'NameUpdatedAt');
    ensureColumn(ownersSheet, 'LogoUpdatedAt');
    var row = findRowById(ownersSheet, 'OwnerId', conn.ownerId);
    if (!row || row.Status === 'closed') return hubPushFail('invalid_signature', 'The signature is not valid.');
    if (!posStoreOn(row)) return hubStoreOff();
    var stamp = nowIso();
    var patch = { lastSignalAt: stamp };
    if (!conn.settings.verifiedAt) patch.verifiedAt = stamp;
    hubSaveSettings(conn, patch, { Status: conn.status === 'pending_setup' ? 'connected' : conn.status, LastSyncAt: stamp });

    var applied = { name: false, logo: false };
    var out = { serverTime: now };

    // ---- name: the newer change wins; a tie keeps the store's own
    if (p.name !== undefined) {
      var inName = String(p.name == null ? '' : p.name).replace(/[\u0000-\u001f\u007f]/g, '').trim();
      var inNameAt = brandAt(p.nameAt, now);
      if (inName && inName !== String(row.StoreName || '').trim() && inNameAt > brandStamp(row, 'NameUpdatedAt')) {
        var tooLong = storeNameTooLong(inName);
        if (tooLong) {
          out.nameRejected = tooLong.error;
        } else {
          updateRowFromObject(ownersSheet, row.__row, { StoreName: inName, NameUpdatedAt: now });
          invalidateCache(storeCacheKeys(row.StoreSlug));
          applied.name = true;
        }
      }
    }

    // ---- logo
    var inLogoAt = brandAt(p.logoAt, now);
    var storeLogoAt = brandStamp(row, 'LogoUpdatedAt');
    // A store with no logo at all is simply filled in (first link), unless a newer removal is on record.
    var fillEmpty = !row.LogoUrl && !!p.logo && inLogoAt >= storeLogoAt;
    if (p.logo !== undefined && (inLogoAt > storeLogoAt || fillEmpty)) {
      if (p.logo === '') {
        brandRemoveLogo(ownersSheet, row, now);
        invalidateCache(storeCacheKeys(row.StoreSlug));
        applied.logo = true;
      } else {
        var done = brandApplyLogo(ownersSheet, row, p.logo, now);
        if (done.error) out.logoRejected = done.error;
        else { invalidateCache(storeCacheKeys(row.StoreSlug)); applied.logo = true; }
      }
    }

    row = findRowById(ownersSheet, 'OwnerId', conn.ownerId);
    storeLogoAt = brandStamp(row, 'LogoUpdatedAt');
    out.applied = applied;
    out.name = String(row.StoreName || '');
    out.nameAt = brandStamp(row, 'NameUpdatedAt');
    out.logoAt = storeLogoAt;
    out.hasLogo = !!row.LogoUrl;

    // ---- hand the store's logo back when it is newer (or the POS has none and the store does)
    var storeNewer = storeLogoAt > inLogoAt || (storeLogoAt === inLogoAt && !!row.LogoUrl && !p.hasLogo);
    if (!applied.logo && p.wantLogo !== false && storeNewer) {
      if (!row.LogoUrl) {
        if (storeLogoAt > inLogoAt) out.logo = '';
      } else {
        var sl = brandServerLogo(row);
        if (sl.dataUrl) out.logo = sl.dataUrl;
        else if (sl.tooLarge) out.logoNote = 'The logo on mwakete.com is too large to copy. Upload a smaller one there, or set the logo in the POS.';
        else if (sl.unsupported) out.logoNote = 'The logo on mwakete.com is not a PNG, JPG or WebP picture, so it was not copied.';
        else if (sl.unreadable) out.logoNote = 'The logo on mwakete.com could not be read just now.';
      }
    }
    return ok(out);
  } finally {
    lock.releaseLock();
  }
}
