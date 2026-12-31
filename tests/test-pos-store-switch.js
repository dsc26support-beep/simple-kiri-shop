/**
 * POS & Integrations on or off for ONE store (IntegrationHub.gs, posStoreOn / hubOffFor) on the REAL backend sources.
 * Off: every door of that store is closed, also for a till connected with the store's sign-in. The other store notices
 * nothing. On again: the links still work, and a sale made meanwhile counts once.
 * The last part reads the sources: an action that forgets to ask makes this test fail.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { makeBox } = require("./lib/gas-harness.js");
let pass = 0,
  fail = 0;
const ok = (n, c, e) => {
  if (c) pass++;
  else fail++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      n +
      (c || e === undefined ? "" : "  [" + JSON.stringify(e) + "]"),
  );
};

const FUT = new Date(Date.now() + 9e8).toISOString();
const box = makeBox({
  Owners: [
    [
      "OwnerId",
      "StoreSlug",
      "StoreName",
      "Status",
      "Email",
      "StoreType",
      "LogoUrl",
      "LogoFileId",
    ],
    ["own_a", "a", "Alpha", "active", "a@example.com", "", "", ""],
    ["own_b", "b", "Beta", "active", "b@example.com", "", "", ""],
    ["own_z", "z", "Old", "closed", "z@example.com", "", "", ""],
    ["own_m", "m", "Mwakete", "active", "admin@example.com", "", "", ""],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-a", "own_a", "", FUT],
    ["tok-b", "own_b", "", FUT],
    ["tok-m", "own_m", "", FUT],
  ],
  Products: [
    [
      "ProductId",
      "OwnerId",
      "StoreSlug",
      "Name",
      "Category",
      "ListingType",
      "Status",
    ],
    ["p1", "own_a", "a", "Rice", "food", "product", "active"],
    ["p2", "own_b", "b", "Tea", "food", "product", "active"],
  ],
  Variants: [
    [
      "VariantId",
      "ProductId",
      "OwnerId",
      "Label",
      "Price",
      "SKU",
      "StockQty",
      "Status",
    ],
    ["v1", "p1", "own_a", "Std", 5, "R1", 10, "active"],
    ["v2", "p2", "own_b", "Std", 5, "T1", 10, "active"],
  ],
  Orders: [
    [
      "OrderId",
      "OwnerId",
      "Status",
      "Total",
      "CreatedAt",
      "CustomerName",
      "CustomerPhone",
      "DeliveryMethod",
      "ItemsJson",
    ],
    [
      "ord1",
      "own_a",
      "Pending Payment",
      5,
      "2026-12-30T00:00:00Z",
      "Tere",
      "73000001",
      "pickPay",
      "[]",
    ],
  ],
});
box.__props.POS_HUB = "on";
box.__props.ADMIN_EMAILS = "admin@example.com";
box.ContentService = {
  createTextOutput: (s) => ({
    s,
    setMimeType() {
      return this;
    },
  }),
  MimeType: { JSON: "json" },
};
const http = (b) => {
  for (const k of Object.keys(box.__cache))
    if (k.includes("ratelimit")) delete box.__cache[k];
  return JSON.parse(
    box.doPost({ postData: { contents: JSON.stringify(b) } }).s,
  );
};
const as = (token, action, b) => http(Object.assign({ action, token }, b));
const signed = (t, action, payload) => {
  const text = JSON.stringify(payload),
    ts = Date.now();
  return http({
    action,
    connectionId: t.connectionId,
    timestamp: ts,
    payload: text,
    signature: crypto
      .createHmac("sha256", t.secret)
      .update(`${t.connectionId}.${ts}.${text}`)
      .digest("hex"),
  });
};
const stock = (id) =>
  Number(
    box.__sheets.Variants.objects().find((v) => v.VariantId === id).StockQty,
  );
const ownerRow = (id) =>
  box.__sheets.Owners.objects().find((o) => o.OwnerId === id);
const link = (token) =>
  http({
    action: "pairPosTill",
    name: "Front",
    code: as(token, "createPosTillCode").code,
  });
const sale = (id, v) => ({
  type: "stock",
  changes: [{ id: "switch-" + id, variantId: v, delta: -1 }],
});
const off = (r) =>
  r.ok === false && r.code === "not_enabled" && r.scope === "store";
const audit = () =>
  (
    box.__sheets.ListingAudit ||
    box.__sheets.AuditLog ||
    Object.entries(box.__sheets).find(([n]) => /audit/i.test(n))[1]
  ).objects();

/* ---------- every store starts on ---------- */
const tillA = link("tok-a"),
  tillB = link("tok-b");
