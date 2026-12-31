/**
 * Open online orders on a Mwakete POS till (Dec 2026), so staff at the counter
 * can prepare them and reach the buyer.
 *
 *   setPosTillOrders  owner session   { connectionId, on } : the switch, one per till
 *   posOpenOrders     public          the till's own key signs the request (same
 *                                     envelope as posStockSync): the store's open orders
 *   posWaiting        public          signed too: only HOW MANY orders and unread chats wait
 *   posWaitingOwner   owner session   the same, for a till connected with the store account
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
 *  - The two numbers say nothing about a buyer, so every connected till gets
 *    them, also with the switch off (owner, 31 Dec 2026).
 * The Privacy Policy (privacy.html) says the same. Keep them in step.
 *
 * The switch is a Script Property, not a field of the till's row: a till rewrites
 * its row's settings when it checks in, and could put an old "on" back.
 */

var POS_ORDERS_MAX = 50;
var POS_ORDERS_RATE_PER_MINUTE = 20; // for each till
var POS_WAITING_MAX = 1000;          // the till shows 99+ long before this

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

/**
 * Who asks: { error } or { owner, connectionId }.
 * body: { connectionId, timestamp, payload: '{"type":"<type>"}', signature }, as in actionPosStockSync.
 * mayAsk(row): which kinds of connection. bucket: its own limit a minute.
 */
function posTillCaller(body, type, mayAsk, bucket) {
  if (!posHubEnabled()) return { error: hubPushFail('not_enabled', 'This feature is not switched on.') };
  var no = function (code, words) { return { error: hubPushFail(code, words) }; };
  var connectionId = hubStr(body && body.connectionId, 60);
  var payloadText = typeof (body && body.payload) === 'string' ? body.payload : '';
  var signature = hubStr(body && body.signature, 100).toLowerCase();
  if (!connectionId || !payloadText || !signature || payloadText.length > 200) return no('bad_request', 'connectionId, timestamp, payload and signature are required.');
  var ts = hubParseTime(body.timestamp);
  if (!isFinite(ts)) return no('bad_request', 'A valid timestamp is required.');
  // Unknown till, wrong key and wrong kind of connection look the same to the caller.
  var secret = PropertiesService.getScriptProperties().getProperty(hubSecretKey(connectionId));
  var row = secret ? findRowById(getInventoryConnectionsSheet(), 'ConnectionId', connectionId) : null;
  var expected = secret ? hubHmacHex(secret, hubSignedText(connectionId, String(body.timestamp), payloadText)) : '';
  var good = !!row && mayAsk(row) && row.Status !== 'disconnected' && hubSafeEqual(expected, signature);
  if (!good) {
    if (rateLimitHit('ratelimit:' + bucket + ':bad', HUB_RATE_PER_MINUTE, 60)) return no('rate_limited', 'Too many requests. Try again in a minute.');
    return no('invalid_signature', 'The signature is not valid.');
  }
  if (rateLimitHit('ratelimit:' + bucket + ':' + connectionId, POS_ORDERS_RATE_PER_MINUTE, 60)) return no('rate_limited', 'Too many requests. Try again in a minute.');
  if (Math.abs(Date.now() - ts) > HUB_TIMESTAMP_WINDOW_MS) return no('stale_timestamp', 'The clock on this device is more than 5 minutes out. Fix the date and time, then try again.');
  if (row.Status === 'paused') return no('paused', 'This connection is paused on mwakete.com.');
  // A signature for another action must not open this one.
  var p = hubParse(payloadText, null);
  if (!p || typeof p !== 'object' || p.type !== type) return no('bad_payload', 'type must be ' + type + '.');
  var owner = findRowById(getSheet('Owners'), 'OwnerId', row.OwnerId);
  if (!owner || owner.Status === 'closed') return no('invalid_signature', 'The signature is not valid.');
  if (!posStoreOn(owner)) return { error: hubStoreOff() };
  return { owner: owner, connectionId: connectionId };
}

function actionPosOpenOrders(body) {
  var from = posTillCaller(body, 'orders', function (row) { return row.Type === POS_TILL_TYPE; }, 'posorders');
  if (from.error) return from.error;
  if (!posTillOrdersOn(from.connectionId)) return hubPushFail('orders_off', 'Online orders are not switched on for this till. The store owner can do that on mwakete.com, POS & Integrations.');
  var orders = posOpenOrdersOf(from.owner);
  return ok({ total: orders.length, orders: orders.slice(0, POS_ORDERS_MAX).map(posOpenOrder) });
}

/** How many orders wait, and how many chats have something unread. Two numbers: never add a name or a word of a chat. */
function posWaitingOf(owner) {
  var most = function (n) { return Math.min(POS_WAITING_MAX, Number(n) || 0); };
  // No Messages tab yet: nobody has written. The orders must show all the same.
  var chats = SpreadsheetApp.getActive().getSheetByName('Conversations') ? actionGetUnreadCount(owner).unreadCount : 0;
  return ok({ orders: most(posOpenOrdersOf(owner).length), messages: most(chats) });
}
function actionPosWaiting(body) {
  var from = posTillCaller(body, 'waiting', posTillOrPush, 'poswaiting');
  return from.error || posWaitingOf(from.owner);
}
function actionPosWaitingOwner(owner) {
  var off = posHubEnabled() ? hubOffFor(owner) : hubPushFail('not_enabled', 'This feature is not switched on.');
  if (off) return off;
  if (rateLimitHit('ratelimit:poswaiting:own:' + owner.OwnerId, HUB_RATE_PER_MINUTE, 60)) return hubPushFail('rate_limited', 'Too many requests. Try again in a minute.');
  return posWaitingOf(owner);
}
