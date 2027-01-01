/* Two faults on the seller pages (owner, 1 January 2027), on the REAL backend:
 * 1. Rentals and services: the price part of the form had no width and stood at the right edge.
 * 2. Adjust stock with more than one place: the count box held the stock of all places together. Saved as it stood,
 *    30 became 42. The one true stock count must not change by opening a window and saving it.
 * Needs a server on :8099 and Playwright. */
const { makeBox } = require("./lib/gas-harness.js");
const { chromium } = require("playwright");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
let pass = 0,
  fail = 0;
const ok = (n, c, e) => {
  c ? pass++ : fail++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      n +
      (c || e === undefined
        ? ""
        : "  [" + JSON.stringify(e).slice(0, 400) + "]"),
  );
};
const FUT = new Date(Date.now() + 9e8).toISOString(),
  NOW = new Date().toISOString();

const box = makeBox({
  Owners: [
    [
      "OwnerId",
      "StoreSlug",
      "StoreName",
      "Email",
      "Phone",
      "Status",
      "StoreType",
      "Island",
      "Village",
    ],
    [
      "own_a",
      "alpha",
      "Alpha",
      "a@x.test",
      "73000001",
      "active",
      "wholesaler",
      "Abaiang",
      "Taburao",
    ],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok", "own_a", NOW, FUT],
  ],
  Products: [
    [
      "ProductId",
      "OwnerId",
      "StoreSlug",
      "Name",
      "Description",
      "Category",
      "SubcategoryId",
      "ListingType",
      "ImageUrl",
      "ImageFileId",
      "ImageUrl2",
      "ImageFileId2",
      "Status",
      "RequestedStatus",
      "SortOrder",
      "ProductType",
      "OptionsJson",
      "ReviewId",
      "CreatedAt",
      "UpdatedAt",
    ],
    [
      "p1",
      "own_a",
      "alpha",
      "Rice 20kg",
      "Rice",
      "food",
      "",
      "product",
      "",
      "",
      "",
      "",
      "active",
      "",
      0,
      "single",
      "",
      "",
      NOW,
      NOW,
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
      "ReservedQty",
      "Status",
    ],
    ["v1", "p1", "own_a", "Standard", 42, "R20", 30, 0, "active"],
  ],
});
box.Logger = { log() {} };
box.ContentService = {
  createTextOutput: (s) => ({
    s,
    setMimeType() {
      return this;
    },
  }),
  MimeType: { JSON: "json" },
};
box.setupSheets();
const rows = (n) => (box.__sheets[n] ? box.__sheets[n].objects() : []);
const post = (action, body) =>
  JSON.parse(
    box.doPost({
      postData: {
        contents: JSON.stringify(Object.assign({ action, token: "tok" }, body)),
      },
    }).s,
  );
const stock = () =>
  Number(rows("Variants").find((v) => v.VariantId === "v1").StockQty);