as("tok-a", "setPosTillOrders", { connectionId: tillA.connectionId, on: true });
const push = as("tok-a", "createPosConnection", { name: "Other system" });
ok(
  "a store that nobody touched is on",
  tillA.ok &&
    tillB.ok &&
    signed(tillA, "posStockSync", sale("first-a", "v1")).ok &&
    stock("v1") === 9,
);
ok("and its row got no new value", !ownerRow("own_a").PosSwitch);
let list = as("tok-m", "adminListPosStores");
const inList = (id) => list.stores.find((s) => s.ownerId === id);
ok(
  "the admin sees every open store (not the admin's own account), with its tills and systems",
  list.ok &&
    list.stores.length === 2 &&
    inList("own_a").tills === 1 &&
    inList("own_a").systems === 1 &&
    inList("own_a").on === true &&
    !!inList("own_a").lastSeenAt,
  list,
);
ok(
  "no key or secret in the list",
  !JSON.stringify(list).includes(tillA.secret) &&
    !JSON.stringify(list).includes(push.secret),
);

/* ---------- who may use the switch ---------- */
ok(
  "a seller cannot see or use it, not even for the own store",
  !as("tok-a", "adminListPosStores").ok &&
    !as("tok-a", "adminSetPosStore", {
      ownerId: "own_a",
      on: false,
      reason: "test",
    }).ok,
);
ok(
  "nobody without a sign-in",
  !http({
    action: "adminSetPosStore",
    ownerId: "own_a",
    on: false,
    reason: "test",
  }).ok && box.posStoreOn(ownerRow("own_a")),
);
ok(
  "switching off needs a reason",
  !as("tok-m", "adminSetPosStore", { ownerId: "own_a", on: false }).ok,
);
ok(
  "on or off must be said",
  !as("tok-m", "adminSetPosStore", { ownerId: "own_a", reason: "test" }).ok,
);
ok(
  "an unknown or closed store is refused",
  !as("tok-m", "adminSetPosStore", {
    ownerId: "own_z",
    on: false,
    reason: "test",
  }).ok &&
    !as("tok-m", "adminSetPosStore", {
      ownerId: "nope",
      on: false,
      reason: "test",
    }).ok,
);

/* ---------- orders waiting for another system ---------- */
box.appendRowFromObject(box.hubOutboxSheet(), {
  OutboxId: "out1",
  OwnerId: "own_a",
  ConnectionId: push.connectionId,
  EventType: "order.created",
  ReferenceId: "ord1",
  IdempotencyKey: "k1",
  PayloadJson: "{}",
  Status: "pending",
  Attempts: 0,
  NextAttemptAt: "2026-01-01T00:00:00Z",
  CreatedAt: "2026-01-01T00:00:00Z",
});
const codeBefore = as("tok-a", "createPosTillCode").code;

/* ---------- off ---------- */
const setOff = as("tok-m", "adminSetPosStore", {
  ownerId: "own_a",
  on: false,
  reason: "Wrong counts from <b>this</b> till",
});
ok(
  "the admin switches the store off",
  setOff.ok && setOff.on === false && ownerRow("own_a").PosSwitch === "off",
  setOff,
);
const seenAt = () =>
  JSON.parse(
    box.__sheets.InventoryConnections.objects().find(
      (c) => c.ConnectionId === tillA.connectionId,
    ).SettingsJson,
  ).lastSignalAt;
const seenBefore = seenAt();
ok(
  "stock from a linked till: refused, nothing changes",
  off(signed(tillA, "posStockSync", sale("while-off", "v1"))) &&
    stock("v1") === 9,
);
ok(
  "stock from a till with the store's sign-in: refused too",
  off(as("tok-a", "posStockSyncOwner", sale("while-off-own", "v1"))) &&
    stock("v1") === 9,
);
ok(
  "name and logo: refused",
  off(
    signed(tillA, "posBrandSync", {
      type: "brand",
      name: "Hacked",
      nameAt: Date.now(),
    }),
  ) && ownerRow("own_a").StoreName === "Alpha",
);
ok(
  "online orders on the till: refused, no buyer is sent",
  (() => {
    const r = signed(tillA, "posOpenOrders", { type: "orders" });
    return off(r) && !JSON.stringify(r).includes("Tere");
  })(),
);
ok(
  "how many orders and chats wait: refused, both ways",
  off(signed(tillA, "posWaiting", { type: "waiting" })) &&
    off(as("tok-a", "posWaitingOwner")),
);
ok(
  "sales pushed by another system: refused",
  off(signed(push, "posPush", { type: "ping" })),
);
ok(
  "a new till, with a code made before: refused",
  off(http({ action: "pairPosTill", name: "New", code: codeBefore })),
);
ok("a new code: refused", off(as("tok-a", "createPosTillCode")));
ok("a refused till is not noted as seen", seenAt() === seenBefore);
ok(
  'a wrong key still hears only "wrong key"',
  signed(
    { connectionId: tillA.connectionId, secret: "nope" },
    "posStockSync",
    sale("x-guess", "v1"),
  ).code === "invalid_signature",
);
const page = as("tok-a", "posHubStatus");
ok(
  "the seller's page says it, and whom to ask, without the reason",
  page.ok &&
    page.enabled === false &&
    page.storeOff === true &&
    /Contact Mwakete/.test(page.message) &&
    !JSON.stringify(page).includes("Wrong counts"),
  page,
);
ok(
  "the reason stays with the admin",
  !JSON.stringify(as("tok-a", "getOwnerProfile")).includes("Wrong counts") &&
    !JSON.stringify(as("tok-a", "getOwnerProfile")).includes("PosSwitch"),
);
box.runPosOutbox();
const out = () =>
  box.__sheets.IntegrationOutbox.objects().find((o) => o.OutboxId === "out1");
