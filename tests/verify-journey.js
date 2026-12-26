/**
 * The whole marketplace from empty, as after the clean-up (CleanUp.gs): every
 * public page with nothing in it, admin and seller come in, the test data
 * (TestData.gs), a shopper buys in the browser, pick-up, review, invoice,
 * cancel, booking, chat, a till, then every page filled in as guest, shopper,
 * seller and admin on a phone and a computer. Real pages against the real
 * backend sources (gas-harness); tabs get the headings README.md asks for.
 */
const fs = require("fs");
const R = require("path").resolve(__dirname, "..") + "/";
const { makeBox } = require(R + "tests/lib/gas-harness.js");
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
let pass = 0,
  bad = 0;
const ok = (n, c, e) => {
  c ? pass++ : bad++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      n +
      (c || e === undefined
        ? ""
        : "  [" +
          (typeof e === "string" ? e : JSON.stringify(e)).slice(0, 400) +
          "]"),
  );
  return c;
};

/* ---- the tabs, with the headings the README tells the owner to make ---- */
const md = fs.readFileSync(R + "README.md", "utf8");
const heads = (first) =>
  md
    .match(new RegExp("`(" + first + " \\|[^`]+)`"))[1]
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
const tabs = {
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
};
const box = makeBox(tabs, { guest: true });
const log = [];
box.Logger = { log: (m) => log.push(String(m)) };
Object.assign(box.__props, {
  ADMIN_EMAILS: "boss@mwakete.com",
  PEPPER: "pep",
  PASSWORD_ITERATIONS: "1000",
  TX_ROOMS: "on",
  POS_HUB: "on",
  CONTACTS_SMS: "on",
  SITE_BASE_URL: BASE,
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
// the admin row, as the clean-up leaves it
box.appendRowFromObject(box.getSheet("Owners"), {
  OwnerId: "adm",
  StoreName: "ADMIN",
  StoreSlug: "admin",
  Email: "boss@mwakete.com",
  Status: "active",
  CreatedAt: "2026-01-01",
});

const apiErrors = [];
const post = (action, body) => {
  Object.keys(box.__cache).forEach((k) => {
    if (/ratelimit|rl:|custresend/i.test(k)) delete box.__cache[k];
  });
  return JSON.parse(
    box.doPost({
      postData: { contents: JSON.stringify(Object.assign({ action }, body)) },
    }).s,
  );
};
const get = (action, q) =>
  JSON.parse(box.doGet({ parameter: Object.assign({ action }, q) }).s);
const rows = (n) => (box.__sheets[n] ? box.__sheets[n].objects() : []);
const signUp = (name, email) => {
  const a = post("registerCustomer", {
    name,
    email,
    phone: "73012345",
    password: "correct horse 9 battery",
  });
  const c = rows("CustomerCodes")
    .filter((r) => r.Email === email)
    .pop();
  const v = post("verifyCustomerEmail", {
    token: a.pendingToken,
    code: c && c.Code,
  });
  ok(
    `${name}: signs up and confirms the emailed code`,
    a.ok && v.ok && v.token,
    [a, v],
  );
  return v.token;
};
const stock = (vid) => {
  const v = rows("Variants").find((x) => x.VariantId === vid);
  return Number(v.StockQty) - (Number(v.ReservedQty) || 0);
};

(async () => {
  const browser = await chromium.launch();
  const open = async (who, w) => {
    const ctx = await browser.newContext({
      viewport: { width: w || 390, height: 844 },
      serviceWorkers: "block",
    });
    await ctx.route("**/accounts.google.com/**", (r) => r.abort());
    await ctx.route("**/fonts.g*/**", (r) => r.abort());
    await ctx.addInitScript(
      (s) => {
        Object.entries(s).forEach(([k, v]) => {
          if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
        });
      },
      Object.assign({ skiri_cookie_consent: "accepted" }, who || {}),
    );
    await ctx.route("**/macros/s/**", (route) => {
      const b = route.request().postData();
      let out, action;
      try {
        if (b) {
          action = JSON.parse(b).action;
          out = box.doPost({ postData: { contents: b } }).s;
        } else {
          const q = Object.fromEntries(
            new URL(route.request().url()).searchParams,
          );
          action = q.action;
          out = box.doGet({ parameter: q }).s;
        }
      } catch (e) {
        out = JSON.stringify({ ok: false, error: "CRASH " + e.message });
      }
      const j = JSON.parse(out);
      if (!j.ok) apiErrors.push(`${action}: ${j.error}`);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: out,
      });
    });
    ctx.errs = [];
    return ctx;
  };
  const visit = async (ctx, path, label) => {
    const p = await ctx.newPage();
    const errs = [],
      missing = [];
    p.on("pageerror", (e) => { if (!/sandboxed and lacks|context is sandboxed/.test(e.message)) errs.push(e.message); });
    p.on("response", (r) => {
      if (r.status() >= 400 && r.url().startsWith(BASE))
        missing.push(r.url().slice(BASE.length));
    });
    const n0 = apiErrors.length;
    await p.goto(BASE + path, { waitUntil: "load" });
    await p.waitForTimeout(700);
    const wide = await p.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    const spin = await p.evaluate(
      () =>
        [
          ...document.querySelectorAll(".loading, .spinner, [aria-busy=true]"),
        ].filter((e) => e.offsetParent && !e.closest("[hidden]")).length,
    );
    const api = apiErrors.slice(n0);
    const good = !errs.length && !missing.length && wide <= 1 && !api.length;
    ok(`${label} ${path}`, good, { errs, missing, wide, api });
    if (spin)
      console.log("      note: still shows a loading state:", path, spin);
    return p;
  };
  const crawl = async (ctx, list, label) => {
    for (const x of list) {
      const p = await visit(ctx, x, label);
      await p.close();
    }
  };

  console.log("\n== 1. An empty marketplace");
  const PUBLIC = [
    "/index.html",
    "/stores.html",
    "/categories.html",
    "/categories.html?q=rice",
    "/cart.html",
    "/my-carts.html",
    "/recent.html",
    "/customer-tips.html",
    "/customer-login.html",
    "/help.html",
    "/free-pos.html",
    "/terms.html",
    "/privacy.html",
    "/data-deletion.html",
    "/driver.html",
    "/offline.html",
    "/owner/login.html",
    "/sms-stop.html",
    "/unsubscribe.html",
  ];
  let guest = await open();
  await crawl(guest, PUBLIC, "guest");
  ok(
    "no store is listed",
    get("listStores").stores.length === 0,
    get("listStores"),
  );

  console.log("\n== 2. Admin and seller come in");
  const bossTok = signUp("Boss", "boss@mwakete.com");
  let r = post("ownerFromCustomer", { customerToken: bossTok });
  const adm = post("verifyLoginCode", {
    pendingToken: r.pendingToken,
    code: (rows("TwoFACodes").pop() || {}).Code,
  });
  ok(
    "admin opens the admin store with the emailed code",
    r.twoFactorRequired && adm.ok && adm.token,
    [r, adm],
  );
  const selTok = signUp("Teaube", "teaube@x.test");
  r = post("registerOwner", {
    customerToken: selTok,
    storeName: "Nei Recharge",
    phone: "73052000",
    messenger: "nei.recharge",
    about: "All sorts",
    storeType: "retailer",
  });
  ok("a seller opens the store Nei Recharge", r.ok && r.token, r);
  const sTok = r.token;
  r = post("updateOwnerProfile", {
    token: sTok,
    storeName: "Nei Recharge",
    phone: "73052000",
    messenger: "nei.recharge",
    island: "South Tarawa",
    village: "Betio",
    deliveryPickPay: true,
    deliveryTruck: true,
    storeBio: "Test store",
  });
  ok("the seller saves island, village and pick-up", r.ok, r);

  console.log("\n== 3. The test data");
  let msg = "";
  try {
    msg = box.addTestProducts();
  } catch (e) {
    msg = e.message;
  }
  const mine = rows("Products").filter(
    (p) => /^TEST - /.test(p.Name) && p.Status === "active",
  );
  ok("addTestProducts adds 150 products to it", mine.length === 150, msg);
  const slug = rows("Owners").find(
    (o) => o.StoreName === "Nei Recharge",
  ).StoreSlug;
  Object.keys(box.__cache).forEach((k) => delete box.__cache[k]);
  const cats = [...new Set(mine.map((p) => p.Category))];
  for (const c of cats) {
    const s = get("searchProducts", { category: c });
    ok(`category ${c} shows its products`, s.ok && s.products.length > 0, s);
  }
  ok(
    "search finds one by name",
    get("searchProducts", { q: "Bluetooth speaker" }).products.length > 0,
  );

  console.log("\n== 4. A shopper buys, in the browser");
  const cTok = signUp("Tia", "tia@x.test");
  const shopper = {
    skiri_customer_token: cTok,
    skiri_customer_profile: JSON.stringify({
      name: "Tia",
      email: "tia@x.test",
      phone: "73012345",
    }),
  };
  const sh = await open(shopper);
  const goods = mine.filter((p) => p.ListingType === "product");
  const prod = goods.find((p) => p.Category === "home") || goods[0];
  const vid = rows("Variants").find(
    (v) => v.ProductId === prod.ProductId,
  ).VariantId;
  const before = stock(vid);
  let p = await visit(
    sh,
    `/product.html?store=${slug}&product=${prod.ProductId}`,
    "shopper",
  );
  ok(
    "the product page shows its name and price",
    (await p.textContent("#product-detail")).includes(prod.Name),
    await p.textContent("#product-detail").catch(() => ""),
  );
  await p.click("#product-detail .add-to-cart-btn");
  await p.waitForTimeout(500);
  const cart = await p.evaluate(
    (s) => localStorage.getItem("skiri_cart_" + s),
    slug,
  );
  ok("it goes in the cart", !!cart && JSON.parse(cart).length === 1, cart);
  await p.close();
  p = await visit(sh, `/checkout.html?store=${slug}`, "shopper");
  await p.fill("#customer-name", "Tia").catch(() => {});
  await p.fill("#customer-phone", "73012345").catch(() => {});
  await p.selectOption("#checkout-island", "South Tarawa");
  await p.waitForTimeout(300);
  await p.selectOption("#checkout-village", "Betio").catch(async () => {
    await p.selectOption("#checkout-village", { index: 1 });
  });
  await p.waitForTimeout(300);
  const radio = p.locator('input[type=radio][value="pickPay"]');
  if (await radio.count()) await radio.first().check({ force: true });
  await p.click("#place-order-btn");
  await p.waitForTimeout(1500);
  const ord = rows("Orders").pop();
  ok(
    "the order reaches the seller",
    !!ord && ord.StoreSlug === slug && ord.CustomerEmail === "tia@x.test",
    [
      ord,
      await p
        .textContent("main")
        .then((t) => t.replace(/\s+/g, " ").slice(0, 300)),
    ],
  );
  await p.close();
  const oid = ord.OrderId;
  ok(
    "the seller is emailed about it",
    box.__mail.some(
      (m) =>
        JSON.stringify(m).includes("teaube@x.test") &&
        JSON.stringify(m).includes(oid),
    ),
    box.__mail.length,
  );
  ok("one item is held in stock", stock(vid) === before - 1, [
    before,
    stock(vid),
  ]);

  console.log("\n== 5. Pay, collect, finish");
  const as = (side, token) => (a, b) =>
    post(a, Object.assign({ side, token, orderId: oid }, b));
  const buyer = as("buyer", cTok),
    seller = as("seller", sTok),
    today = new Date().toISOString().slice(0, 10);
  r = seller("txChecklist", { checklist: { lines: [{ index: 0, ok: true }] } });
  ok("seller checks the goods", r.ok, r);
  r = seller("txMarkReady", {
    collection: { instructions: "Collect at Betio shop", when: "Friday" },
  });
  ok("seller marks it ready", r.ok, r);
  r = buyer("sendTxMessage", { text: "I will come Friday" });
  ok("buyer writes in the order room", r.ok, r);
  r = seller("txHandover", {
    handover: { date: today, cashReceived: true, amount: Number(ord.Total) },
  });
  ok("handed over for cash", r.ok, r);
  r = buyer("txConfirmReceipt", { choice: "ok" });
  ok(
    "buyer confirms",
    r.ok &&
      rows("Orders").find((o) => o.OrderId === oid).Status === "Fulfilled",
    r,
  );
  ok(
    "stock ends one lower",
    stock(vid) === before - 1 &&
      Number(rows("Variants").find((v) => v.VariantId === vid).StockQty) ===
        before - 1,
    rows("Variants").find((v) => v.VariantId === vid),
  );
  r = post("submitReview", {
    token: cTok,
    productId: prod.ProductId,
    rating: 5,
    comment: "Good",
  });
  ok("the buyer reviews it", r.ok, r);
  ok("no invoice when the buyer did not ask for one", !post("sendInvoice", { token: sTok, orderId: oid }).ok);
  ok("the seller switches invoices on", post("saveInvoiceSettings", { token: sTok, enabled: true }).ok);
  const o3 = post("createOrder", { storeSlug: slug, customerSession: cTok, items: [{ variantId: vid, qty: 1 }], customerName: "Tia", customerPhone: "73012345", island: "South Tarawa", village: "Betio", deliveryMethod: "pickPay", wantInvoice: true });
  r = post("sendInvoice", { token: sTok, orderId: o3.orderId });
  ok("the seller sends an invoice that was asked for", o3.ok && r.ok, [o3, r]);
  const doc = rows("Invoices").pop();
  const inv = doc && get("getInvoiceDocument", { d: doc.Token });
  ok("the buyer can open it", !!doc && inv.ok, [doc, inv]);
  post("txCancel", { side: "seller", token: sTok, orderId: o3.orderId, reason: "Test order" });

  console.log("\n== 6. A cancelled order gives its stock back");
  const o2 = post("createOrder", {
    storeSlug: slug,
    customerSession: cTok,
    items: [{ variantId: vid, qty: 3 }],
    customerName: "Tia",
    customerPhone: "73012345",
    island: "South Tarawa",
    village: "Betio",
    deliveryMethod: "pickPay",
  });
  const held = stock(vid);
  ok("the buyer cannot cancel in the room, only the seller", !post("txCancel", { side: "buyer", token: cTok, orderId: o2.orderId, reason: "Changed my mind" }).ok);
  r = post("txCancel", {
    side: "seller",
    token: sTok,
    orderId: o2.orderId,
    reason: "Changed my mind",
  });
  ok(
    "3 held, then given back",
    o2.ok && held === before - 4 && r.ok && stock(vid) === before - 1,
    [o2, r, held, stock(vid)],
  );
  r = post("createOrder", {
    storeSlug: slug,
    customerSession: cTok,
    items: [{ variantId: vid, qty: 9999 }],
    customerName: "Tia",
    customerPhone: "73012345",
    island: "South Tarawa",
    village: "Betio",
    deliveryMethod: "pickPay",
  });
  ok("more than there is: refused", !r.ok, r);
  r = post("createOrder", {
    storeSlug: slug,
    items: [{ variantId: vid, qty: 1 }],
    customerName: "X",
    customerPhone: "73012345",
    island: "South Tarawa",
    village: "Betio",
    deliveryMethod: "pickPay",
  });
  ok("a guest cannot order", !r.ok, r);

  console.log("\n== 7. Booking, chat, follow, till");
  const rent =
    mine.find((x) => x.ListingType === "rental" && x.Category === "hire") ||
    mine.find((x) => x.ListingType === "rental");
  const rv = rows("Variants").find((v) => v.ProductId === rent.ProductId);
  const day = (n) =>
    new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  r = post("createBookingRequest", {
    storeSlug: slug,
    customerSession: cTok,
    customerName: "Tia",
    customerPhone: "73012345",
    island: "South Tarawa",
    village: "Betio",
    productId: rent.ProductId,
    variantId: rv.VariantId,
    startDate: day(3),
    endDate: day(5),
  });
  ok("a rental is requested", r.ok, r);
  const bk = rows("Bookings").pop();
  r = post("updateBookingStatus", {
    token: sTok,
    bookingId: bk && bk.BookingId,
    status: "Confirmed",
  });
  ok("the seller confirms it", r.ok, r);
  r = post("sendMessage", {
    storeSlug: slug,
    customerSession: cTok,
    customerToken: "chat-tok-1234567890abcdef",
    customerName: "Tia",
    body: "Do you have more fans?",
    senderType: "customer",
  });
  const inbox = post("getVendorConversations", { token: sTok });
  ok(
    "a chat message reaches the seller",
    r.ok && inbox.ok && JSON.stringify(inbox).includes("fans"),
    [r, inbox],
  );
  ok(
    "the shopper follows and likes the store",
    post("followStore", { token: cTok, storeSlug: slug }).ok &&
      post("likeStore", { token: cTok, storeSlug: slug }).ok,
  );
  const code = post("createPosTillCode", { token: sTok });
  const till = post("pairPosTill", { code: code.code, name: "Counter" });
  ok("a till is linked with a one-time code", code.ok && till.ok, [code, till]);
  ok(
    "the same code does not work twice",
    !post("pairPosTill", { code: code.code, name: "Again" }).ok,
  );

  console.log(
    "\n== 8. Every page, filled, as each person (phone and computer)",
  );
  for (const w of [390, 1280]) {
    const g = await open(null, w);
    await crawl(
      g,
      [
        "/index.html",
        "/stores.html",
        "/categories.html",
        "/categories.html?category=home",
        "/categories.html?q=lamp",
        `/store.html?store=${slug}`,
        `/product.html?store=${slug}&product=${prod.ProductId}`,
        `/product.html?store=${slug}&product=${rent.ProductId}`,
        "/customer-tips.html",
      ],
      `guest ${w}`,
    );
    if (w === 390) {
      p = await visit(g, `/store.html?store=${slug}`, "guest shot");
      await p.close();
      p = await visit(g, "/index.html", "guest shot");
      await p.close();
    }
    const c = await open(shopper, w);
    await crawl(
      c,
      [
        "/customer-dashboard.html",
        "/customer-messages.html",
        `/order-room.html?order=${oid}`,
        "/my-carts.html",
        "/recent.html",
        `/cart.html?store=${slug}`,
        `/checkout.html?store=${slug}`,
      ],
      `shopper ${w}`,
    );
    const prof = (t) =>
      JSON.stringify(post("getOwnerProfile", { token: t }).owner || {});
    const s = await open(
      { skiri_owner_token: sTok, skiri_owner_profile: prof(sTok) },
      w,
    );
    await crawl(
      s,
      [
        "dashboard",
        "products",
        "orders",
        "bookings",
        "messages",
        "inventory",
        "inventory-sync",
        "invoices",
        "integrations",
        "settings",
        "campaigns",
        "engagement",
        "contacts",
        "sms",
        "feature",
      ]
        .map((x) => `/owner/${x}.html`)
        .concat(`/order-room.html?order=${oid}&side=seller`),
      `seller ${w}`,
    );
    const a = await open(
      { skiri_owner_token: adm.token, skiri_owner_profile: prof(adm.token) },
      w,
    );
    await crawl(a, ["/owner/admin.html"], `admin ${w}`);
  }

  console.log("\n== 9. Who may do what");
  ok(
    "a seller cannot use admin",
    !post("getAdminOverview", { token: sTok }).ok,
  );
  ok(
    "the admin overview works",
    post("getAdminOverview", { token: adm.token }).ok,
    post("getAdminOverview", { token: adm.token }),
  );
  const other = signUp("Zed", "zed@x.test");
  ok(
    "another shopper cannot open the order",
    !post("getTxRoom", { side: "buyer", token: other, orderId: oid }).ok,
  );
  ok("no token, no orders", !post("listOwnerOrders", {}).ok);

  console.log("\n== 10. Take the test data out again");
  msg = box.removeTestProducts();
  ok(
    "removeTestProducts takes all 150 off the site",
    /^Removed 150 /.test(msg),
    msg,
  );

  await browser.close();
  console.log(`\n${pass}/${pass + bad} passed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.log("STOPPED", e.stack);
  process.exit(1);
});
