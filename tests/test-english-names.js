/**
 * Product names are English (owner, 1 Jan 2027), on the REAL backend sources:
 * a name that is clearly te taetae ni Kiribati is refused when a seller saves,
 * imports or publishes from a till; brands and unknown words pass; Kiribati
 * beside English passes; listings from before stay until they are changed.
 */
const fs = require("fs");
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
        : "  [" + JSON.stringify(e).slice(0, 300) + "]"),
  );
};

const box = makeBox({
  Owners: [
    [
      "OwnerId",
      "StoreSlug",
      "StoreName",
      "Status",
      "Email",
      "StoreType",
      "Island",
    ],
    [
      "own_s",
      "shop",
      "Shop",
      "active",
      "s@x.test",
      "wholesaler",
      "South Tarawa",
    ],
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
      "p_old",
      "own_s",
      "shop",
      "Matau",
      "Fishing hooks of all sizes",
      "fishing",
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
    ["v_old", "p_old", "own_s", "Standard", 2, "", 5, "active"],
  ],
});
const S = box.__sheets.Owners.objects()[0];
const products = () => box.__sheets.Products.objects();
const save = (o) =>
  box.actionCreateOrUpdateProduct(
    S,
    Object.assign(
      {
        listingType: "product",
        category: "fishing",
        description: "",
        status: "active",
        variants: [{ label: "Standard", price: 2, stockQty: 1 }],
      },
      o,
    ),
  );
const ki = box.listingNameIsKiribati;

/* ---- the rule ---- */
[
  "Matau",
  "Kau ae tei bukina",
  "te bun",
  "Te ika",
  "Babwai",
  "tibuta",
  "TIBUTA XL",
  "Matau 50 pcs",
  "kamaimai",
  "Kabubu",
  "Ikan bwaibwai",
  "Kie ni matu",
  "Te-uee",
  "K\u016bmete",
  "karewe",
].forEach((n) => ok("Kiribati: " + n, ki(n) === true));
[
  "Socks",
  "Babwai (swamp taro)",
  "Tibuta blouse",
  "Matau - fishing hook",
  "Te bun shellfish",
  "Nokia",
  "Omo",
  "Makita",
  "Toyota Hilux",
  "Samsung A15",
  "Tuna",
  "Taro",
  "Banana 1 kg",
  "Onion",
  "Tomato",
  "Mini oven",
  "Iron",
  "Kimono",
  "Bikini",
  "Ute",
  "Ream A4",
  "Ukulele",
  "Mango",
  "Bamboo mat",
  "Ramen",
  "T-shirt",
  "501",
  "XL",
  "",
  "Ni-MH battery",
  "Tie",
  "Wine",
  "Te",
  "Kiribati flag",
].forEach((n) => ok("let through: " + (n || "(empty)"), ki(n) === false));
// Nothing that Mwakete itself writes may fall under its own rule.
const src = fs.readFileSync(__dirname + "/../apps-script/TestData.gs", "utf8");
const names = [...src.matchAll(/'([A-Z][^']{2,40})'/g)].map((m) => m[1]);
ok(
  "every test product has an English name (" + names.length + ")",
  names.length > 50 && !names.some(ki),
  names.filter(ki),
);
const words = box
  .getListingRegister()
  .list.filter((r) => r.active)
  .map((r) => r.name);
ok(
  "so has every category",
  words.length > 10 && !words.some(ki),
  words.filter(ki),
);

const t0 = Date.now();
['a'.repeat(5000) + 'b', 'anna'.repeat(2000) + 'x', 'amwa'.repeat(2000) + 'x'].forEach(ki);
ok('a made-up name cannot keep the server busy', Date.now() - t0 < 500, Date.now() - t0);

/* ---- saving ---- */
let r = save({ name: "Matau" });
ok(
  "a Kiribati name is not saved, and the seller is told what to do",
  !r.ok &&
    /^Please use an English name\. ‘Matau’ looks like te taetae ni Kiribati\./.test(
      r.error,
    ) &&
    /swamp taro/.test(r.error) &&
    products().length === 1,
  r,
);
ok(
  'there is no "send to Mwakete" for it',
  r.needsCorrection === true &&
    !r.canSubmitForReview &&
    save({ name: "Matau", submitForReview: true, acknowledgeWarnings: true })
      .ok === false &&
    products().length === 1,
  r,
);
r = save({ name: "Matau (fishing hook)" });
ok("with the English beside it, it is saved", r.ok === true, r);
r = save({ name: "Car hire", category: "hire", listingType: "rental" });
ok("a rental with an English name", r.ok === true, r);
r = save({ name: "Kabaraia auti", category: "hire", listingType: "rental" });
ok("a rental with a Kiribati name", !r.ok && /English name/.test(r.error), r);

/* ---- listings from before ---- */
const shown = () =>
  box.actionListProducts({ storeSlug: "shop" }).products.map((p) => p.name);
ok("a listing from before stays visible", shown().includes("Matau"), shown());
r = save({ productId: "p_old", name: "Matau", price: 3 });
ok(
  "changed: it needs an English name first",
  !r.ok && /English name/.test(r.error),
  r,
);
ok(
  "and until then nothing of it changes",
  products().find((p) => p.ProductId === "p_old").Name === "Matau" &&
    shown().includes("Matau"),
);
r = save({ productId: "p_old", name: "Fishing hook" });
ok("renamed: saved", r.ok === true && shown().includes("Fishing hook"), r);
ok(
  "an admin looking at an old listing is not stopped by it",
  box
    .validateListing(
      { name: "Matau", categoryId: "fishing", listingType: "product" },
      box.getListingRegister(),
    )
    .issues.every((i) => i.code !== "NAME_NOT_ENGLISH"),
);

/* ---- import ---- */
const headers = ['Product name', 'Price', 'Stock', 'Category', 'SKU'];
const mapping = { 'Product name': 'productName', Price: 'price', Stock: 'physicalStock', Category: 'category', SKU: 'sku' };
r = box.actionPreviewInventoryImport(S, { type: 'csv', headers, mapping, createNew: true, rows: [['Babwai', 4, 3, 'food', 'B1'], ['Swamp taro', 4, 3, 'food', 'B2']] });
const text = JSON.stringify(r);
ok('the import names the line with a Kiribati name', r.ok && /Please use an English name\. ‘Babwai’/.test(text), r);
ok('and takes the other', /Swamp taro/.test(text) && !/‘Swamp taro’/.test(text), r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