ok(
  "a message for another system waits, it does not fail",
  out().Status === "pending" && Number(out().Attempts) === 0,
  out(),
);
ok("and an order adds no new one", box.posOutboxWanted("own_a") === false);

/* ---------- the rest goes on ---------- */
ok(
  "another store notices nothing",
  signed(tillB, "posStockSync", sale("b-goes-on", "v2")).ok &&
    stock("v2") === 9,
);
ok(
  "the store stays open, with its products and orders",
  ownerRow("own_a").Status === "active" &&
    as("tok-a", "listOwnerProducts").ok &&
    as("tok-a", "listOwnerOrders").ok,
);
list = as("tok-m", "adminListPosStores");
ok(
  "the admin sees it first, with the reason",
  list.stores[0].ownerId === "own_a" &&
    list.stores[0].on === false &&
    /Wrong counts/.test(list.stores[0].reason) &&
    !/[<>]/.test(list.stores[0].reason) &&
    !!list.stores[0].changedAt,
  list.stores[0],
);
ok("its tills are still linked", inList("own_a").tills === 1);

/* ---------- on again ---------- */
ok(
  "on again",
  as("tok-m", "adminSetPosStore", { ownerId: "own_a", on: true }).ok &&
    box.posStoreOn(ownerRow("own_a")),
);
ok(
  "the sale from meanwhile counts",
  signed(tillA, "posStockSync", sale("while-off", "v1")).ok &&
    stock("v1") === 8,
);
ok(
  "and only once",
  signed(tillA, "posStockSync", sale("while-off", "v1")).results[
    "switch-while-off"
  ] === "repeat" && stock("v1") === 8,
);
ok(
  "the till shows orders again, as it was set",
  signed(tillA, "posOpenOrders", { type: "orders" }).total === 1,
);
ok(
  "the store's sign-in works again",
  as("tok-a", "posStockSyncOwner", { changes: [] }).ok,
);
const lines = audit().filter((a) => /^POS_STORE_/.test(a.Action));
ok(
  "both changes are in the log, with who and why",
  lines.length === 2 &&
    lines[0].Action === "POS_STORE_OFF" &&
    lines[1].Action === "POS_STORE_ON" &&
    lines.every((a) => a.ActorId === "own_m" && a.EntityId === "own_a") &&
    /Wrong counts/.test(lines[0].Reason),
  lines,
);
as("tok-m", "adminSetPosStore", { ownerId: "own_a", on: true });
ok(
  "no change, no line in the log",
  audit().filter((a) => /^POS_STORE_/.test(a.Action)).length === 2,
);

/* ---------- the main switch still stops everybody ---------- */
box.__props.POS_HUB = "off";
const all = [
  signed(tillB, "posStockSync", sale("main-off", "v2")),
  as("tok-b", "posStockSyncOwner", sale("main-off-own", "v2")),
];
ok(
  "main switch off: no store, also not with the store's sign-in",
  all.every((r) => r.code === "not_enabled" && r.scope !== "store") &&
    stock("v2") === 9,
  all,
);
box.__props.POS_HUB = "on";

/* ---------- a new action cannot forget to ask ---------- */
const dir = path.join(__dirname, "../apps-script");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".gs"));
const forgot = [];
let looked = 0;
for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  // A POS file is one that knows the switches. InventorySync only shows whether the hub exists; Auth builds the menu.
  if (
    !/posHubEnabled\(|hubOffFor\(|hubSecretKey\(/.test(text) ||
    ["InventorySync.gs", "Auth.gs", "CleanUp.gs"].includes(f)
  )
    continue;
  for (const part of text.split(/\n(?=function )/)) {
    const m = part.match(/^function (action\w+)/);
    if (!m) continue;
    looked++;
    if (
      !/hubOffFor\(owner\)|posStoreOn\(|isOwnerAdmin\(owner\)|posTillCaller\(body/.test(
        part,
      )
    )
      forgot.push(f + ": " + m[1]);
  }
}
ok(
  "the shared check of signed tills (posTillCaller) asks for the store itself",
  /function posTillCaller\([\s\S]*?\n\}/
    .exec(fs.readFileSync(path.join(dir, "PosOpenOrders.gs"), "utf8"))[0]
    .includes("if (!posStoreOn(owner)) return"),
);
ok(
  "every action of the POS files asks for the store (" + looked + ")",
  looked > 20 && !forgot.length,
  forgot,
);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
