/**
 * Open online orders on a till (PosOpenOrders.gs) on the REAL backend sources.
 * Buyers' details: off until the seller switches it on for that till, never
 * another store's, never more than the agreed fields, gone when the till is
 * removed or the goods have left.
 */
const crypto = require("crypto");
const { makeBox } = require("./lib/gas-harness.js");
let pass = 0,
  fail = 0;
const ok = (n, c, e) => {
  if (c) pass++;
  else fail++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      n +
      (c || e === undefined
        ? ""
        : "  [" + JSON.stringify(e).slice(0, 400) + "]"),
  );
};

const FUT = new Date(Date.now() + 9e8).toISOString();
const ORDER = [
  "OrderId",
  "OwnerId",
  "StoreSlug",
  "CustomerName",
  "CustomerPhone",
  "CustomerEmail",
  "Island",
  "Village",
  "DeliveryAddress",
  "DeliveryMethod",
  "DeliveryCost",
  "Notes",
  "PaymentMethod",
  "PaymentReference",
  "ItemsJson",
  "ItemsSummary",
  "Subtotal",
  "Total",
  "Status",
  "CreatedAt",
  "UpdatedAt",
];
const order = (id, own, name, status, at, over) => {
  const o = Object.assign(
    {
      OrderId: id,
      OwnerId: own,
      StoreSlug: own,
      CustomerName: name,
      CustomerPhone: "+686 7300 1234",
      CustomerEmail: "secret@mail.test",
      Island: "SecretIsland",
      Village: "SecretVillage",
      DeliveryAddress: "SecretAddress",
      DeliveryMethod: "pickPay",
      DeliveryCost: 0,
      Notes: "SecretNote",
      PaymentMethod: "SecretMethod",
      PaymentReference: "SecretRef",
      ItemsJson: JSON.stringify([
        {
          productId: "p1",
          variantId: "v1",
          label: "Rice",
          qty: 2,
          unitPrice: 5,
          lineTotal: 10,
        },
      ]),
      ItemsSummary: "2x Rice",
      Subtotal: 10,
      Total: 10,
      Status: status,
      CreatedAt: at,
      UpdatedAt: at,
    },
    over,
  );
  return ORDER.map((k) => o[k]);
};
const box = makeBox({
  Owners: [
    ["OwnerId", "StoreSlug", "StoreName", "Status", "Email", "StoreType"],
    ["own_a", "a", "Alpha", "active", "a@x.test", ""],
    ["own_b", "b", "Beta", "active", "b@x.test", ""],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-a", "own_a", "", FUT],
    ["tok-b", "own_b", "", FUT],
  ],
  Products: [['ProductId', 'OwnerId', 'StoreSlug', 'Name', 'Category', 'ListingType', 'Status'], ['p1', 'own_a', 'a', 'Rice', 'food', 'product', 'active']],
  Variants: [['VariantId', 'ProductId', 'OwnerId', 'Label', 'Price', 'SKU', 'StockQty', 'Status'], ['v1', 'p1', 'own_a', 'Std', 5, '', 10, 'active']],
  Orders: [
    ORDER,
    order("A-2", "own_a", "Tia Secretfamily", "Paid", "2026-12-30T02:00:00Z", {
      DeliveryMethod: "truck",
    }),
    order(
      "A-1",
      "own_a",
      "  Ioane   Secretfamily ",
      "Pending Payment",
      "2026-12-30T01:00:00Z",
    ),
    order("A-done", "own_a", "Done", "Fulfilled", "2026-12-29T01:00:00Z"),
    order("A-gone", "own_a", "Cancelled", "Cancelled", "2026-12-29T01:00:00Z"),
    order("A-sent", "own_a", "Sent", "Paid", "2026-12-29T01:00:00Z"),
    order("B-1", "own_b", "Bwere", "Paid", "2026-12-30T01:00:00Z"),
  ],
  TxState: [
    ["OrderId", "Flow", "FulfilmentState"],
    ["A-sent", "v1", "handed_over"],
    ["A-2", "v1", "preparing"],
  ],
});
box.ContentService = {
  createTextOutput: (s) => ({
    s,
    setMimeType() {
      return this;
    },
  }),
  MimeType: { JSON: "json" },
};
const post = (body) => {
  Object.keys(box.__cache).forEach((k) => {
    if (k.startsWith("ratelimit")) delete box.__cache[k];
  });
  return JSON.parse(
    box.doPost({ postData: { contents: JSON.stringify(body) } }).s,
  );
};
const as = (token, action, body) =>
  post(Object.assign({ action, token }, body));
