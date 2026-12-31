/**
 * Linking a Mwakete POS till with a one-time code (Dec 2026). For every store.
 *
 * The seller presses "Add a till" and gets a short code. Typed on the till, it
 * is swapped - once, within 10 minutes - for a key that belongs to that till
 * alone. The seller never sees, copies or stores a secret.
 *
 *   createPosTillCode  owner session   -> { code, expiresAt }
 *   pairPosTill        public          { code, name } -> { connectionId, secret, storeName }
 *   listPosTills       owner session   -> the store's tills
 *   removePosTill      owner session   { connectionId }: the till's key stops working at once
 *
 * A till is a row of its own in InventoryConnections, Type 'posTill'. It is
 * accepted by the stock and name/logo sync only (PosStockSync.gs,
 * StoreBrandSync.gs), never by posPush, so a till's key cannot send sales or
 * refunds. Connections made with a Connection ID and Secret keep working.
 * It sees the store's open orders only if the seller switches that on for this
 * till (PosOpenOrders.gs), and can never change one.
 *
 * The code: 8 characters from 32 (about a million million), held only in the
 * script cache, as a hash, and removed when used. Wrong guesses are limited.
 */

var POS_TILL_TYPE = 'posTill';
var POS_TILL_MAX = 30;                       // tills per store
var POS_TILL_CODE_SECONDS = 600;
var POS_TILL_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0 or 1

/** A row whose key may use the stock and name/logo sync. */
function posTillOrPush(row) { return !!row && (row.Type === 'pushApi' || row.Type === POS_TILL_TYPE); }

function posTillCodeKey(code) { return 'postill:' + hubPayloadHash('till-code|' + code); }

/** What a person typed -> the plain 8 characters. */
function posTillCleanCode(raw) { return String(raw == null ? '' : raw).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20); }

function posTillNewCode() {
  // Script-side randomness: a fresh UUID pair, hashed; each byte picks one of 32 characters, so none is favoured.
  var hex = hubPayloadHash(Utilities.getUuid() + '|' + Utilities.getUuid());
  var bytes = Utilities.computeHmacSha256Signature(hex, Utilities.getUuid() + Utilities.getUuid());
  var out = '';
  for (var i = 0; i < 8; i++) out += POS_TILL_CODE_CHARS.charAt((bytes[i] + 256) % 32);
  return out;
}

function posTillRows(owner) {
  return hubRows('InventoryConnections').filter(function (c) { return c.OwnerId === owner.OwnerId && c.Type === POS_TILL_TYPE && c.Status !== 'disconnected'; });
}

/** Makes a code for the signed-in seller's own store. A new code replaces the last one. */
function actionCreatePosTillCode(owner) {
  var off = hubOffFor(owner);
  if (off) return off;
  if (rateLimitHit('ratelimit:postill:new:' + owner.OwnerId, 20, 600)) return hubPushFail('rate_limited', 'Too many codes. Wait a few minutes and try again.');
  if (posTillRows(owner).length >= POS_TILL_MAX) return fail('You can have up to ' + POS_TILL_MAX + ' tills. Remove one you no longer use first.');
  var cache = CacheService.getScriptCache();
  var lastKey = 'postill:last:' + owner.OwnerId;
  var last = cache.get(lastKey);
  if (last) cache.remove(last);
  var code = posTillNewCode();
  var expires = Date.now() + POS_TILL_CODE_SECONDS * 1000;
  var key = posTillCodeKey(code);
  cache.put(key, JSON.stringify({ ownerId: owner.OwnerId, expires: expires }), POS_TILL_CODE_SECONDS);
  cache.put(lastKey, key, POS_TILL_CODE_SECONDS);
  return ok({ code: code.slice(0, 4) + '-' + code.slice(4), expiresAt: expires, seconds: POS_TILL_CODE_SECONDS });
}

/** Swaps a code for this till's own key. Works once. */
function actionPairPosTill(body) {
  if (!posHubEnabled()) return hubPushFail('not_enabled', 'This feature is not switched on.');
  var wrong = function () { return hubPushFail('bad_code', 'That code is not right, or it has expired. Make a new one on mwakete.com.'); };
  // Counted before looking, so guesses cannot outrun the limit. Real pairing is rare.
  if (rateLimitHit('ratelimit:postill:pair', 300, 60)) return hubPushFail('rate_limited', 'Too many tries. Wait a minute and try again.');
  var code = posTillCleanCode(body && body.code);
  if (code.length !== 8) return wrong();
  var name = String((body && body.name) || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40) || 'Till';
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var cache = CacheService.getScriptCache();
    var key = posTillCodeKey(code);
    var held = hubParse(cache.get(key), null);
    if (!held || !(held.expires > Date.now())) return wrong();
    cache.remove(key); // used, whatever happens next
    var owner = findRowById(getSheet('Owners'), 'OwnerId', held.ownerId);
    if (!owner || owner.Status === 'closed') return wrong();
    if (!posStoreOn(owner)) return hubStoreOff();
    if (posTillRows(owner).length >= POS_TILL_MAX) return fail('This store already has ' + POS_TILL_MAX + ' tills. Remove one on mwakete.com first.');
    var id = newId('till');
    var secret = hubNewSecret();
    var settings = { providerName: 'Till: ' + name, accountKey: 'till', rules: hubCleanRules(null, null), keyId: hubKeyId(secret), locationMap: {}, verifiedAt: '', lastSignalAt: '' };
    appendRowFromObject(getInventoryConnectionsSheet(), { ConnectionId: id, OwnerId: owner.OwnerId, Type: POS_TILL_TYPE, Name: name, SettingsJson: JSON.stringify(settings),
      MappingJson: '{}', Mode: 'push', Status: 'pending_setup', CreatedAt: nowIso(), UpdatedAt: nowIso() });
    PropertiesService.getScriptProperties().setProperty(hubSecretKey(id), secret);
    appendAudit({ actorId: owner.OwnerId, actorRole: 'seller', action: 'POS_TILL_ADDED', entityType: 'integration', entityId: id, next: name });
    if (typeof SpreadsheetApp.flush === 'function') SpreadsheetApp.flush();
    return ok({ connectionId: id, secret: secret, storeName: String(owner.StoreName || '') });
  } finally {
    lock.releaseLock();
  }
}

function actionListPosTills(owner) {
  if (hubOffFor(owner)) return ok({ enabled: false, tills: [] });
  return ok({ enabled: true, tills: posTillRows(owner).map(function (row) {
    var s = hubParse(row.SettingsJson, {});
    return { connectionId: row.ConnectionId, name: String(row.Name || 'Till'), addedAt: row.CreatedAt || '', lastSeenAt: s.lastSignalAt || '', showOrders: posTillOrdersOn(row.ConnectionId) };
  }) });
}

/** The till can do nothing from this moment. Its past stock changes stay in the history. */
function actionRemovePosTill(owner, body) {
  var off = hubOffFor(owner);
  if (off) return off;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var row = hubConnectionRow(owner, body.connectionId);
    if (!row || row.Type !== POS_TILL_TYPE || row.Status === 'disconnected') return fail('That till was not found.');
    PropertiesService.getScriptProperties().deleteProperty(hubSecretKey(row.ConnectionId));
    posTillOrdersForget(row.ConnectionId);
    updateRowFromObject(getInventoryConnectionsSheet(), row.__row, { Status: 'disconnected', UpdatedAt: nowIso() });
    appendAudit({ actorId: owner.OwnerId, actorRole: 'seller', action: 'POS_TILL_REMOVED', entityType: 'integration', entityId: row.ConnectionId });
    return ok({});
  } finally {
    lock.releaseLock();
  }
}
