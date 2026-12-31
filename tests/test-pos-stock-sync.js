/**
 * One stock count for the store and every POS till (PosStockSync.gs), on the
 * REAL backend sources: changes add up, each counts once, sellers are isolated,
 * and the signed-connection proof holds.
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
      (c || e === undefined ? "" : "  [" + JSON.stringify(e) + "]"),
  );
};

const box = makeBox({
  Owners: [
    ["OwnerId", "StoreSlug", "StoreName", "Status", "Email", "StoreType"],
    ["own_a", "a", "Alpha", "active", "a@example.com", ""],
    ["own_b", "b", "Beta", "active", "b@example.com", ""],
  ],
  Products: [
    [
      "ProductId",
      "OwnerId",
      "StoreSlug",
      "Name",
      "Description",
      "Category",
      "ListingType",
      "ImageUrl",
      "ImageFileId",
      "ImageUrl2",
      "ImageFileId2",
      "Status",
      "SortOrder",
      "CreatedAt",
      "UpdatedAt",
    ],
    [
      "p1",
      "own_a",
      "a",
      "Shirt",
      "",
      "fashion",
      "product",
      "",
      "",
      "",
      "",
      "active",
      0,
      "",
      "",
    ],
    [
      "p2",
      "own_a",
      "a",
      "Boat trip",
      "",
      "hire",
      "rental",
      "",
      "",
      "",
      "",
      "active",
      0,
      "",
      "",
    ],
    [
      "p9",
      "own_b",
      "b",
      "Secret",
      "",
      "home",
      "product",
      "",
      "",
      "",
      "",
      "active",
      0,
      "",
      "",
    ],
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
    ["v1", "p1", "own_a", "Red", 10, "R", 10, "active"],
    ["v2", "p1", "own_a", "Blue", 12, "B", 5, "active"],
    ["v3", "p1", "own_a", "Any", 9, "", "", "active"],
    ["v4", "p1", "own_a", "Old", 9, "", 4, "deleted"],
    ["v5", "p2", "own_a", "Day", 99, "", 1, "active"],
    ["v9", "p9", "own_b", "Std", 1, "", 7, "active"],
  ],
});
box.__props.POS_HUB = "on";
const A = box.__sheets.Owners.objects()[0];
const stock = (id) =>
  box.__sheets.Variants.objects().find((v) => v.VariantId === id).StockQty;
const ledger = () =>
  box.__sheets.StockMovements ? box.__sheets.StockMovements.objects() : [];
const call = (changes, rev) => box.actionPosStockSyncOwner(A, { changes, rev });
const ch = (id, variantId, delta) => ({ id: "change-" + id, variantId, delta });

let r = call([]);
ok(
  "lists this store's product varieties, not rentals, deleted ones or other stores",
  r.ok && r.items.map((i) => i.variantId).join() === "v1,v2,v3",
  r,
);
ok("an uncounted variety has stock null, not 0", r.items[2].stock === null);
ok(
  "the same rev is answered without the list",
  call([], r.rev).unchanged === true && call([], r.rev).items === undefined,
);

r = call([ch("till1-a", "v1", -2), ch("till1-b", "v2", -1)]);
ok(
  "changes to two varieties are applied",
  stock("v1") === 8 &&
    stock("v2") === 4 &&
    r.results["change-till1-a"] === "applied",
  r.results,
);
call([ch("till2-a", "v1", -3)]);
ok("a second till adds up instead of overwriting", stock("v1") === 5);
r = call([ch("till1-a", "v1", -2)]);
ok(
  "the same change sent again does nothing",
  stock("v1") === 5 && r.results["change-till1-a"] === "repeat",
);
Object.keys(box.__cache).forEach((k) => delete box.__cache[k]);
call([ch("till1-a", "v1", -2)]);
ok("...even long after, with every cache gone", stock("v1") === 5);
r = call([ch("dup-dup", "v1", -1), ch("dup-dup", "v1", -1)]);
ok("...and twice in one request", stock("v1") === 4, stock("v1"));

r = call([ch("over-1", "v1", -9)]);
ok(
  "more sold than counted stops at 0 and says so",
  stock("v1") === 0 && r.results["change-over-1"] === "short",
);
r = call([ch("zero-1", "v1", -2)]);
call([ch("restock-1", "v1", 6)]);
call([ch("zero-1", "v1", -2)]);
ok(
  "a sale already recorded at 0 is not taken again after a restock",
  stock("v1") === 6,
  stock("v1"),
);
ok(
  "uncounted stays uncounted",
  call([ch("any-0001", "v3", -1)]).results["change-any-0001"] === "untracked" &&
    stock("v3") === "",
);
ok(
  "another store's variety is unknown and untouched",
  call([ch("steal-01", "v9", -1)]).results["change-steal-01"] === "unknown" &&
    stock("v9") === 7,
);
ok(
  "every movement is in the stock history",
  ledger().filter((m) => String(m.ReferenceId).startsWith("till_")).length ===
    7,
  ledger().length,
);

[
  [{ id: "x", variantId: "v1", delta: -1 }],
  [{ id: "long-enough", variantId: "v1", delta: 0.5 }],
  [{ id: "long-enough", variantId: "v1", delta: 0 }],
  Array(201).fill(ch("many-many", "v1", 1)),
].forEach((bad, i) =>
  ok(
    "bad input " + (i + 1) + " is refused whole",
    call(bad).ok === false && stock("v1") === 6,
  ),
);

/* An online order shows as held, then lowers the count when it is fulfilled. */
box.updateRowFromObject(box.getSheet("Variants"), 2, { ReservedQty: 2 });
ok("units held by online orders are reported", call([]).items[0].held === 2);

