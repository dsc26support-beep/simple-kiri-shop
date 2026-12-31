/**
 * Open online orders on a Mwakete POS till (Dec 2026), so staff at the counter
 * can prepare them and reach the buyer.
 *
 *   setPosTillOrders  owner session   { connectionId, on } : the switch, one per till
 *   posOpenOrders     public          the till's own key signs the request (same
 *                                     envelope as posStockSync): the store's open orders
 *
 * Buyers' details are personal data on a device that stands on a counter:
 *  - OFF for every till until the seller switches it on for that till.
 *  - Only a till linked with a one-time code (PosPairing.gs), never a
 *    Connection ID and Secret, which other systems may hold.
 *  - Only the fields of posOpenOrder below ever leave: first name and phone,
 *    never the family name, email, island, village, address, note or references.
 *  - Only orders whose goods are still in the shop. View only: a till cannot
 *    change an order.
 *  - The store is the one the till's key belongs to, never taken from the request.
 * The Privacy Policy (privacy.html) says the same. Keep them in step.
 *
 * The switch is a Script Property, not a field of the till's row: a till rewrites
 * its row's settings when it checks in, and could put an old "on" back.
 */

var POS_ORDERS_MAX = 50;
var POS_ORDERS_RATE_PER_MINUTE = 20; // for each till

function posTillOrdersKey(connectionId) { return 'POSTILLORDERS_' + connectionId; }
function posTillOrdersOn(connectionId) {
  return PropertiesService.getScriptProperties().getProperty(posTillOrdersKey(connectionId)) === 'on';
}
/** Off, whatever it was. Also called when a till is removed (PosPairing.gs). */
function posTillOrdersForget(connectionId) {
  PropertiesService.getScriptProperties().deleteProperty(posTillOrdersKey(connectionId));
}

function actionSetPosTillOrders(owner, body) {
  var off = hubOffFor(owner);
  if (off) return off;
  var on = body && body.on;
  if (on !== true && on !== false) return fail('Say on or off.');
  var row = hubConnectionRow(owner, body.connectionId);
  if (!row || row.Type !== POS_TILL_TYPE || row.Status === 'disconnected') return fail('That till was not found.');
  if (on) PropertiesService.getScriptProperties().setProperty(posTillOrdersKey(row.ConnectionId), 'on');
  else posTillOrdersForget(row.ConnectionId);
  appendAudit({ actorId: owner.OwnerId, actorRole: 'seller', action: on ? 'POS_TILL_ORDERS_ON' : 'POS_TILL_ORDERS_OFF', entityType: 'integration', entityId: row.ConnectionId });
  return ok({ showOrders: on });
}

/** The first word of a name, for calling it out at the counter. */
function posFirstName(name) {
  return String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().split(/\s+/)[0].slice(0, 30);
}

/** Everything a till ever gets of an order. Add nothing here without the Privacy Policy and the owner. */
function posOpenOrder(o) {
  var items = [];
  try { items = JSON.parse(o.ItemsJson || '[]') || []; } catch (e) { items = []; }
  return {
    orderId: String(o.OrderId),
    createdAt: o.CreatedAt instanceof Date ? o.CreatedAt.toISOString() : String(o.CreatedAt || ''),
    items: items.map(function (i) { return { name: String(i.label || 'Item').slice(0, 200), qty: Number(i.qty) || 0 }; }),
    collect: String(o.DeliveryMethod) === 'pickPay',
    paid: String(o.Status) === 'Paid',
    firstName: posFirstName(o.CustomerName),
    phone: String(o.CustomerPhone || '').replace(/[^0-9+ ()-]/g, '').slice(0, 30)
  };
}

/** The store's orders that still have to leave the shop, oldest first. */
function posOpenOrdersOf(owner) {
  var open = sheetToObjects(getSheet('Orders')).filter(function (o) {
    return o.OwnerId === owner.OwnerId && (o.Status === 'Pending Payment' || o.Status === 'Paid');
  });
  if (!open.length) return [];
  // Sent or handed over in the order room: the goods are gone, though the order is not complete yet.
  var left = {};
  txRows('TxState').forEach(function (s) { if (TX_GOODS_LEFT.indexOf(String(s.FulfilmentState)) !== -1) left[s.OrderId] = true; });
  return open.filter(function (o) { return !left[o.OrderId]; })
    .sort(function (a, b) { return new Date(a.CreatedAt) - new Date(b.CreatedAt); });
}

/** body: { connectionId, timestamp, payload: '{"type":"orders"}', signature }, as in actionPosStockSync. */
function actionPosOpenOrders(body) {
  if (!posHubEnabled()) return hubPushFail('not_enabled', 'This feature is not switched on.');
  var connectionId = hubStr(body && body.connectionId, 60);
  var payloadText = typeof (body && body.payload) === 'string' ? body.payload : '';
  var signature = hubStr(body && body.signature, 100).toLowerCase();
  if (!connectionId || !payloadText || !signature || payloadText.length > 200) return hubPushFail('bad_request', 'connectionId, timestamp, payload and signature are required.');
  var ts = hubParseTime(body.timestamp);
  if (!isFinite(ts)) return hubPushFail('bad_request', 'A valid timestamp is required.');
  // Unknown till, wrong key and wrong kind of connection look the same to the caller.
  var secret = PropertiesService.getScriptProperties().getProperty(hubSecretKey(connectionId));
  var row = secret ? findRowById(getInventoryConnectionsSheet(), 'ConnectionId', connectionId) : null;
  var expected = secret ? hubHmacHex(secret, hubSignedText(connectionId, String(body.timestamp), payloadText)) : '';
  var good = !!row && row.Type === POS_TILL_TYPE && row.Status !== 'disconnected' && hubSafeEqual(expected, signature);
  if (!good) {
    if (rateLimitHit('ratelimit:posorders:bad', HUB_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
    return hubPushFail('invalid_signature', 'The signature is not valid.');
  }
  if (rateLimitHit('ratelimit:posorders:' + connectionId, POS_ORDERS_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
  if (Math.abs(Date.now() - ts) > HUB_TIMESTAMP_WINDOW_MS) return hubPushFail('stale_timestamp', 'The clock on this device is more than 5 minutes out. Fix the date and time, then try again.');
  if (row.Status === 'paused') return hubPushFail('paused', 'This connection is paused on mwakete.com.');
  // A signature for another action must not open this one.
  var p = hubParse(payloadText, null);
  if (!p || typeof p !== 'object' || p.type !== 'orders') return hubPushFail('bad_payload', 'type must be orders.');
  var owner = findRowById(getSheet('Owners'), 'OwnerId', row.OwnerId);
  if (!owner || owner.Status === 'closed') return hubPushFail('invalid_signature', 'The signature is not valid.');
  if (!posStoreOn(owner)) return hubStoreOff();
  if (!posTillOrdersOn(connectionId)) return hubPushFail('orders_off', 'Online orders are not switched on for this till. The store owner can do that on mwakete.com, POS & Integrations.');
  var orders = posOpenOrdersOf(owner);
  return ok({ total: orders.length, orders: orders.slice(0, POS_ORDERS_MAX).map(posOpenOrder) });
}
