/**
 * One stock count for the online store and every Mwakete POS till (Dec 2026).
 *
 * A till never sends a count. It sends what CHANGED on it ("2 fewer of this
 * variety") and gets every current count back. Changes from several tills and
 * from online orders therefore add up; none can overwrite another.
 *
 * Exactly once: each change carries the till's own id. The id is written to the
 * stock ledger (StockMovements.ReferenceId = 'till_<id>') with the movement, so
 * a till that never heard the answer can send the same change again safely.
 *
 * Two ways to prove who is calling, one behaviour:
 *   posStockSync       public; the till's own key (PosPairing.gs) or the seller's POS connection signs the
 *                      request (same envelope as posPush / posBrandSync). For
 *                      any till, whoever is signed in on it. Off unless POS_HUB = on.
 *   posStockSyncOwner  the seller's normal owner session.
 * Both need POS_HUB = on and the store itself not switched off (hubOffFor in IntegrationHub.gs).
 *
 * Payload: { type:'stock', changes:[{ id, variantId, delta }], rev }
 * Reply:   { rev, unchanged:true } when nothing differs from the till's rev, else
 *          { rev, items:[...] }, and results:{ <id>: 'applied'|'repeat'|'short'|'untracked'|'unknown' }.
 *
 * A shop sale is a fact: stock stops at 0 rather than refusing it ('short').
 * Additive: no new tab or column.
 */

var POS_STOCK_MAX_CHANGES = 200;
var POS_STOCK_MAX_PAYLOAD = 60000;
var POS_STOCK_RATE_PER_MINUTE = 240;          // shared by all tills on one connection
var POS_STOCK_SIGNAL_EVERY_MS = 5 * 60 * 1000; // a poll writes "last seen" at most this often

/** Whitelists the payload. { changes, rev } or { error }. */
function posStockInput(p) {
  var list = Array.isArray(p && p.changes) ? p.changes : [];
  if (list.length > POS_STOCK_MAX_CHANGES) return { error: 'Send at most ' + POS_STOCK_MAX_CHANGES + ' changes at a time.' };
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var c = list[i] || {};
    var id = String(c.id || '');
    var delta = Number(c.delta);
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) return { error: 'Change ' + (i + 1) + ' has no valid id.' };
    if (!isFinite(delta) || !delta || Math.floor(delta) !== delta || Math.abs(delta) > 1000000) return { error: 'Change ' + (i + 1) + ' needs a whole number that is not 0.' };
    out.push({ id: id, variantId: hubStr(c.variantId, 80), delta: delta });
  }
  return { changes: out, rev: hubStr(p && p.rev, 80), answers: categoryAnswersOf(p && p.answers) };
}

/** The till change ids already in the ledger, as { 'till_x': true }. Reads one column. */
function posStockSeen() {
  var sheet = getStockMovementsSheet();
  var col = getHeaders(sheet).indexOf('ReferenceId') + 1;
  var seen = {};
  var rows = sheet.getLastRow() - 1;
  if (col < 1 || rows < 1) return seen;
  sheet.getRange(2, col, rows, 1).getValues().forEach(function (r) {
    if (String(r[0]).indexOf('till_') === 0) seen[r[0]] = true;
  });
  return seen;
}

/** Applies the changes. The caller holds the lock. */
function posStockApply(owner, changes, locationId, source) {
  var results = {};
  if (!changes.length) return results;
  var sheet = getSheet('Variants');
  ensureInventoryColumns(sheet);
  var byId = {};
  sheetToObjects(sheet).forEach(function (v) {
    if (v.OwnerId === owner.OwnerId && v.Status !== 'deleted') { v.__sheet = sheet; byId[v.VariantId] = v; }
  });
  var seen = posStockSeen();
  var moved = false;
  changes.forEach(function (c) {
    var ref = 'till_' + c.id;
    if (seen[ref]) { results[c.id] = 'repeat'; return; }
    var v = byId[c.variantId];
    if (!v) { results[c.id] = 'unknown'; return; }
    seen[ref] = true;
    if (!isStockTracked(v)) { results[c.id] = 'untracked'; return; }
    var d = applyStockDelta(owner, v, locationId, c.delta, 'EXTERNAL_SYNC', source, ref, 'Changed on a Mwakete POS till', { fact: true });
    if (!d.applied) {
      // Already at 0. Recorded all the same: sent again after a restock, it must not count then.
      recordStockMovements([{ OwnerId: owner.OwnerId, ProductId: v.ProductId, VariantId: v.VariantId, Quantity: 0, MovementType: 'EXTERNAL_SYNC',
        PreviousStock: d.before, NewStock: d.after, PreviousReserved: reservedOf(v), NewReserved: reservedOf(v), Source: source, ReferenceId: ref, UserId: 'system',
        Notes: 'Sold on a till, but online stock was already 0', LocationId: locationId }]);
    }
    moved = true;
    results[c.id] = d.shortfall ? 'short' : 'applied';
  });
  if (moved) invalidateCache([storeProductsCacheKey(owner.StoreSlug)]);
  return results;
}

