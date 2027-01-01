/**
 * Only Mwakete changes a store's type (Admin.gs actionAdminSetStoreType), on the REAL backend sources: who may, what it
 * leaves alone, extra locations are never lost out of sight, the log and the email.
 */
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
      "Phone",
      "StoreType",
      "Island",
      "Village",
    ],
    [
      "own_a",
      "a",
      "Alpha",
      "active",
      "a@example.com",
      "73000001",
      "",
      "South Tarawa",
      "Betio",
    ],
    [
      "own_w",
      "w",
      "Bulk",
      "active",
      "w@example.com",
      "73000002",
      "distributor",
      "South Tarawa",
      "Betio",
    ],
    ["own_z", "z", "Gone", "closed", "z@example.com", "", "", "", ""],
    ["own_m", "m", "Mwakete", "active", "admin@example.com", "", "", "", ""],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-a", "own_a", "", FUT],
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
  ],
  Variants: [
    [
      "VariantId",
      "ProductId",
      "OwnerId",
      "Label",
      "Price",
      "StockQty",
      "Status",
    ],
    ["v1", "p1", "own_a", "Std", 5, 10, "active"],
  ],
  Locations: [
    ["LocationId", "OwnerId", "Name", "Type", "Status"],
    ["loc1", "own_w", "Bairiki", "store", "active"],
  ],
});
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
const set = (token, ownerId, storeType) =>
  JSON.parse(
    box.doPost({
      postData: {
        contents: JSON.stringify({
          action: "adminSetStoreType",
          token,
          ownerId,
          storeType,
        }),
      },
    }).s,
  );
const row = (id) => box.__sheets.Owners.objects().find((o) => o.OwnerId === id);
const shown = () => {
  Object.keys(box.__cache).forEach((k) => delete box.__cache[k]);
  return (box.actionListProducts({ storeSlug: "a" }).products || []).some((p) => p.productId === "p1");
};
const mails = () => box.__mail.length;

ok("a retailer on South Tarawa: its food is shown (the food rule is gone)", shown());
ok(
  "a seller cannot change it, nor somebody without a sign-in",
  !set("tok-a", "own_a", "wholesaler").ok &&
    !set("", "own_a", "wholesaler").ok &&
    !row("own_a").StoreType,
);
ok(
  "nor through the store settings",
  (() => {
    box.doPost({
      postData: {
        contents: JSON.stringify({
          action: "updateOwnerProfile",
          token: "tok-a",
          storeName: "Alpha",
          phone: "73000001",
          storeType: "wholesaler",
          StoreType: "wholesaler",
        }),
      },
    });
    return !row("own_a").StoreType;
  })(),
);
ok(
  "an unknown type or store, or a closed store, is refused",
  !set("tok-m", "own_a", "king").ok &&
    !set("tok-m", "own_a", "constructor").ok &&
    !set("tok-m", "nope", "retailer").ok &&
    !set("tok-m", "own_z", "wholesaler").ok,
);
let before = mails();
ok(
  "the admin makes it a wholesaler",
  set("tok-m", "own_a", "wholesaler").ok &&
    row("own_a").StoreType === "wholesaler" &&
    shown(),
);
ok(
  "without a verification it never had",
  String(row("own_a").WholesaleVerified) !== "true",
);
ok(
  "one email, to the seller",
  mails() === before + 1 &&
    JSON.stringify(box.__mail.slice(-1)).includes("a@example.com"),
);
before = mails();
ok(
  "the same again: nothing happens",
  set("tok-m", "own_a", "wholesaler").ok && mails() === before,
);
ok(
  "back to retailer: its food stays",
  set("tok-m", "own_a", "retailer").ok &&
    shown() &&
    box.__sheets.Products.objects().length === 1,
);
const no = set("tok-m", "own_w", "retailer");
ok(
  "a wholesaler with another location is not turned: its stock would drop out of sight",
  !no.ok &&
    /archive them first/.test(no.error) &&
    row("own_w").StoreType === "distributor",
  no,
);
ok(
  "an old distributor can become a wholesaler, locations and all",
  set("tok-m", "own_w", "wholesaler").ok &&
    row("own_w").StoreType === "wholesaler",
);
const log = Object.entries(box.__sheets)
  .find(([n]) => /audit/i.test(n))[1]
  .objects()
  .filter((a) => a.Action === "STORE_TYPE_CHANGED");
ok(
  "every change is in the log: who, from, to",
  log.length === 3 &&
    log.every((l) => l.ActorId === "own_m") &&
    log[0].PreviousStateSummary === "retailer" &&
    log[0].NewStateSummary === "wholesaler",
  log,
);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