const sign = (till, payload, o = {}) => {
  const text = JSON.stringify(payload),
    ts = o.ts || Date.now();
  const signature = crypto
    .createHmac("sha256", o.secret || till.secret)
    .update(`${till.connectionId}.${ts}.${text}`)
    .digest("hex");
  return {
    action: o.action || "posOpenOrders",
    connectionId: till.connectionId,
    timestamp: ts,
    payload: o.swap || text,
    signature,
  };
};
const ask = (till, o) => post(sign(till, { type: "orders" }, o));
const link = (token, name) =>
  post({
    action: "pairPosTill",
    code: as(token, "createPosTillCode").code,
    name,
  });

box.__props.POS_HUB = "on";
const till = link("tok-a", "Counter"),
  other = link("tok-a", "Back room"),
  theirs = link("tok-b", "Beta till");
const shown = (id) =>
  as("tok-a", "listPosTills").tills.find((t) => t.connectionId === id)
    .showOrders;

/* ---- off unless the seller says so ---- */
let r = ask(till);
ok(
  "a new till gets no orders",
  !r.ok && r.code === "orders_off" && !r.orders,
  r,
);
ok("the list of tills says it is off", shown(till.connectionId) === false);
ok(
  "only a clear on or off is taken",
  !as("tok-a", "setPosTillOrders", {
    connectionId: till.connectionId,
    on: "false",
  }).ok && ask(till).code === "orders_off",
);
ok(
  "another seller cannot switch it on",
  !as("tok-b", "setPosTillOrders", {
    connectionId: till.connectionId,
    on: true,
  }).ok && ask(till).code === "orders_off",
);
ok(
  "nor somebody without a session",
  !post({
    action: "setPosTillOrders",
    connectionId: till.connectionId,
    on: true,
  }).ok && ask(till).code === "orders_off",
);
r = as("tok-a", "setPosTillOrders", {
  connectionId: till.connectionId,
  on: true,
});
ok(
  "the seller switches it on for one till",
  r.ok && r.showOrders === true && shown(till.connectionId) === true,
  r,
);
ok(
  "...and the other till still gets nothing",
  shown(other.connectionId) === false && ask(other).code === "orders_off",
);
ok(
  "the change is in the audit log",
  box.__sheets.Audit_Log.objects().some(
    (a) =>
      a.Action === "POS_TILL_ORDERS_ON" && a.EntityId === till.connectionId,
  ),
);

/* ---- what comes ---- */
r = ask(till);
ok(
  "open orders, oldest first; not completed, cancelled or already handed over",
  r.ok && r.total === 2 && r.orders.map((o) => o.orderId).join() === "A-1,A-2",
  r,
);
ok(
  "exactly the agreed fields",
  JSON.stringify(Object.keys(r.orders[0])) ===
    JSON.stringify([
      "orderId",
      "createdAt",
      "items",
      "collect",
      "paid",
      "firstName",
      "phone",
    ]) &&
    JSON.stringify(Object.keys(r.orders[0].items[0])) === '["name","qty"]',
  r.orders[0],
);
ok("first name only", r.orders.map((o) => o.firstName).join() === "Ioane,Tia");
ok(
  "nothing else about the buyer, in any field",
  !/secret/i.test(JSON.stringify(r)),
  r,
);
ok(
  "pick-up or delivery, paid or not",
  r.orders[0].collect === true &&
    r.orders[0].paid === false &&
    r.orders[1].collect === false &&
    r.orders[1].paid === true,
);
ok(
  "items and phone",
  r.orders[0].items[0].name === "Rice" &&
    r.orders[0].items[0].qty === 2 &&
    r.orders[0].phone === "+686 7300 1234",
);
ok(
  "a name cannot carry markup",
  box.posFirstName("<img src=x> Tia") === "img" &&
    box.posFirstName(null) === "" &&
    box.posFirstName("x".repeat(99)).length === 30,
);

/* ---- who may ask ---- */
as("tok-b", "setPosTillOrders", {
  connectionId: theirs.connectionId,
  on: true,
});
ok(
  "another store's till sees only its own store",
  ask(theirs)
    .orders.map((o) => o.orderId)
    .join() === "B-1",
);
ok(
  "a request cannot name another store",
  post(
    Object.assign(
      sign(theirs, { type: "orders", ownerId: "own_a", storeSlug: "a" }),
      { ownerId: "own_a", storeSlug: "a" },
    ),
  ).orders.every((o) => o.orderId === "B-1"),
);
ok(
  "a wrong key is refused",
  ask(till, { secret: "nope" }).code === "invalid_signature",
);
ok(
  "another till's key is refused",
  ask(till, { secret: theirs.secret }).code === "invalid_signature",
);
ok(
  "a changed payload is refused",
  ask(till, { swap: '{"type":"orders","x":1}' }).code === "invalid_signature",
);
ok(
  "an old request is refused",
  ask(till, { ts: Date.now() - 6 * 60000 }).code === "stale_timestamp",
);
ok(
  "a signed stock request does not open orders",
  post(sign(till, { type: "stock", changes: [] })).code === "bad_payload",
);
ok(
  "and a signed orders request does not touch stock",
  post(sign(till, { type: "orders" }, { action: "posStockSync" })).code ===
    "bad_payload",
);
const c = box.actionCreatePosConnection(box.__sheets.Owners.objects()[0], {
  name: "Other system",
});
box.__props["POSTILLORDERS_" + c.connectionId] = "on";
ok(
  "a Connection ID and Secret never gets orders",
  ask({ connectionId: c.connectionId, secret: c.secret }).code ===
    "invalid_signature" &&
    !as("tok-a", "setPosTillOrders", { connectionId: c.connectionId, on: true })
      .ok,
);
let last;
for (let i = 0; i < 40; i++)
  last = JSON.parse(
    box.doPost({
      postData: { contents: JSON.stringify(sign(till, { type: "orders" })) },
    }).s,
  );
