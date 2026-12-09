/**
 * The seller Google Sheets connector must never open Mwakete's own spreadsheet.
 * The script account can open it, so without a guard a seller who pasted its ID
 * would read its tabs (Sessions, Owners, login codes) through "test connection"
 * and could have stock written into it by a sync.
 */
const { makeBox } = require("./lib/gas-harness.js");

const R = [];
const ok = (n, c, e) =>
  R.push([c ? "PASS" : "FAIL", n, e === undefined ? "" : e]);

const SHEET_ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
const A = { OwnerId: "own_a", StoreSlug: "a", StoreType: "" };

const box = makeBox(
  {
    Owners: [
      ["OwnerId", "StoreSlug", "StoreName", "Status", "StoreType"],
      ["own_a", "a", "A", "active", ""],
    ],
    Sessions: [
      ["Token", "OwnerId"],
      ["SECRET-TOKEN-VALUE", "own_a"],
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
        "ReservedQty",
      ],
    ],
  },
  {
    external: {
      [SHEET_ID]: {
        title: "Shop stock",
        tabs: {
          Stock: [
            ["Code", "Item", "On hand"],
            ["R-1", "Rice", 10],
          ],
        },
      },
    },
  },
);
box.__props.MWAKETE_SHARE_EMAIL = "stock@mwakete.com";
const masterUrl =
  "https://docs.google.com/spreadsheets/d/" + box.__masterId + "/edit";

// Test connection with the master sheet's ID, asking for its Sessions tab.
let res = box.actionTestSheetConnection(A, {
  settings: { url: masterUrl, sheetName: "Sessions", headerRow: 1 },
});
const leaked = JSON.stringify(res);
ok("master sheet: not connected", res.connected === false, leaked);
ok(
  "master sheet: no tabs, headers or sample rows come back",
  !res.tabs && !res.headers && !res.sample,
  leaked,
);
ok(
  "master sheet: the session token is not in the response",
  !/SECRET-TOKEN-VALUE/.test(leaked),
  leaked,
);
ok(
  "master sheet: the ID alone (not a link) is refused too",
  box.actionTestSheetConnection(A, {
    settings: { spreadsheetId: box.__masterId, sheetName: "Sessions" },
  }).connected === false,
);

// The refusal must read the same as an unshared sheet, so it does not confirm the ID is Mwakete's.
const unshared = box.actionTestSheetConnection(A, {
  settings: {
    url: "https://docs.google.com/spreadsheets/d/1ZZZZZZZZZZZZZZZZZZZZZZZZZZZ/edit",
  },
});
ok(
  "master sheet: same wording as a sheet that was never shared",
  res.error === unshared.error,
  res.error,
);

// Saving a connection and syncing go through the same opener.
const saved = box.actionSaveInventoryConnection(A, {
  type: "googleSheets",
  name: "x",
  mapping: { Code: "sku", "On hand": "physicalStock" },
  mode: "import",
  settings: { url: masterUrl, sheetName: "Sessions", headerRow: 1 },
});
ok(
  "master sheet: saving a connection to it does not succeed",
  !(saved && saved.ok && saved.connection),
  JSON.stringify(saved),
);

// A seller's own shared sheet still works.
res = box.actionTestSheetConnection(A, {
  settings: {
    url: "https://docs.google.com/spreadsheets/d/" + SHEET_ID + "/edit",
    sheetName: "Stock",
    headerRow: 1,
  },
});
ok(
  "a normal shared sheet still connects",
  res.connected === true && res.headers.join() === "Code,Item,On hand",
  JSON.stringify(res),
);

let failed = 0;
console.log("\n--- Sheets connector: master spreadsheet guard ---");
for (const [st, n, e] of R) {
  if (st === "FAIL") failed++;
  console.log(`${st}  ${n}${e ? "  [" + String(e).slice(0, 160) + "]" : ""}`);
}
console.log(`\n${R.length - failed}/${R.length} passed`);
process.exit(failed ? 1 : 0);
