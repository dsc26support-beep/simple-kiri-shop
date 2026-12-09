// Checkout failure paths. A refusal from the store (out of stock, minimum order,
// delivery method no longer available) must keep the form on screen and show the
// reason. Only a dead connection may switch to the send-it-yourself fallback,
// because only then did the order never reach the store.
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

async function runScenario(browser, createOrderReply) {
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
    if (action === "createOrder") {
      if (createOrderReply === "network") return route.abort("failed");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(createOrderReply),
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
  await page.addInitScript(() => {
    try {
      localStorage.setItem("skiri_active_store", "bong");
      localStorage.setItem(
        "skiri_cart_bong",
        JSON.stringify([
          {
            variantId: "v1",
            productId: "p1",
            label: "Rice",
            unitPrice: 6,
            qty: 1,
          },
        ]),
      );
    } catch (e) {}
  });
  await page.goto(BASE + "/checkout.html", { waitUntil: "load" });
  await page.waitForFunction(
    () => typeof storeInfo !== "undefined" && storeInfo && storeInfo.island,
    null,
    { timeout: 5000 },
  );
  await page.selectOption("#checkout-island", "South Tarawa");
  await page.evaluate(() => {
    const vs = document.getElementById("checkout-village");
    for (const o of vs.options) {
      if (o.value && o.value !== "Other (please specify)") {
        vs.value = o.value;
        vs.dispatchEvent(new Event("change", { bubbles: true }));
        break;
      }
    }
  });
  await page.waitForSelector('input[name="deliveryMethod"]');
  await page.fill("#customer-name", "Debby");
  await page.fill("#customer-email", "debby@example.com");
  await page.fill("#customer-phone", "7301234");
  await page.click("#place-order-btn");
  await page.waitForTimeout(800);
  const state = await page.evaluate(() => ({
    formHidden: document
      .getElementById("checkout-section")
      .classList.contains("hidden"),
    confirmHidden: document
      .getElementById("confirmation-section")
      .classList.contains("hidden"),
    error: document.getElementById("checkout-error").textContent,
    intro: document.getElementById("confirmation-intro")
      ? document.getElementById("confirmation-intro").textContent
      : "",
    btnEnabled: !document.getElementById("place-order-btn").disabled,
  }));
  await ctx.close();
  return state;
}

(async () => {
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
  });
  const results = [];
  const ok = (n, c, e) => results.push([c ? "PASS" : "FAIL", n, e || ""]);

  const refused = await runScenario(browser, {
    ok: false,
    error: "Rice is out of stock.",
  });
  ok(
    "refusal: form stays on screen",
    !refused.formHidden,
    JSON.stringify(refused),
  );
  ok(
    "refusal: real reason is shown",
    /out of stock/.test(refused.error),
    refused.error,
  );
  ok(
    'refusal: no "couldn\'t reach" fallback screen',
    refused.confirmHidden && !/couldn't reach/.test(refused.intro),
    refused.intro,
  );
  ok("refusal: shopper can try again", refused.btnEnabled);

  const dropped = await runScenario(browser, "network");
  ok(
    "dropped connection: fallback screen shown",
    dropped.formHidden && !dropped.confirmHidden,
    JSON.stringify(dropped),
  );
  ok(
    "dropped connection: says the store could not be reached",
    /couldn't reach/.test(dropped.intro),
    dropped.intro,
  );

  await browser.close();
  let failed = 0;
  console.log("\n--- Checkout: failure paths ---");
  for (const [st, n, e] of results) {
    if (st === "FAIL") failed++;
    console.log(`${st}  ${n}${e ? "  [" + e + "]" : ""}`);
  }
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