ok("asking too often is stopped", last.code === "rate_limited", last);

/* ---- how many wait: two numbers, for every connected till ---- */
{
  box.__sheets.Conversations = undefined;
  const tab = box.SpreadsheetApp.getActive().insertSheet("Conversations");
  tab.grid = [
    ["ConversationId", "OwnerId", "CustomerId", "CustomerName", "Status", "UnreadByVendor", "LastMessageAt", "CreatedAt", "LastMessagePreview"],
    ["c1", "own_a", "x", "Secretname", "open", "true", "2026-12-30", "", "secret words"],
    ["c2", "own_a", "y", "Secretname", "open", "false", "2026-12-30", "", "secret words"],
    ["c3", "own_a", "z", "Secretname", "deleted", "true", "2026-12-30", "", "secret words"],
    ["c4", "own_b", "x", "Secretname", "open", "true", "2026-12-30", "", "secret words"],
  ];
  const waiting = (t, o) => post(sign(t, { type: "waiting" }, Object.assign({ action: "posWaiting" }, o)));
  r = waiting(till);
  ok("a till gets how many orders and unread chats wait", r.ok && r.orders === 2 && r.messages === 1, r);
  ok("...two numbers and nothing else", Object.keys(r).sort().join() === "messages,ok,orders" && !/secret/i.test(JSON.stringify(r)), r);
  r = waiting(other);
  ok("also with the switch for buyers' details off", ask(other).code === "orders_off" && r.ok && r.orders === 2, r);
  r = waiting(theirs);
  ok("another store's till gets its own", r.ok && r.orders === 1 && r.messages === 1, r);
  ok("a wrong key gets nothing", waiting(till, { secret: "x".repeat(40) }).code === "invalid_signature");
  ok(
    "a signature for one question does not open the other",
    post(sign(till, { type: "orders" }, { action: "posWaiting" })).code === "bad_payload" && post(sign(till, { type: "waiting" })).code === "bad_payload",
  );
  ok("an old request is refused", waiting(till, { ts: Date.now() - 3600000 }).code === "stale_timestamp");
  r = as("tok-a", "posWaitingOwner");
  ok("a till connected with the store account gets the same", r.ok && r.orders === 2 && r.messages === 1, r);
  ok("...and nobody without a session", !post({ action: "posWaitingOwner" }).ok);
  box.__props.POS_HUB = "off";
  ok("POS_HUB off: neither", waiting(till).code === "not_enabled" && as("tok-a", "posWaitingOwner").code === "not_enabled");
  box.__props.POS_HUB = "on";
}

/* ---- it stops at once ---- */
post(sign(till, { type: "stock", changes: [] }, { action: "posStockSync" })); // the till checks in, which rewrites its row
as("tok-a", "setPosTillOrders", { connectionId: till.connectionId, on: false });
ok(
  "switched off: nothing at once",
  ask(till).code === "orders_off" && shown(till.connectionId) === false,
);
post(sign(till, { type: "stock", changes: [] }, { action: "posStockSync" }));
ok(
  "a till that checks in does not switch it back on",
  ask(till).code === "orders_off",
);
as("tok-a", "setPosTillOrders", { connectionId: till.connectionId, on: true });
as("tok-a", "removePosTill", { connectionId: till.connectionId });
ok(
  "a removed till gets nothing, and its switch is forgotten",
  ask(till).code === "invalid_signature" &&
    !("POSTILLORDERS_" + till.connectionId in box.__props),
);
as("tok-b", "setPosTillOrders", {
  connectionId: theirs.connectionId,
  on: true,
});
box.__props.POS_HUB = "off";
ok("POS_HUB off: nothing for anybody", ask(theirs).code === "not_enabled");
box.__props.POS_HUB = "on";
const many = box.__sheets.Orders;
for (let i = 0; i < 60; i++)
  many.appendRow(
    order("B-x" + i, "own_b", "Many", "Paid", "2026-12-31T00:00:00Z"),
  );
r = ask(theirs);
ok(
  "at most 50 at a time, with the real total",
  r.orders.length === 50 && r.total === 61,
);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
