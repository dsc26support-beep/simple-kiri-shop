/**
 * Linking a till with a one-time code (PosPairing.gs) on the REAL backend
 * sources: works for any store with no setup, once, for 10 minutes; the till's
 * key reaches stock and name/logo only; removing a till stops it at once.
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
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-a", "own_a", "", FUT],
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
    ["v1", "p1", "own_a", "Std", 5, "", 10, "active"],
    ["v2", "p2", "own_b", "Std", 5, "", 10, "active"],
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
const http = (b) =>
  JSON.parse(box.doPost({ postData: { contents: JSON.stringify(b) } }).s);
const [A, B] = box.__sheets.Owners.objects();
const stock = (id) =>
  box.__sheets.Variants.objects().find((v) => v.VariantId === id).StockQty;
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
let n = 0;
const sale = (t, v) =>
  signed(t, "posStockSync", {
    type: "stock",
    changes: [{ id: "pairing-" + ++n, variantId: v, delta: -1 }],
  });

ok(
  "off with the rest of the hub",
  http({ action: "pairPosTill", code: "AAAA-AAAA" }).code === "not_enabled" &&
    box.actionCreatePosTillCode(A).ok === false,
);
box.__props.POS_HUB = "on";

ok(
  "a code needs the owner session",
  http({ action: "createPosTillCode" }).ok === false &&
    http({ action: "createPosTillCode", token: "nope" }).ok === false,
);
let c = http({ action: "createPosTillCode", token: "tok-a" });
ok(
  "a code is short and easy to read",
  /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(c.code),
  c,
);
ok(
  "the code itself is stored nowhere",
  !JSON.stringify([
    box.__cache,
    box.__props,
    Object.values(box.__sheets).map((s) => s.grid),
  ]).includes(c.code.replace("-", "")),
);
ok(
  "a wrong code is refused",
  http({ action: "pairPosTill", code: "ZZZZ-ZZZZ" }).code === "bad_code",
);
const till = http({
  action: "pairPosTill",
  code: " " + c.code.toLowerCase().replace("-", " "),
  name: "Front <b>",
});
ok(
  "typed in small letters with a space, it links",
  till.ok && till.storeName === "Alpha" && /^[a-f0-9]{64}$/.test(till.secret),
  till,
);
ok(
  "the same code never works again",
  http({ action: "pairPosTill", code: c.code }).code === "bad_code",
);

ok("the till shares stock", sale(till, "v1").ok && stock("v1") === 9);
ok(
  "...of its own store only",
  sale(till, "v2").results["pairing-2"] === "unknown" && stock("v2") === 10,
);
ok(
  "...and the store name",
  signed(till, "posBrandSync", { type: "brand", logoAt: 0, hasLogo: false })
    .name === "Alpha",
);
ok(
  "...but cannot send sales or refunds",
  signed(till, "posPush", { type: "ping" }).code === "invalid_signature",
);
ok(
  "the stock history says which till",
  box.__sheets.StockMovements.objects()[0].Source === "Till: Front b",
  box.__sheets.StockMovements.objects()[0].Source,
);

const list = () => http({ action: "listPosTills", token: "tok-a" }).tills;
ok(
  "the seller sees the till, without its key",
  list().length === 1 &&
    list()[0].name === "Front b" &&
    !!list()[0].lastSeenAt &&
    !JSON.stringify(list()).includes(till.secret),
  list(),
);
ok(
  "tills stay out of the other two lists",
  box.actionPosHubStatus(A).connections.length === 0 &&
    box.actionListInventoryConnections(A).connections.length === 0,
);
ok(
  "its key cannot be shown or replaced as a connection secret",
  box.actionRotatePosSecret(A, { connectionId: till.connectionId }).ok ===
    false,
);

const c1 = box.actionCreatePosTillCode(A).code;
c = box.actionCreatePosTillCode(A);
ok(
  "a new code replaces the last one",
  http({ action: "pairPosTill", code: c1 }).code === "bad_code",
);
const second = http({ action: "pairPosTill", code: c.code });
ok(
  "a second till gets its own key",
  second.ok && second.secret !== till.secret && list().length === 2,
);
ok(
  "another store cannot remove it",
  box.actionRemovePosTill(B, { connectionId: second.connectionId }).ok ===
    false && sale(second, "v1").ok,
);
ok(
  "removing one till stops it at once",
  http({
    action: "removePosTill",
    token: "tok-a",
    connectionId: till.connectionId,
  }).ok &&
    sale(till, "v1").code === "invalid_signature" &&
    stock("v1") === 8,
);
ok(
  "...and leaves the other working",
  sale(second, "v1").ok && stock("v1") === 7,
);

const real = Date.now;
c = box.actionCreatePosTillCode(B);
box.Date.now = () => real() + 11 * 60000;
ok(
  "an old code is refused",
  http({ action: "pairPosTill", code: c.code }).code === "bad_code",
);
box.Date.now = real;
const conn = box.actionCreatePosConnection(A, { name: "Old way" });
ok(
  "a Connection ID and Secret still work",
  sale({ connectionId: conn.connectionId, secret: conn.secret }, "v1").ok,
);

Object.keys(box.__cache).forEach((k) => delete box.__cache[k]);
let last;
for (let i = 0; i < 301; i++)
  last = http({ action: "pairPosTill", code: "AAAA-AAA" + (i % 9) });
ok("guessing is stopped", last.code === "rate_limited", last);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
