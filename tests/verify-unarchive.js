/**
 * Archive and Unarchive on the seller's Products page, in the browser on the REAL backend sources. Unarchive goes through
 * the normal Save, so price, stock and the rest stay, and a listing that may not be shown is refused with the reason.
 * Needs a static server at TX_BASE (default http://127.0.0.1:8099).
 */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const { makePosBackend } = require("./lib/pos-live-backend.js");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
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
        : "  [" + (typeof e === "string" ? e : JSON.stringify(e)) + "]"),
  );
};

(async () => {
  const be = makePosBackend();
  const sheet = (n) => be.box.__sheets[n];
  const product = (id) =>
    sheet("Products")
      .objects()
      .find((p) => p.ProductId === id);
  const variant = (id) => {
    const { UpdatedAt, __row, ...rest } = sheet("Variants").objects().find((x) => x.VariantId === id);
    return rest;
  };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 740 },
    serviceWorkers: "block",
  });
  await be.attach(ctx);
  await ctx.addInitScript(() => {
    localStorage.setItem("skiri_owner_token", "tok-owner-a");
    localStorage.setItem(
      "skiri_owner_profile",
      '{"storeName":"Teraina Store","storeSlug":"a"}',
    );
    localStorage.setItem("skiri_cookie_consent", "accepted");
  });
  const p = await ctx.newPage();
  const errors = [],
    asked = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => {
    asked.push(d.message());
    d.accept();
  });
  const row = (id) => p.locator(`.owner-product-row[data-product-id="${id}"]`);
  const open = async () => {
    await p.goto(BASE + "/owner/products.html");
    await row("p_soap").waitFor();
  };
  const shopperSees = (id) =>
    JSON.parse(
      be.box.doGet({ parameter: { action: "listProducts", storeSlug: "a" } }).s,
    ).products.some((x) => x.productId === id);
  const settled = (id, status) =>
    p
      .waitForFunction(
        ([i, s]) => {
          const r = document.querySelector(
            `.owner-product-row[data-product-id="${i}"] .status-badge`,
          );
          return r && r.textContent.trim() === s;
        },
        [id, status],
        { timeout: 8000 },
      )
      .then(
        () => true,
        () => false,
      );

  await open();
  const before = variant("v_soap");
  ok(
    "a product on sale has Archive, not Unarchive",
    (await row("p_soap").getByText("Archive", { exact: true }).count()) === 1 &&
      (await row("p_soap").getByText("Unarchive").count()) === 0,
  );
  await row("p_soap").getByText("Archive", { exact: true }).click();
  ok(
    "archived: shoppers do not see it",
    (await settled("p_soap", "archived")) && !shopperSees("p_soap"),
  );
  ok(
    "and Unarchive stands where Archive was",
    (await row("p_soap").getByText("Unarchive").count()) === 1 &&
      (await row("p_soap").getByText("Archive", { exact: true }).count()) === 0,
  );

  await row("p_soap").getByText("Edit").click();
  await p.waitForTimeout(400);
  ok(
    "Edit says that it is archived: the box is not empty",
    /Archived/.test(
      await p.evaluate(() => {
        const s = document.getElementById("product-status");
        return s.options[s.selectedIndex].text;
      }),
    ),
  );
  await p.evaluate(() =>
    document
      .getElementById("product-form")
      .requestSubmit(document.getElementById("save-product-btn")),
  );
  ok(
    "saved without choosing: it stays archived",
    (await settled("p_soap", "archived")) &&
      product("p_soap").Status === "archived",
  );

  // Three sold in the shop while this page stands open.

  const vs = sheet('Variants'); vs.getRange(4, vs.grid[0].indexOf('StockQty') + 1).setValue(37);

  await row("p_soap").getByText("Unarchive").click();
  ok(
    "Unarchive: shoppers see it again",
    (await settled("p_soap", "active")) && shopperSees("p_soap"),
  );
  ok(
    "asked first, by name",
    /Show "Soap" to customers again/.test(asked[asked.length - 1]),
    asked,
  );
  ok(
    "code, price and the rest are as before, and three sold meanwhile stay sold",
    Object.keys(before).every((k) => (k === 'StockQty' ? Number(variant('v_soap')[k]) === 37 : variant('v_soap')[k] === before[k])),
    [before, variant("v_soap")],
  );
  ok(
    "back in the list, and it says so",
    (await p.isVisible("#products-main")) &&
      /"Soap" is visible to customers again/.test(
        await p.textContent("#products-status"),
      ),
    await p.textContent("#products-status"),
  );
  await row("p_soap").getByText("Edit").click();
  await p.waitForTimeout(400);
  ok(
    'a product on sale has no "Archived" to choose',
    !(
      await p.evaluate(() =>
        [...document.getElementById("product-status").options].map(
          (o) => o.value,
        ),
      )
    ).includes("archived"),
  );

  // May not be shown: a name from before, in Kiribati (names are English since 1 Jan 2027).
  const ps = sheet("Products");
  ps.getRange(2, ps.grid[0].indexOf("Status") + 1).setValue("archived");
  ps.getRange(2, ps.grid[0].indexOf("Name") + 1).setValue("Te raiti");
  // Changed in the sheet directly: the kept copy of the store page goes too.
  Object.keys(be.box.__cache).forEach((k) => delete be.box.__cache[k]);
  await open();
  await row("p_rice").getByText("Unarchive").click();
  await p.waitForTimeout(1200);
  const seen = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        "#product-form-section .form-error, #listing-check",
      ),
    ]
      .filter((e) => e.getClientRects().length)
      .map((e) => e.textContent.trim())
      .join(" "),
  );
  ok(
    "a listing that may not be shown is not brought back to shoppers",
    !shopperSees("p_rice"),
  );
  ok(
    "and the seller is told why",
    /English name/.test(seen) || /English name/.test(await row("p_rice").textContent()),
    seen,
  );
  ok("no page errors", !errors.length, errors);

  console.log(`\n${pass}/${pass + fail} passed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("FAILED: " + e.message);
  process.exit(1);
});