(async () => {
  const browser = await chromium.launch();
  const open = async (page, width) => {
    const ctx = await browser.newContext({
      viewport: { width, height: 844 },
      serviceWorkers: "block",
    });
    await ctx.addInitScript(() => {
      localStorage.setItem("skiri_owner_token", "tok");
      localStorage.setItem("skiri_cookie_consent", "true");
      localStorage.setItem("mwk_pform_mode", "page");
      localStorage.setItem(
        "skiri_owner_profile",
        JSON.stringify({
          ownerId: "own_a",
          storeName: "Alpha",
          storeSlug: "alpha",
          storeType: "wholesaler",
        }),
      );
    });
    await ctx.route(/^https:/, (r) => r.abort());
    await ctx.route("**/macros/s/**", (r) => {
      const b = r.request().postData();
      Object.keys(box.__cache).forEach((k) => {
        if (/ratelimit|rl:/i.test(k)) delete box.__cache[k];
      });
      return r.fulfill({
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: b ? box.doPost({ postData: { contents: b } }).s : '{"ok":true}',
      });
    });
    const p = await ctx.newPage();
    p.errs = [];
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => p.errs.push(e.message));
    await p.goto(BASE + "/owner/" + page + ".html", { waitUntil: "load" });
    await p.waitForTimeout(700);
    return p;
  };

  // ---- 1. the form
  for (const w of [320, 390, 768, 1024, 1280]) {
    const p = await open("products", w);
    await p.click("#add-product-btn");
    await p.waitForTimeout(300);
    for (const type of ["rental", "service", "product"]) {
      await p.selectOption("#product-listing-type", type);
      await p.waitForTimeout(200);
      if (type === "product")
        await p
          .locator("input[name=productType][value=single]")
          .check({ force: true });
      const m = await p.evaluate((t) => {
        const r = (e) => e.getBoundingClientRect(),
          card = r(document.getElementById("pf-step-3")),
          title = r(document.querySelector("#pf-step-3 .pf-step-title"));
        const part = r(
          t === "product"
            ? document.getElementById("single-fields")
            : document.querySelector("#variant-rows .variant-row"),
        );
        const inputs = Array.from(document.querySelectorAll("#pf-step-3 input"))
          .filter((e) => e.offsetParent)
          .map(r);
        return {
          part: [Math.round(part.left), Math.round(part.width)],
          card: [Math.round(card.left), Math.round(card.width)],
          under: part.top >= title.bottom - 1,
          inside:
            inputs.length > 1 &&
            inputs.every((i) => i.left >= card.left && i.right <= card.right),
          wide: document.documentElement.scrollWidth - innerWidth,
        };
      }, type);
      ok(
        `1. ${w} ${type}: the price part is under the title, inside its card, and nothing is wider than the screen`,
        m.under && m.inside && m.wide <= 0 && m.part[1] > m.card[1] * 0.7,
        m,
      );
    }
    if (process.env.SHOTS && (w === 390 || w === 1280)) {
      await p.selectOption("#product-listing-type", "rental");
      await p.locator("#pf-step-3").scrollIntoViewIfNeeded();
      await p.waitForTimeout(200);
      await p.screenshot({ path: `${process.env.SHOTS}/rental-${w}.png` });
    }
    await p.context().close();
  }

  // ---- 2. counting at one of two places
  ok("2. a second place", post("saveLocation", { name: "Back store" }).ok);
  const back = rows("Locations").find(
    (l) => l.Name === "Back store",
  ).LocationId;
  ok(
    "2. 12 of the 30 stand there",
    post("transferStock", {
      variantId: "v1",
      fromLocationId: "default",
      toLocationId: back,
      quantity: 12,
      requestId: "move-request-1",
    }).ok && stock() === 30,
    stock(),
  );
  const p = await open("inventory", 390);
  const adjust = async () => {
    await p
      .locator("button:visible")
      .filter({ hasText: /^Adjust$/ })
      .first()
      .click();
    await p.waitForTimeout(250);
  };
  const count = () => p.inputValue("#inv-count");
  const save = async () => {
    await p.click("#inv-submit");
    await p.waitForTimeout(900);
  };
  await adjust();
  ok(
    "2. the box starts with the stock of the chosen place (18), not of all (30)",
    (await count()) === "18",
    await count(),
  );
  await p.selectOption("#inv-loc", back);
  ok(
    "2. another place chosen: its stock (12)",
    (await count()) === "12",
    await count(),
  );
  await p.selectOption("#inv-loc", "default");
  await save();
  ok("2. saved as it stands: still 30", stock() === 30, [
    stock(),
    await p.innerText("#inv-panel-error"),
  ]);
  await p.selectOption("#inv-loc", back);
  await p.fill("#inv-count", "10");
  await save();
  ok("2. 10 counted in the back store: 28 in all", stock() === 28, stock());
  await p.selectOption("#inv-loc", "default");
  ok(
    "2. after saving, the other place shows its own stock again, not the 10",
    (await count()) === "18",
    await count(),
  );
  ok(
    "2. and the list of places has the new number",
    /Back store \(now 10\)/.test(
      await p.locator("#inv-loc").evaluate((e) => e.textContent),
    ),
    await p.locator("#inv-loc").evaluate((e) => e.textContent),
  );
  await p.fill("#inv-count", "17");
  await p.selectOption("#inv-loc", back);
  ok(
    "2. a number that was typed stays when the place is changed",
    (await count()) === "17",
    await count(),
  );
  await p.selectOption("#inv-loc", "default");
  post("adjustStock", {
    variantId: "v1",
    reason: "damaged",
    quantity: 1,
    locationId: "default",
    requestId: "damaged-request-1",
  });
  await save();
  ok(
    "2. changed meanwhile: not saved, the typed number stays, and it says so",
    stock() === 27 &&
      (await count()) === "17" &&
      /changed from 18 to 17/.test(await p.innerText("#inv-panel-error")),
    [stock(), await count(), await p.innerText("#inv-panel-error")],
  );
  await p.locator("[data-cancel]:visible").click();
  await adjust();
  ok(
    "2. opened again: the stock of that place",
    (await count()) === "17",
    await count(),
  );
  ok("no script errors", !p.errs.length, p.errs);
  await p.context().close();

  // ---- and a shop with one place, as before
  box.__sheets.Owners.grid[1][6] = "retailer";
  const q = await open("inventory", 390);
  await q
    .locator("button:visible")
    .filter({ hasText: /^Adjust$/ })
    .first()
    .click();
  await q.waitForTimeout(250);
  ok(
    "3. one place: the box has the whole stock",
    (await q.inputValue("#inv-count")) === "27" &&
      !(await q.locator("#inv-loc").count()),
    await q.inputValue("#inv-count"),
  );
  await q.fill("#inv-count", "25");
  await q.click("#inv-submit");
  await q.waitForTimeout(900);
  ok("3. and a count is saved", stock() === 25, stock());

  await browser.close();
  console.log("\n" + pass + "/" + (pass + fail) + " passed");
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.log("FAIL  stopped: " + e.stack.split("\n").slice(0, 4).join(" | "));
  process.exit(1);
});
