// A cart line keeps the price it was added with, but the server charges the
// store's CURRENT price. The cart and checkout pages must re-read the listing,
// show the new price, and say so. Offline / unknown lines must be left alone.
// Run with the site served on 127.0.0.1:8099, like verify-checkout.js.
const { signInShopper } = require("./lib/shopper.js");
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const BASE = "http://127.0.0.1:8099";

const STORE = {
  storeName: "Bong",
  phone: "+68673001224",
  island: "South Tarawa",
  deliveryTruck: true,
  deliveryTruckCost: 5,
  deliveryPickPay: true,
};
const LINES = [
  { variantId: "v1", productId: "p1", label: "Rice", unitPrice: 6, qty: 2 },
  {
    variantId: "v2",
    productId: "p2",
    label: "Gone item",
    unitPrice: 3,
    qty: 1,
  },
];
const R = [];
const ok = (n, c, e) =>
  R.push([c ? "PASS" : "FAIL", n, e === undefined ? "" : String(e)]);

async function open(browser, page_, listReply) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 800 },
  });
  await signInShopper(ctx);
  await ctx.route("**/macros/s/**", (route) => {
    let action = "";
    try {
      action = (route.request().postDataJSON() || {}).action;
    } catch (e) {}
    try {
      if (!action)
        action =
          new URL(route.request().url()).searchParams.get("action") || "";
    } catch (e) {}
    if (action === "listProducts") {
      if (listReply === "network") return route.abort("failed");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(listReply),
      });
    }
    const out =
      action === "getStorePublicInfo"
        ? { ok: true, store: STORE }
        : { ok: true };
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(out),
    });
  });
  const page = await ctx.newPage();
  await page.addInitScript((lines) => {
    try {
      localStorage.setItem("skiri_active_store", "bong");
      localStorage.setItem("skiri_cart_bong", JSON.stringify(lines));
    } catch (e) {}
  }, LINES);
  await page.goto(BASE + page_, { waitUntil: "load" });
  return { ctx, page };
}

(async () => {
  const browser = await chromium.launch();
  const changed = {
    ok: true,
    products: [{ productId: "p1", variants: [{ variantId: "v1", price: 8 }] }],
  };

  // Cart page: price went 6 -> 8.
  let { ctx, page } = await open(browser, "/cart.html?store=bong", changed);
  await page
    .waitForSelector("#cart-price-notice", { timeout: 5000 })
    .catch(() => {});
  const notice = await page.textContent("#cart-price-notice").catch(() => "");
  ok(
    "cart page says prices changed",
    /Prices updated/.test(notice) && /Rice/.test(notice),
    notice,
  );
  const total = await page.textContent(".cart-line-total");
  ok("cart line shows the new total (2 x 8)", /16/.test(total), total);
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("skiri_cart_bong")),
  );
  ok("stored price updated", stored[0].unitPrice === 8, stored[0].unitPrice);
  ok(
    "line missing from the listing is left alone",
    stored[1].unitPrice === 3 && stored[1].qty === 1,
  );
  await ctx.close();

  // Checkout page: same.
  ({ ctx, page } = await open(browser, "/checkout.html", changed));
  await page
    .waitForSelector("#cart-price-notice", { timeout: 5000 })
    .catch(() => {});
  const cn = await page.textContent("#cart-price-notice").catch(() => "");
  ok("checkout says prices changed", /Prices updated/.test(cn), cn);
  const rev = await page.textContent("#review-subtotal");
  ok("checkout subtotal uses the new price (16 + 3)", /19/.test(rev), rev);
  await ctx.close();

  // Nothing changed: no notice.
  const same = {
    ok: true,
    products: [{ productId: "p1", variants: [{ variantId: "v1", price: 6 }] }],
  };
  ({ ctx, page } = await open(browser, "/cart.html?store=bong", same));
  await page.waitForSelector(".cart-line-total", { timeout: 5000 });
  ok(
    "no notice when nothing changed",
    (await page.$("#cart-price-notice")) === null,
  );
  await ctx.close();

  // Listing unreachable: keep the cart as it was, no notice, page still works.
  ({ ctx, page } = await open(browser, "/cart.html?store=bong", "network"));
  await page.waitForSelector(".cart-line-total", { timeout: 8000 });
  const kept = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("skiri_cart_bong")),
  );
  ok(
    "offline keeps the cart untouched",
    kept[0].unitPrice === 6 && (await page.$("#cart-price-notice")) === null,
  );
  await ctx.close();

  await browser.close();
  R.forEach((r) => console.log(r.join(" ")));
  const failed = R.filter((r) => r[0] === "FAIL").length;
  console.log(failed ? failed + " FAILED" : "ALL " + R.length + " PASSED");
  process.exit(failed ? 1 : 0);
})();