/** Every variety the store has, with its current count (stock null = not counted). */
function posStockItems(owner) {
  var products = {};
  sheetToObjects(getSheet('Products')).forEach(function (p) {
    if (p.OwnerId === owner.OwnerId && p.Status !== 'deleted' && listingTypeOfRow(p) === 'product') products[p.ProductId] = p;
  });
  return sheetToObjects(getSheet('Variants')).filter(function (v) {
    return v.OwnerId === owner.OwnerId && v.Status === 'active' && products[v.ProductId];
  }).map(function (v) {
    var p = products[v.ProductId];
    return { variantId: v.VariantId, productId: v.ProductId, name: String(p.Name || ''), label: String(v.Label || ''), price: Number(v.Price) || 0,
      sku: String(v.SKU || ''), barcode: String(v.Barcode || ''), category: categoryIdOf(p.Category), imageUrl: String(p.ImageUrl || ''),
      stock: isStockTracked(v) ? physicalOf(v) : null, held: reservedOf(v), categoryAsk: categoryAskForTill(p) };
  });
}

/** One round: apply, then answer with the counts. */
function posStockRound(owner, input, locationId, source) {
  var results = {};
  if (input.changes.length || input.answers.length) {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      results = posStockApply(owner, input.changes, locationId, source);
      applyCategoryAnswers(owner, input.answers);
      // Written before another till may take the lock.
      if (typeof SpreadsheetApp.flush === 'function') SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
  }
  var items = posStockItems(owner);
  var rev = hubPayloadHash(JSON.stringify(items));
  var out = { rev: rev, results: results };
  if (input.answers.length) out.answered = true;
  if (input.rev && input.rev === rev) out.unchanged = true; else out.items = items;
  return ok(out);
}

function actionPosStockSyncOwner(owner, body) {
  var off = posHubEnabled() ? hubOffFor(owner) : hubPushFail('not_enabled', 'This feature is not switched on.');
  if (off) return off;
  var input = posStockInput(body);
  if (input.error) return fail(input.error);
  if (rateLimitHit('ratelimit:posstock:own:' + owner.OwnerId, POS_STOCK_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
  return posStockRound(owner, input, DEFAULT_LOCATION_ID, 'Mwakete POS');
}

/** body: { connectionId, timestamp, payload (JSON text), signature }, as in actionPosPush. */
function actionPosStockSync(body) {
  if (!posHubEnabled()) return hubPushFail('not_enabled', 'This feature is not switched on.');
  var connectionId = hubStr(body && body.connectionId, 60);
  var payloadText = typeof (body && body.payload) === 'string' ? body.payload : '';
  var signature = hubStr(body && body.signature, 100).toLowerCase();
  if (!connectionId || !payloadText || !signature) return hubPushFail('bad_request', 'connectionId, timestamp, payload and signature are required.');
  if (payloadText.length > POS_STOCK_MAX_PAYLOAD) return hubPushFail('too_large', 'The request is too large.');
  var ts = hubParseTime(body.timestamp);
  if (!isFinite(ts)) return hubPushFail('bad_request', 'A valid timestamp is required.');
  // Unknown connection and bad signature look the same to the caller.
  var secret = PropertiesService.getScriptProperties().getProperty(hubSecretKey(connectionId));
  var row = secret ? findRowById(getInventoryConnectionsSheet(), 'ConnectionId', connectionId) : null;
  var expected = secret ? hubHmacHex(secret, hubSignedText(connectionId, String(body.timestamp), payloadText)) : '';
  var good = posTillOrPush(row) && row.Status !== 'disconnected' && hubSafeEqual(expected, signature);
  if (!good) {
    if (rateLimitHit('ratelimit:posstock:bad', HUB_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
    return hubPushFail('invalid_signature', 'The signature is not valid.');
  }
  if (rateLimitHit('ratelimit:posstock:' + connectionId, POS_STOCK_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
  if (Math.abs(Date.now() - ts) > HUB_TIMESTAMP_WINDOW_MS) return hubPushFail('stale_timestamp', 'The clock on this device is more than 5 minutes out. Fix the date and time, then try again.');
  if (row.Status === 'paused') return hubPushFail('paused', 'This connection is paused on mwakete.com.');
  var p = hubParse(payloadText, null);
  if (!p || typeof p !== 'object' || Array.isArray(p) || hubStr(p.type, 20).toLowerCase() !== 'stock') return hubPushFail('bad_payload', 'type must be stock.');
  var input = posStockInput(p);
  if (input.error) return hubPushFail('bad_payload', input.error);

  var conn = hubConn(row);
  var owner = findRowById(getSheet('Owners'), 'OwnerId', conn.ownerId);
  if (!owner || owner.Status === 'closed') return hubPushFail('invalid_signature', 'The signature is not valid.');
  if (!posStoreOn(owner)) return hubStoreOff();
  var last = hubParseTime(conn.settings.lastSignalAt);
  if (!isFinite(last) || Date.now() - last > POS_STOCK_SIGNAL_EVERY_MS) {
    var stamp = nowIso();
    var patch = { lastSignalAt: stamp };
    if (!conn.settings.verifiedAt) patch.verifiedAt = stamp;
    hubSaveSettings(conn, patch, { Status: conn.status === 'pending_setup' ? 'connected' : conn.status, LastSyncAt: stamp });
  }
  return posStockRound(owner, input, hubSaleLocation(conn, ''), conn.provider);
}