box.__props.POS_HUB = "off";
ok("the store's sign-in: refused while the hub is off", box.actionPosStockSyncOwner(A, { changes: [] }).code === "not_enabled");
/* ---------- the signed door ---------- */
const send = (conn, payload, o) => {
  o = o || {};
  const text = JSON.stringify(payload),
    ts = o.ts || Date.now();
  const signature = crypto
    .createHmac("sha256", o.secret || conn.secret)
    .update(`${conn.id}.${ts}.${text}`)
    .digest("hex");
  return box.actionPosStockSync({
    connectionId: conn.id,
    timestamp: ts,
    payload: o.swap || text,
    signature,
  });
};
ok(
  "refused while the hub is off",
  box.actionPosStockSync({
    connectionId: "x",
    payload: "{}",
    signature: "a",
    timestamp: Date.now(),
  }).code === "not_enabled",
);
box.__props.POS_HUB = "on";
const c = box.actionCreatePosConnection(A, { name: "Till" });
const conn = { id: c.connectionId, secret: c.secret };
const body = { type: "stock", changes: [ch("signed-1", "v2", -1)] };
ok("a signed change is applied", send(conn, body).ok && stock("v2") === 3);
ok(
  "a wrong secret is refused",
  send(conn, body, { secret: "nope" }).code === "invalid_signature",
);
ok(
  "a changed payload is refused",
  send(conn, body, {
    swap: JSON.stringify({
      type: "stock",
      changes: [ch("forged-1", "v2", -1)],
    }),
  }).code === "invalid_signature" && stock("v2") === 3,
);
ok(
  "an old request is refused",
  send(conn, body, { ts: Date.now() - 6 * 60000 }).code === "stale_timestamp",
);
ok(
  "a replayed request changes nothing",
  send(conn, body).results["change-signed-1"] === "repeat" && stock("v2") === 3,
);
ok(
  "it sees only its own store",
  send(conn, { type: "stock" }).items.every((i) => i.productId === "p1"),
);
ok(
  "another kind of payload is refused",
  send(conn, { type: "sale" }).code === "bad_payload",
);
box.actionSetPosConnectionState(A, { connectionId: conn.id, state: 'pause' });
ok('a paused connection is refused', send(conn, { type: 'stock' }).code === 'paused');

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
