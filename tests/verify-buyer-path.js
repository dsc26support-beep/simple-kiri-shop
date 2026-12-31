/**
 * A new buyer, on a small phone: cart -> account -> checkout -> no connection -> lost answer -> order -> payment -> receipt ->
 * review, and a cart with a sold out product. Real pages against the real backend sources (gas-harness). It guards the eleven
 * faults found by walking this road on 31 Dec 2026 (an order that was "received" without a connection, a second order after
 * a lost answer, no email and no way to the order for the buyer, no word on how to pay, ...).
 * Needs a static server at TX_BASE (default http://127.0.0.1:8099). Screenshots go to SHOT_DIR if set.
 */
const fs = require("fs");
const R = require("path").resolve(__dirname, "..") + "/";
const { makeBox } = require(R + "tests/lib/gas-harness.js");
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
const SHOT = process.env.SHOT_DIR || "";
let pass = 0,
  bad = 0;
const ok = (n, c, e) => {
  if (c) pass++;
  else bad++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      n +
      (c || e === undefined
        ? ""
        : "  [" +
          (typeof e === "string" ? e : JSON.stringify(e)).slice(0, 500) +
          "]"),
  );
};

const md = fs.readFileSync(R + "README.md", "utf8");
const heads = (first) =>
  md
    .match(new RegExp("`(" + first + " \\|[^`]+)`"))[1]
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
const box = makeBox(
  {
    Owners: [
      heads("OwnerId \\| StoreName").concat(
        "StoreBio",
        "BadgeVerified",
        "BadgeRecommended",
        "BadgeSuppressed",
      ),
    ],
    Products: [heads("ProductId")],
    Variants: [heads("VariantId")],
    Bookings: [heads("BookingId")],
    Orders: [heads("OrderId")],
    Sessions: [["Token", "OwnerId", "CreatedAt", "ExpiresAt"]],
    TwoFACodes: [heads("Token \\| OwnerId \\| Code")],
    AbandonedCarts: [heads("Id")],
    Conversations: [heads("ConversationId")],
    Messages: [heads("MessageId")],
  },
  { guest: true },
);
box.Logger = { log() {} };
Object.assign(box.__props, {
  ADMIN_EMAILS: "boss@mwakete.com",
  PEPPER: "pep",
  PASSWORD_ITERATIONS: "1000",
  TX_ROOMS: "on",
  POS_HUB: "on",
  SITE_BASE_URL: BASE,
  STORE_EXPIRY_LAUNCH: "2026-01-01T00:00:00Z",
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
box.setupSheets();
box.appendRowFromObject(box.getSheet("Owners"), {
  OwnerId: "adm",
  StoreName: "ADMIN",
  StoreSlug: "admin",
  Email: "boss@mwakete.com",
  Status: "active",
  CreatedAt: "2026-01-01",
});
box.appendRowFromObject(box.getSheet("Sessions"), {
  Token: "tok-admin",
  OwnerId: "adm",
  CreatedAt: "",
  ExpiresAt: new Date(Date.now() + 9e8).toISOString(),
});
const rows = (n) => (box.__sheets[n] ? box.__sheets[n].objects() : []);
const call = (method, arg) => {
  Object.keys(box.__cache).forEach((k) => {
    if (/ratelimit|rl:|custresend/i.test(k)) delete box.__cache[k];
  });
  return box[method](arg).s;
};
const post = (action, body) =>
  JSON.parse(
    call("doPost", {
      postData: { contents: JSON.stringify(Object.assign({ action }, body)) },
    }),
  );
const mail = () => box.__mail[box.__mail.length - 1];
const mailText = (m) => JSON.stringify(m).replace(/\\n/g, "\n");
/* ---- one store as sellers have it: truck free, ship, air fee open, four ways to pay ---- */
const signUp = (name, email) => {
  const a = post("registerCustomer", {
    name,
    email,
    phone: "73012345",
    password: "correct horse 9 battery",
  });
  return post("verifyCustomerEmail", {
    token: a.pendingToken,
    code: rows("CustomerCodes")
      .filter((r) => r.Email === email)
      .pop().Code,
  }).token;
};
const reg = post("registerOwner", {
  customerToken: signUp("Seller", "seller@example.com"),
  storeName: "Shoe Shop",
  phone: "73052000",
  messenger: "shoe.shop",
  about: "Shoes",
  storeType: "retailer",
});
const SELLER = reg.token;
const setUp = post("updateOwnerProfile", {
  token: SELLER,
  storeName: "Shoe Shop",
  phone: "73052000",
  messenger: "shoe.shop",
  storeBio: "Shoes",
  island: "Kiritimati",
  village: "Tabwakea",
  deliveryTruck: true,
  deliveryTruckCost: 0,
  deliveryShip: true,
  deliveryAirCargo: true,
  deliveryPickPay: false,
  paymentMethods: ["ib", "mpaisa", "cash"],
});
const addProduct = (name, price, stockQty) =>
  post("createProduct", {
    token: SELLER,
    name,
    category: "fashion",
    listingType: "product",
    productType: "single",
    variants: [{ label: "Standard", price, stockQty }],
    acknowledgeWarnings: true,
  });
const pShoes = addProduct("Sport Shoes", 45, 5).productId,
  pHat = addProduct("Sunday Hat", 20, 1).productId;
const SLUG = rows("Owners").find((o) => o.StoreName === "Shoe Shop").StoreSlug;
const EMAIL = "tia@example.com";
const wipe = () =>
  Object.keys(box.__cache).forEach((k) => {
    if (!/order/i.test(k)) delete box.__cache[k];
  });
const variant = (pid) => rows("Variants").find((v) => v.ProductId === pid);
const setStock = (pid, n) => {
  const s = box.__sheets.Variants;
  s.getRange(
    s.objects().findIndex((v) => v.ProductId === pid) + 2,
    s.grid[0].indexOf("StockQty") + 1,
  ).setValue(n);
  wipe();
};
const mailsTo = (to) =>
  box.__mail.map((m) => mailText(m)).filter((t) => t.includes('"' + to + '"'));

(async () => {
  ok("the store is ready", reg.ok && setUp.ok && pShoes && pHat, [reg, setUp]);
  const browser = await chromium.launch();
  const errors = [];
  let net = "on"; // "off": nothing gets through. "deaf": the order arrives, the answer does not.
  const phone = async () => {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: "block",
    });
    await ctx.addInitScript(() =>
      localStorage.setItem("skiri_cookie_consent", "accepted"),
    );
    await ctx.route("**/macros/s/**", (route) => {
      const q = route.request();
      if (net === "off") return route.abort("internetdisconnected");
      const out =
        q.method() === "POST"
          ? call("doPost", { postData: { contents: q.postData() } })
          : call("doGet", {
              parameter: Object.fromEntries(new URL(q.url()).searchParams),
            });
      if (net === "deaf" && /"createOrder"/.test(q.postData() || ""))
        return route.abort("connectionreset");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: out,
      });
    });
    await ctx.route(
      /accounts\.google\.com|fonts\.g|facebook|gstatic|googleapis|cloudflareinsights/,
      (r) => r.abort(),
    );
    const p = await ctx.newPage();
    p.setDefaultTimeout(7000);
    p.on("pageerror", (e) => errors.push(p.url() + " " + e.message));
    p.on("dialog", (d) => d.accept());
    return p;
  };
  const wait = (p, ms) => p.waitForTimeout(ms || 500);
  const words = async (p, sel) => // only what can be seen
    !(await p.locator(sel || 'main').first().isVisible().catch(() => false)) ? '' : (
      (await p
        .locator(sel || "main")
        .first()
        .innerText()
        .catch(() => "")) || ""
    ).replace(/\s+/g, " ");
  const settle = async (p, sel, re) => {
    for (let i = 0; i < 60; i++) {
      if (re.test(await words(p, sel))) return true;
      await wait(p, 150);
    }
    return false;
  };
  const fits = async (p, what) => {
    ok(
      what + ": nothing runs off the side",
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (SHOT)
      await p.screenshot({
        path: SHOT + "/" + what.replace(/\W+/g, "-") + ".png",
        fullPage: true,
      });
  };
  const put = async (p, pid) => {
    await p.goto(BASE + "/product.html?store=" + SLUG + "&product=" + pid);
    await p.locator("#product-detail .add-to-cart-btn").tap();
    await wait(p, 700);
  };
  const place = async (p, island, village) => {
    await p.selectOption("#checkout-island", { label: island });
    await p.selectOption("#checkout-village", { label: village });
    await wait(p, 300);
  };

  console.log("\n== A new buyer");
  const b = await phone();
  await put(b, pShoes);
  await b.goto(BASE + "/cart.html?store=" + SLUG);
  await b.locator("#checkout-btn").tap();
  await b.waitForURL(/customer-login/);
  await b.fill("#login-email", EMAIL);
  await b
    .locator("main button:visible", { hasText: /sign-in link/i })
    .first()
    .tap();
  await settle(b, "#login-code-hint", /We sent an email/);
  const hint = await words(b, "#login-code-hint");
  ok(
    "the code page tells a new buyer to tap the link, and that no code is needed",
    /New to Mwakete\? It has a link to create your account\. Tap that link; you need no code/.test(
      hint,
    ),
    hint,
  );
  ok(
    "and an old one what to do with the code",
    /Been here before\?.*6-digit code/.test(hint),
    hint,
  );
  await fits(b, "code page");
  const link = mailText(mail())
    .match(/https?:[^\s"'<>\\]+signup[^\s"'<>\\]*/)[0]
    .replace(/&amp;/g, "&");

  const m = await phone(); // the browser inside the mail app
  await m.goto(link);
  await m.fill("#signup-name", "Tia");
  await m.fill("#signup-password", "Marewen Bwai 47");
  await m.locator("#signup-form button[type=submit]").tap();
  await wait(m, 700);
  await m.fill(
    "#signup-code",
    String(
      rows("CustomerCodes")
        .filter((r) => r.Email === EMAIL)
        .pop().Code,
    ),
  );
  await m.locator("#signup-code-form button[type=submit]").tap();
  await m.waitForURL(/cart\.html/);
  await wait(m);
  ok(
    "made the account in the mail app: told where the cart is",
    /Your account is ready.*browser where you chose them/.test(
      await words(m, "#cart-empty"),
    ),
    await words(m, "#cart-empty"),
  );
  await fits(m, "cart in the other browser");
  const n = await phone();
  await n.goto(BASE + "/cart.html");
  await wait(n, 700);
  ok(
    "an ordinary empty cart does not say that",
    !/Your account is ready/.test(await words(n, "#cart-empty")),
  );

  const token = await m.evaluate(() =>
    localStorage.getItem("skiri_customer_token"),
  );
  await b.evaluate(
    ([t, e]) => {
      localStorage.setItem("skiri_customer_token", t);
      localStorage.setItem(
        "skiri_customer_profile",
        JSON.stringify({ name: "Tia", email: e }),
      );
    },
    [token, EMAIL],
  );

  console.log("\n== Checkout");
  await b.goto(BASE + "/checkout.html");
  await settle(b, "#checkout-pay", /How to pay/);
  ok(
    "says how this store is paid",
    /this store takes IB, MPaisa, Cash/.test(await words(b, "#checkout-pay")),
    await words(b, "#checkout-pay"),
  );
  await place(b, "Abaiang", "Tuarabu").catch(async () => {
    await b.selectOption("#checkout-village", { index: 1 });
  });
  ok(
    "no way there at all: said as before",
    /can't deliver to your island/.test(await words(b, "#delivery-alert")),
    await words(b, "#delivery-alert"),
  );
  await place(b, "South Tarawa", "Betio");
  ok(
    "ship from AUD 500: said, with what the order is now",
    /ship, for orders from AUD 500\.00\. Yours is AUD 45\.00/.test(
      await words(b, "#delivery-method-help"),
    ),
    await words(b, "#delivery-method-help"),
  );
  await place(b, "Kiritimati", "Tabwakea");
  ok(
    "same island: nothing about ship",
    !/ship/.test(await words(b, "#delivery-method-help")),
  );
  await b.fill("#customer-name", "Tia");
  await b.fill("#customer-phone", "73098765");
  await fits(b, "checkout");

  console.log("\n== No connection");
  net = "off";
  await b.locator("#place-order-btn").tap();
  await settle(b, "#confirmation-section", /not confirmed yet/);
  let t = await words(b, "#confirmation-section");
  ok(
    "never says that the order was received",
    /Your order is not confirmed yet/.test(t) && !/Order Received/.test(t),
    t,
  );
  ok(
    "offers to try again, and says that the cart is kept",
    /Try again/.test(t) && /cart is kept/.test(t),
    t,
  );
  ok(
    "no way to an order that may not exist",
    !(await b.isVisible("#confirmation-order-link")),
  );
  await fits(b, "not confirmed");
  net = "deaf";
  await b.locator("#order-try-again").tap();
  await wait(b, 600);
  await settle(b, "#confirmation-section", /not confirmed yet/);
  ok(
    "the order arrives, the answer is lost: one order at the store",
    rows("Orders").length === 1 &&
      /not confirmed yet/.test(await words(b, "#confirmation-section")),
    rows("Orders").length,
  );
  net = "on";
  await b.goto(BASE + "/cart.html?store=" + SLUG);
  await b.locator("#checkout-btn").tap();
  await b.waitForURL(/checkout/);
  await wait(b, 1200);
  await b.locator("#place-order-btn").tap();
  await settle(b, "#confirmation-section", /Order Received/);
  t = await words(b, "#confirmation-section");
  ok(
    "ordered again from a fresh page: still one order, one pair held",
    rows("Orders").length === 1 && Number(variant(pShoes).ReservedQty) === 1,
    [rows("Orders").length, variant(pShoes).ReservedQty],
  );
  const order = rows("Orders")[0];
  ok(
    "and the buyer now reads that it was received, with its number",
    /Order Received/.test(t) &&
      t.includes(order.OrderId) &&
      !(await b.isVisible("#order-try-again")),
    t,
  );
  ok(
    "still CALL SELLER NOW, and how to pay",
    /CALL SELLER NOW! to inform them/.test(t) &&
      /this store takes IB, MPaisa, Cash/.test(t),
    t,
  );
  await fits(b, "order received");

  console.log("\n== The buyer's email");
  const copies = mailsTo(EMAIL).filter((x) =>
    /Your order at Shoe Shop/.test(x),
  );
  ok("one copy, not two", copies.length === 1, copies.length);
  const c = copies[0] || "";
  ok(
    "with the products, the total, how to pay and the store's phone",
    /1 x Sport Shoes = AUD 45\.00/.test(c) &&
      /Total: AUD 45\.00/.test(c) &&
      /takes IB, MPaisa, Cash/.test(c) &&
      /73052000/.test(c),
    c,
  );
  ok(
    "and the way to the order",
    c.includes("/order-room.html?order=" + order.OrderId + "&as=buyer"),
    c,
  );
  ok(
    "the seller still gets one",
    mailsTo("seller@example.com").filter((x) => /New order /.test(x)).length ===
      1,
  );

  console.log("\n== The order room");
  await b.locator("#confirmation-order-link").tap();
  await b.waitForURL(/order-room/);
  await settle(b, "#tx-next-hint", /How to pay/);
  t = await words(b, "#tx-next-hint");
  ok(
    "says how to pay, and how to cancel",
    /Shoe Shop takes IB, MPaisa, Cash/.test(t) &&
      /To cancel, message the seller/.test(t),
    t,
  );
  await fits(b, "order room");
  const room = (side, tok) => (a, x) =>
    post(a, Object.assign({ side, token: tok, orderId: order.OrderId }, x));
  const buyer = room("buyer", token),
    seller = room("seller", SELLER),
    today = new Date().toISOString().slice(0, 10);
  let r = buyer("txSubmitPayment", {
    method: "mobile_money",
    reference: "MP12345",
    amount: 45,
  });
  await b.reload();
  await settle(b, "#tx-next-hint", /You sent your payment/);
  ok(
    "details sent: no longer asked if they paid",
    r.ok &&
      /The seller checks their account/.test(await words(b, "#tx-next-hint")) &&
      /Send payment details again/.test(await words(b, "#tx-action-buttons")),
    [r, await words(b, ".tx-next")],
  );
  await b.goto(BASE + "/customer-dashboard.html");
  await settle(b, ".cust-kpis", /Active orders\s*1/);
  t = await words(b, ".cust-kpis");
  ok(
    "an order that was not sent is not on its way",
    /Not finished yet/.test(t) && !/On their way/.test(t),
    t,
  );
  r = [
    seller("txVerifyPayment", {
      result: "verified",
      checkedSource: true,
      method: "mobile_money",
      reference: "MP12345",
      amountReceived: 45,
    }),
    seller("txChecklist", { checklist: { lines: [{ index: 0, ok: true }] } }),
    seller("txMarkReady", {}),
    seller("txDispatch", { dispatch: { date: today, method: "Truck" } }),
    buyer("txConfirmReceipt", { choice: "ok" }),
  ];
  ok(
    "paid, sent, received",
    r.every((x) => x.ok) && rows("Orders")[0].Status === "Fulfilled",
    r,
  );
  await b.goto(BASE + "/order-room.html?order=" + order.OrderId + "&as=buyer");
  await settle(b, "#tx-action-buttons", /Review Sport Shoes/);
  ok(
    "received: the room invites a review",
    /Review Sport Shoes/.test(await words(b, "#tx-action-buttons")),
  );
  await b.goto(BASE + "/customer-dashboard.html");
  await settle(b, "main", /Review Sport Shoes/);
  await b.locator("a.review-link").first().tap();
  await b.waitForURL(/product\.html/);
  await wait(b, 1500);
  ok(
    "and so does the account: straight to the open form",
    (await b
      .locator("#reviews-section")
      .evaluate((e) => e.open && !e.hidden)) &&
      /Your rating/.test(await words(b, "#reviews-section")),
    await words(b, "#reviews-section"),
  );

  console.log("\n== Sold out in the cart");
  await put(b, pHat);
  await put(b, pShoes);
  setStock(pHat, 0);
  await b.goto(BASE + "/cart.html?store=" + SLUG);
  await settle(b, "#cart-items", /Sold out/);
  ok(
    "the cart says it by the product",
    /Sold out\. Remove it to order the rest/.test(
      await words(b, "#cart-items"),
    ),
    await words(b, "#cart-items"),
  );
  await b.locator("#checkout-btn").tap();
  await wait(b);
  ok(
    "and stops there, not after the whole form",
    /cart\.html/.test(b.url()) &&
      /First change Sunday Hat/.test(await words(b, "#cart-stop")),
    await words(b, "#cart-stop"),
  );
  await fits(b, "cart with a sold out product");
  await b
    .locator(".cart-line", { hasText: "Sunday Hat" })
    .locator('[data-action="remove"]')
    .tap();
  await wait(b);
  await b.locator(".cart-line-qty").first().fill("9");
  await wait(b);
  ok(
    "more than there are: how many are left",
    /Only 4 left/.test(await words(b, "#cart-items")),
    await words(b, "#cart-items"),
  );
  await b.locator(".cart-line-qty").first().fill("2");
  await wait(b);
  await b.locator("#checkout-btn").tap();
  await b.waitForURL(/checkout/);
  ok("put right: on to the checkout", true);
  await place(b, "Kiritimati", "Tabwakea");
  await b.locator("#place-order-btn").tap();
  await settle(b, "#confirmation-section", /Order Received/);
  ok("a different order is a second order", rows("Orders").length === 2);

  ok("no page errors", !errors.length, errors);
  console.log(`\n${pass}/${pass + bad} passed`);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.error("FAILED: " + e.message);
  process.exit(1);
});
