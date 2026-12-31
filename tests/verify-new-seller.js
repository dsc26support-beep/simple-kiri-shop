/**
 * A new seller, from nothing, by taps only on a small phone: no account -> account by email -> open a store -> settings
 * -> first product -> till code -> first order. Real pages against the real backend sources (gas-harness).
 * verify-journey.js tests the whole marketplace but opens the store by talking to the backend; what the seller SEES on
 * the way was never tested, and that is where seven faults were (31 Dec 2026).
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
const EMAIL = "nei.tere@example.com";

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const phone = async () => {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: "block",
    });
    await ctx.route("**/macros/s/**", (route) => {
      const q = route.request();
      const out =
        q.method() === "POST"
          ? call("doPost", { postData: { contents: q.postData() } })
          : call("doGet", {
              parameter: Object.fromEntries(new URL(q.url()).searchParams),
            });
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: out,
      });
    });
    await ctx.route(
      /accounts\.google\.com|fonts\.g|facebook|gstatic|googleusercontent|cloudflareinsights/,
      (r) => r.abort(),
    );
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.said = [];
    p.on("pageerror", (e) => errors.push(p.url() + " " + e.message));
    p.on("dialog", (d) => {
      p.said.push(d.message());
      d.accept();
    });
    return p;
  };
  const read = async (p, sel) =>
    (
      await p
        .locator(sel || "main")
        .first()
        .innerText()
    ).replace(/\s+/g, " ");
  const shot = async (p, name) => {
    if (SHOT) await p.screenshot({ path: `${SHOT}/seller-${name}.png` });
  };
  const settle = (p) => p.waitForTimeout(500);
  try {
    // ---- 1. no account yet: the way back to opening a store is never lost
    let s = await phone();
    await s.goto(BASE + "/owner/login.html?tab=register");
    await settle(s);
    ok(
      "before opening: both ways in are offered",
      (await s.isVisible("#register-gate-signin")) &&
        (await s.isVisible("#register-gate-signup")),
    );
    await shot(s, "gate");
    await s.tap("#register-gate-signin");
    await settle(s);
    await s.fill("#login-email", EMAIL);
    await s.tap("#login-submit");
    await settle(s);
    ok(
      "an email without an account: the page says that there may be a link and no code",
      /New to Mwakete\? It has a link to create your account.*you need no code/.test(await read(s, "#login-code-hint")),
      await read(s, "#login-code-hint"),
    );
    const known = post("registerCustomer", {
      name: "Known",
      email: "known@example.com",
      password: "Marewen Bwai 40",
    });
    post("verifyCustomerEmail", {
      token: known.pendingToken,
      code: rows("CustomerCodes").pop().Code,
    });
    const s0 = await phone();
    await s0.goto(BASE + "/customer-login.html");
    await settle(s0);
    await s0.fill("#login-email", "known@example.com");
    await s0.tap("#login-submit");
    await settle(s0);
    const plain = (t) => t.replace(/\S*@example\.com/, "X");
    ok(
      "an email with an account reads just the same, so nobody can find out",
      plain(await read(s0, "#login-code-hint")) ===
        plain(await read(s, "#login-code-hint")),
    );
    const notice = mailText(
      box.__mail.find((m) => /there is no account/.test(JSON.stringify(m))),
    );
    ok(
      "the email says that it has no code",
      /no code: use the link/.test(notice),
      notice,
    );
    const link = notice.match(/http\S*tab=signup\S*/)[0].replace(/["\]]+$/, "");
    await s.goto(link);
    await settle(s);
    ok(
      "its link fills in the email",
      (await s.inputValue("#signup-email")) === EMAIL,
    );
    await s.fill("#signup-name", "Nei Tere");
    await s.fill("#signup-password", "Marewen Bwai 47");
    await s.locator("#signup-form button[type=submit]").tap();
    await settle(s);
    ok(
      "the link in the code email knows the way too",
      /verify=\S*next=owner%2Flogin\.html/.test(mailText(mail())),
      mailText(mail()),
    );
    await s.fill("#signup-code", String(rows("CustomerCodes").pop().Code));
    await s.locator("#signup-code-form button[type=submit]").tap();
    await s.waitForURL("**/owner/login.html?tab=register");
    await settle(s);
    ok(
      "after the code: back at opening the store",
      await s.isVisible("#register-store-name"),
    );
    ok(
      "a link to another site is never put in an email",
      (() => {
        post("loginCustomer", {
          email: "x1@example.com",
          next: "https://evil.example/a.html",
        });
        return !/evil/.test(mailText(mail()));
      })(),
    );

    // ---- 4, 5. told before the store is opened
    const form = await read(s, "#register-fields");
    ok(
      "told before opening: only Mwakete changes the type, and what a retailer on South Tarawa cannot list",
      /only Mwakete can change it later/.test(form) &&
        /Food & Groceries/.test(form),
    );
    ok(
      "told before opening: call within 21 days, with the number",
      /within 21 days/.test(form) &&
        (await s.locator('#register-fields a[href="tel:73052765"]').count()) ===
          1,
    );
    await s.fill("#register-store-name", "Nei Tere Shop");
    await s.fill("#register-phone", "73012345");
    await s.fill("#register-messenger", "nei.tere");
    await s.tap("#register-submit-btn");
    await s.waitForURL("**/owner/settings.html");
    await settle(s);

    // ---- 3. the welcome email
    const welcome = mailText(
      box.__mail.find(
        (m) =>
          /store is open/.test(JSON.stringify(m)) &&
          JSON.stringify(m).includes(EMAIL),
      ),
    );
    ok(
      "the welcome email speaks of the Mwakete account, not of a store password",
      /Sign in with your Mwakete account \(nei\.tere@example\.com\)/.test(
        welcome,
      ) && !/password you chose|username/.test(welcome),
      welcome,
    );
    ok(
      "and says what to do now, with the 21 days",
      /Finish Settings[\s\S]*first product[\s\S]*within 21 days on 73052765/.test(
        welcome,
      ),
      welcome,
    );

    // ---- 2. Save says what is missing, on the screen
    const seen = () =>
      s.evaluate(() => {
        const e = document.getElementById("settings-field-error");
        if (!e) return "";
        const r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight - 60
          ? e.textContent
          : "OFF SCREEN " + e.textContent;
      });
    const save = async () => {
      await s.tap("#save-settings-btn");
      await s.waitForTimeout(900);
      return seen();
    };
    ok(
      "the logo is marked as needed",
      (await s.locator("label[for=logo-image-input].is-required").count()) ===
        1,
    );
    ok(
      "Save without a logo: the reason can be seen",
      /Logo is required/.test(await save()) && !/OFF/.test(await seen()),
      await seen(),
    );
    await shot(s, "logo");
    await s.setInputFiles(
      "#logo-image-input",
      R + "assets/img/apple-touch-icon-180.png",
    );
    await settle(s);
    ok(
      "no way to deliver: the reason can be seen",
      /^Select at least one Delivery/.test(await save()),
      await seen(),
    );
    await s.tap("#delivery-pickpay-btn");
    ok(
      "no island: the reason can be seen",
      /^Island is required/.test(await save()),
      await seen(),
    );
    await s.selectOption("#settings-island", { label: "South Tarawa" });
    ok(
      "no village: the reason can be seen, one at a time",
      /^Village is required/.test(await save()) &&
        (await s.locator("#settings-field-error").count()) === 1,
      await seen(),
    );
    ok(
      "Settings shows the store type and who can change it",
      /Retailer\. Only Mwakete can change it/.test(
        await read(s, "#settings-store-type"),
      ),
    );
    await s.selectOption("#settings-village", { index: 2 });
    await s.tap("#save-settings-btn");
    await s.waitForURL("**/owner/dashboard.html");
    await s.waitForSelector("#dash-alerts li");

    // ---- 5. the dashboard says what next
    const todo = await read(s, "#dash-alerts");
    ok(
      "dashboard: add a product, seen without scrolling, and call within the days left",
      (await s.isVisible("#dash-start")) &&
        (await s.evaluate(() => document.querySelector("#dash-start a").getBoundingClientRect().bottom < innerHeight - 60)) &&
        /Call Mwakete within 2[01] days/.test(todo) &&
        !/Nothing needs/.test(todo),
      todo,
    );
    await shot(s, "dashboard");
    await s.tap("#dash-start a");
    await s.waitForURL("**/owner/products.html");
    await settle(s);

    // ---- first product; food is closed, with a way out
    await s.tap("#add-product-btn");
    await settle(s);
    ok(
      "food is closed to this retailer, and it says whom to ask",
      (await s.isVisible('#food-wholesale-hint a[href^="tel:"]')) &&
        !(await s.locator("#product-category option[value=food]").count()),
    );
    const go = async () => {
      await s
        .locator("button:visible", { hasText: /^Continue/ })
        .first()
        .tap();
      await s.waitForTimeout(250);
    };
    await s.fill("#product-name", "Fishing line 50m");
    await s
      .selectOption("#product-listing-type", "product")
      .catch(() => s.selectOption("#product-listing-type", { index: 1 }));
    await s.selectOption("#product-category", { label: "Fishing & Marine" });
    await go();
    await go();
    await s.fill("#single-price", "24.50");
    await s.fill("#single-stock", "12");
    await go();
    await go();
    await s.locator("button:visible", { hasText: "Save Product" }).last().tap();
    await s.waitForTimeout(1200);
    ok(
      "the first product is saved",
      rows("Products").some(
        (p) => p.Name === "Fishing line 50m" && p.Status === "active",
      ),
    );
    await s.goto(BASE + "/owner/dashboard.html");
    await s.waitForTimeout(1200);
    ok(
      'dashboard: "add a product" is gone',
      !(await s.isVisible("#dash-start")),
    );

    // ---- 6. the words on the till
    await s.goto(BASE + "/owner/integrations.html");
    await settle(s);
    await s.tap("#till-add");
    await settle(s);
    const how = await read(s, "#till-code-box");
    ok(
      "till code: the words that are on the till",
      /tap Setup/.test(how) &&
        /open Mwakete store/.test(how) &&
        !/Keep in step/.test(how),
      how,
    );

    // ---- 7. the order email
    const vid = rows("Variants")[0].VariantId;
    const buyer = post("customerPasswordLogin", {
      email: "known@example.com",
      password: "Marewen Bwai 40",
    });
    const o = post("createOrder", {
      customerSession: buyer.token,
      storeSlug: "nei-tere-shop",
      items: [{ variantId: vid, qty: 2 }],
      customerName: "Known",
      customerPhone: "73099999",
      island: "South Tarawa",
      village: "Bikenibeu",
      deliveryMethod: "pickPay",
    });
    const news = mailText(
      box.__mail.find((m) =>
        JSON.stringify(m).includes("New order " + o.orderId),
      ),
    );
    ok(
      "the order email leads to the orders",
      o.ok && news.includes(BASE + "/owner/orders.html"),
      news,
    );

    // ---- 4. only Mwakete changes the store type
    const a = await phone();
    await a.addInitScript(() => {
      localStorage.setItem("skiri_owner_token", "tok-admin");
      localStorage.setItem(
        "skiri_owner_profile",
        JSON.stringify({
          storeName: "ADMIN",
          storeSlug: "admin",
          isAdmin: true,
        }),
      );
    });
    await a.goto(BASE + "/owner/admin.html");
    await a.waitForSelector("#trust-list details");
    await a
      .locator("#trust-list details", { hasText: "Nei Tere Shop" })
      .locator("summary")
      .tap();
    const pick = a.locator("#trust-list [data-store-type]");
    ok(
      "admin: the store type stands with the store",
      (await pick.first().inputValue()) === "retailer",
    );
    await pick.first().selectOption("wholesaler");
    await a.waitForTimeout(900);
    ok(
      "the admin is asked first, then it is changed",
      /Make "Nei Tere Shop" a wholesaler store/.test(a.said.join()) &&
        rows("Owners").find((x) => x.StoreSlug === "nei-tere-shop")
          .StoreType === "wholesaler",
      a.said,
    );
    ok(
      "no sideways scroll",
      await a.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    ok(
      "the seller is told by email",
      /is now a wholesaler store[\s\S]*can list Food & Groceries/.test(
        mailText(mail()),
      ),
      mailText(mail()),
    );
    await s.goto(BASE + "/owner/products.html");
    await settle(s);
    await s.tap("#add-product-btn");
    await settle(s);
    ok(
      "and can list food now",
      (await s.locator("#product-category option[value=food]").count()) === 1 &&
        !(await s.isVisible("#food-wholesale-hint")),
    );
    ok("no page errors", !errors.length, errors);
  } catch (e) {
    ok(
      "the walk went to the end",
      false,
      e.message.split("\n").slice(0, 4).join(" | "),
    );
  }
  console.log(`\n${pass}/${pass + bad} passed`);
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
