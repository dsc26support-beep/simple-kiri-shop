/**
 * The twelve faults found on the seller pages (owner, 1 January 2027), in the
 * browser on the REAL backend. First of all the one true stock count: a form
 * holds a copy of it, so what it sends is a change, never the old number.
 */
const { makeBox } = require("./lib/gas-harness.js");
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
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
        : "  [" +
          (typeof e === "string" ? e : JSON.stringify(e)).slice(0, 400) +
          "]"),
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
      "Alpha Long Store Name",
      "a@x.test",
      "73000001",
      "active",
      "retailer",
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
      "Socks",
      "Warm socks",
      "fashion",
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
    [
      "p2",
      "own_a",
      "alpha",
      "Sunday shoes",
      "Shoes",
      "fashion",
      "",
      "product",
      "",
      "",
      "",
      "",
      "active",
      "",
      0,
      "",
      "",
      "",
      NOW,
      NOW,
    ],
    [
      "p3",
      "own_a",
      "alpha",
      "Car hire",
      "Small car",
      "hire",
      "",
      "rental",
      "",
      "",
      "",
      "",
      "active",
      "",
      0,
      "",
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
    ["v1", "p1", "own_a", "Standard", 5, "", 198, 0, "active"],
    ["v2", "p2", "own_a", "Size 42", 60, "SH42", 9, 0, "active"],
    ["v2b", "p2", "own_a", "Size 43", 60, "", "", 0, "active"],
    ["v3", "p3", "own_a", "Per day", 80, "", 1, 0, "active"],
  ],
  Orders: [
    [
      "OrderId",
      "OwnerId",
      "StoreSlug",
      "CustomerName",
      "CustomerPhone",
      "ItemsJson",
      "ItemsSummary",
      "Subtotal",
      "Total",
      "Status",
      "DeliveryMethod",
      "DeliveryCost",
      "PaymentMethod",
      "PaymentReference",
      "Notes",
      "CreatedAt",
    ],
    [
      "SKS-alpha-long-store-name-20270101-1111",
      "own_a",
      "alpha",
      "Tia Tekaai",
      "73000002",
      "[]",
      "1× Socks",
      5,
      5,
      "Paid",
      "truck",
      0,
      "",
      "",
      "",
      NOW,
    ],
    [
      "SKS-alpha-long-store-name-20270101-2222",
      "own_a",
      "alpha",
      "Tia Tekaai",
      "73000002",
      "[]",
      "1× Socks",
      5,
      5,
      "Pending Payment",
      "truck",
      0,
      "",
      "",
      "",
      new Date(Date.now() - 86400000).toISOString(),
    ],
  ],
  Conversations: [["ConversationId", "StoreSlug", "OwnerId", "CustomerId", "CustomerName", "Status", "LastMessageAt"]],
  Messages: [["MessageId", "ConversationId", "SenderType", "Body", "CreatedAt"]],
  Bookings: [
    [
      "BookingId",
      "OwnerId",
      "StoreSlug",
      "ProductId",
      "ProductName",
      "VariantId",
      "RateLabel",
      "RatePrice",
      "StartDate",
      "EndDate",
      "CustomerName",
      "CustomerPhone",
      "CustomerEmail",
      "Status",
      "CreatedAt",
    ],
    [
      "bkg_0123456789abcdef",
      "own_a",
      "alpha",
      "p3",
      "Car hire",
      "v3",
      "Per day",
      80,
      "2027-03-04",
      "2027-03-06",
      "Tia",
      "73000002",
      "",
      "Pending",
      NOW,
    ],
  ],
});
box.Logger = { log() {} };
box.__props.TX_ROOMS = "on";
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
// A product with options, made by the backend itself.
const sizes = [{ id: 'o_size', name: 'Size', type: 'size', values: [{ id: 'v_small1', label: 'Small', name: 'Small', value: 'Small' }, { id: 'v_large1', label: 'Large', name: 'Large', value: 'Large' }] }];
const made = JSON.parse(box.doPost({ postData: { contents: JSON.stringify({ action: 'createProduct', token: 'tok', name: 'Lavalava', description: 'Cotton', category: 'fashion', listingType: 'product', productType: 'options', acknowledgeWarnings: true,
  options: sizes, variants: box.generateOptionCombinations(sizes).map((values, i) => ({ values, active: true, price: 15, stockQty: 6 + i })) }) } }).s);
const rows = (n) => (box.__sheets[n] ? box.__sheets[n].objects() : []);
const post = (action, body) =>
  JSON.parse(
    box.doPost({
      postData: {
        contents: JSON.stringify(Object.assign({ action, token: "tok" }, body)),
      },
    }).s,
  );
const stock = (id) => rows("Variants").find((v) => v.VariantId === id).StockQty;
const setStock = (id, n) => {
  const sh = box.__sheets.Variants,
    h = sh.grid[0];
  sh.grid.find((r) => r[h.indexOf("VariantId")] === id)[h.indexOf("StockQty")] =
    n;
};
box.appendTxRecord("SKS-alpha-long-store-name-20270101-1111", {
  type: "payment_verification",
  actorType: "seller",
  actorId: "own_a",
  result: "verified",
  data: { method: "teremo", methodLabel: "Teremo" },
});

/* ---- the backend alone ---- */
const save = (was, qty, id) =>
  post("updateProduct", {
    productId: "p1",
    name: "Socks",
    description: "Warm socks",
    category: "fashion",
    listingType: "product",
    status: "active",
    productType: "single",
    acknowledgeWarnings: true,
    requestId: id || "r" + Math.random(),
    variants: [
      Object.assign(
        { variantId: "v1", price: 5, stockQty: qty, sku: "" },
        was === undefined ? {} : { stockWas: was },
      ),
    ],
  });
setStock("v1", 197);
let r = save(198, 198);
ok(
  "1. the stock was not touched in the form: a sale made meanwhile stays (197, not 198)",
  r.ok && stock("v1") === 197 && !r.stockNotes,
  [r, stock("v1")],
);
r = save(198, 208, "save-request-0001");
ok(
  "1. ten added in the form: ten more than the stock of this moment, and it says so",
  r.ok &&
    stock("v1") === 207 &&
    /went from 198 to 197 .*now 207/.test((r.stockNotes || [])[0]),
  [r, stock("v1")],
);
r = save(198, 208, "save-request-0001");
ok("1. the same save sent twice counts once", r.ok && stock("v1") === 207, [
  r,
  stock("v1"),
]);
r = save(198, 207, 'save-request-0002');
ok('1. sent again much later, after its answer was lost: counts once', r.ok && stock('v1') === 207, [r, stock('v1')]);
r = save(207, "", undefined);
ok('1. "unlimited" stays possible', r.ok && stock("v1") === "", stock("v1"));
r = save("", 50);
ok("1. and a first count", r.ok && stock("v1") === 50, stock("v1"));
r = save(undefined, 48);
ok(
  "1. a page that does not say what it showed works as before",
  r.ok && stock("v1") === 48,
  stock("v1"),
);
r = save(60, 2);
ok("1. never below zero", r.ok && stock("v1") === 0, stock("v1"));
setStock("v1", 198);
r = post("adjustStock", {
  variantId: "v1",
  reason: "count",
  newCount: "150",
  countWas: 199,
});
ok(
  "1. counted on the Stock page while something was sold: refused, with the stock of now",
  !r.ok &&
    r.stockMoved &&
    r.now === 198 &&
    /from 199 to 198/.test(r.error) &&
    stock("v1") === 198,
  r,
);
r = post("adjustStock", {
  variantId: "v1",
  reason: "count",
  newCount: "150",
  countWas: 198,
});
ok("1. nothing sold: saved", r.ok && stock("v1") === 150, r);
setStock("v1", 198);

const addNotes = (n) => {
  for (let i = 0; i < n; i++)
    box.appendNotification_("c1", {
      storeSlug: "alpha",
      category: "price_drop",
      title: "t",
      body: "b",
      sourceKey: "k" + Math.random(),
    });
};
box.appendRowFromObject(box.getSheet("StoreFollows"), {
  CustomerId: "c1",
  StoreSlug: "alpha",
  Status: "active",
});
box.appendRowFromObject(box.getSheet("StoreFollows"), {
  CustomerId: "c2",
  StoreSlug: "alpha",
  Status: "active",
});
const cat = post("listEngagementCampaigns", {})
  .manualCategories.map((c) => c.key)
  .find(
    (k) =>
      post("previewEngagementCampaign", { category: k }).eligibleAudience === 2,
  );
addNotes(1);
r = post("previewEngagementCampaign", { category: cat });
ok(
  "7. the preview counts who can get it now, and who is at the limit",
  r.eligibleAudience === 2 && r.reachableNow === 1,
  [cat, r],
);
ok(
  "7. and that is what a send does",
  box.emitEngagementEvent({
    storeSlug: "alpha",
    category: cat,
    title: "x",
    body: "y",
    sourceKey: "z1",
  }).queued === 1,
);

(async () => {
  const browser = await chromium.launch();
  const open = async (page, w, before) => {
    const ctx = await browser.newContext({
      viewport: { width: w || 390, height: 844 },
      serviceWorkers: "block",
    });
    await ctx.addInitScript(() => {
      if (!sessionStorage.in) {
        sessionStorage.in = 1;
        localStorage.setItem("skiri_owner_token", "tok");
        localStorage.setItem("skiri_cookie_consent", "true");
        localStorage.setItem(
          "skiri_owner_profile",
          JSON.stringify({
            ownerId: "own_a",
            storeName: "Alpha Long Store Name",
            storeSlug: "alpha",
            storeType: "retailer",
          }),
        );
      }
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.said = [];
    p.errs = [];
    p.off = null;
    p.on("dialog", (d) => {
      p.said.push(d.message());
      (p.no ? d.dismiss() : d.accept()).catch(() => {});
    });
    p.on("pageerror", (e) => { if (!/sandboxed/.test(e.message)) p.errs.push(e.message); } /* the preview frame under Playwright */);
    await ctx.route("**/macros/s/**", (route) => {
      const b = route.request().postData(),
        a = b && JSON.parse(b).action;
      if (p.off && p.off(a)) return route.abort("failed");
      Object.keys(box.__cache).forEach((k) => {
        if (/ratelimit|rl:/i.test(k)) delete box.__cache[k];
      });
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: b ? box.doPost({ postData: { contents: b } }).s : '{"ok":true}',
      });
    });
    if (before) before(p);
    await p.goto(BASE + "/owner/" + page + ".html", { waitUntil: "load" });
    await p.waitForTimeout(700);
    return p;
  };
  const words = (p, s) => p.innerText(s);
  const shot = async (p, n) => {
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/sf-" + n + ".png" });
  };

  /* 1 and 9: the product form */
  let p = await open("products");
  const edit = (n) =>
    p
      .locator("#product-list [data-action=edit], .owner-product-list button")
      .filter({ hasText: /^Edit$/ })
      .nth(n)
      .click();
  await edit(0);
  await p.waitForTimeout(500);
  setStock("v1", 197);
  await p.fill("#product-description", "Only the text changed");
  await p.click("#save-product-btn");
  await p.waitForTimeout(1500);
  ok(
    "1. page: saving only a text keeps the sale made meanwhile",
    stock("v1") === 197 &&
      rows("Products")[0].Description === "Only the text changed",
    [stock("v1"), await words(p, "main")],
  );
  await edit(1);
  await p.waitForTimeout(500);
  setStock("v2", 7);
  await p.fill("#product-description", "Good shoes");
  await p.click("#save-product-btn");
  await p.waitForTimeout(1500);
  ok(
    "1. page: an older list of varieties too, with its code",
    stock("v2") === 7 &&
      stock("v2b") === "" &&
      rows("Variants")[1].SKU === "SH42",
    rows("Variants"),
  );
  await edit(0);
  await p.waitForTimeout(500);
  p.no = true;
  p.said.length = 0;
  await p.fill("#product-description", "Typed and not saved");
  await p.click("#cancel-product-btn");
  await p.waitForTimeout(300);
  ok(
    '9. "Back to products" asks when something was typed; No stays',
    /without saving/.test(p.said[0] || "") &&
      (await p.isVisible("#product-form-section")),
    p.said,
  );
  p.no = false;
  await p.click("#cancel-product-btn");
  await p.waitForTimeout(300);
  setStock("v1", 190);
  await edit(0);
  await p.waitForTimeout(500);
  ok(
    "9. Yes goes back, and the text is offered again",
    await p.isVisible("#pf-draft-restore"),
  );
  await p.click("#pf-draft-restore");
  await p.waitForTimeout(300);
  await p.click("#save-product-btn");
  await p.waitForTimeout(1500);
  ok(
    "1. a draft from before a sale does not bring the old stock back",
    rows("Products")[0].Description === "Typed and not saved" &&
      stock("v1") === 190,
    [stock("v1"), rows("Products")[0].Description],
  );
  await edit(0);
  await p.waitForTimeout(400);
  p.said.length = 0;
  await p.click("#cancel-product-btn");
  await p.waitForTimeout(200);
  ok(
    "9. nothing typed: no question",
    p.said.length === 0 && !(await p.isVisible("#product-form-section")),
    p.said,
  );
  ok(
    '12. "4 products", no "(s)"',
    /4 of 4 products shown/.test(await words(p, "#products-status")),
    await words(p, "#products-status"),
  );
  {
    const ids = made.variants.map((v) => v.variantId);
    await p.locator('.owner-product-row[data-product-id="' + made.productId + '"] [data-action="edit"]').click(); await p.waitForTimeout(600);
    setStock(ids[1], 5);
    await p.fill('#product-description', 'Soft cotton'); await p.locator('.vg-stock').first().fill('10');
    await p.click('#save-product-btn'); await p.waitForTimeout(1500);
    ok('1. a product with options: the changed one is changed, the one sold meanwhile keeps its sale', stock(ids[0]) === 10 && stock(ids[1]) === 5
      && rows('Products').find((x) => x.ProductId === made.productId).Description === 'Soft cotton', [made, stock(ids[0]), stock(ids[1]), p.said]);
  }
  ok("no script errors on Products", !p.errs.length, p.errs);

  p = await open("inventory");
  await p.fill("#inv-search", "Socks");
  await p.waitForTimeout(200);
  await p.locator("[data-act=adjust]").first().click();
  setStock("v1", 189);
  await p.fill("#inv-count", "180");
  await p.fill("#inv-notes", "Shelf and box");
  await p.click("#inv-submit");
  await p.waitForTimeout(700);
  ok(
    "1. Stock page: says that it changed, keeps what was typed",
    stock("v1") === 189 &&
      /from 190 to 189/.test(await words(p, "#inv-panel-error")) &&
      (await p.inputValue("#inv-count")) === "180" &&
      (await p.inputValue("#inv-notes")) === "Shelf and box" &&
      /Now: 189/.test(await words(p, "#inv-panel-sub")),
    await words(p, "#inv-panel"),
  );
  await p.click("#inv-submit");
  await p.waitForTimeout(900);
  ok(
    "1. Stock page: saving again works",
    stock("v1") === 180 &&
      /180 in stock/.test(await words(p, "#inv-panel-saved")),
    stock("v1"),
  );

  /* 2 and 11: no internet */
  p = await open("orders", 390, (x) => {
    x.off = () => true;
  });
  ok(
    "2. no internet while a page opens: still logged in, and told so",
    /orders\.html/.test(p.url()) &&
      /No connection to Mwakete/.test(await words(p, "main")) &&
      /still logged in/.test(await words(p, "main")) &&
      (await p.evaluate(() => localStorage.getItem("skiri_owner_token"))) ===
        "tok" &&
      !(await p.locator("main .loading-dots").first().isVisible()),
    await words(p, "main"),
  );
  await shot(p, "offline");
  p.off = null;
  await p.click(".owner-cannot-open button");
  await p.waitForTimeout(1200);
  ok(
    "2. Try again opens the page",
    /2 of 2 orders shown/.test(await words(p, "main")),
    await words(p, "main"),
  );
  ok(
    "5. a paid order says how it was paid, an unpaid one that it is not",
    /Payment\s+Teremo/.test(await words(p, "#order-list")) &&
      /Payment\s+Not paid yet/.test(await words(p, "#order-list")),
    await words(p, "#order-list"),
  );
  ok(
    "12. a date that is the same everywhere",
    /Placed\s+\d{1,2} [A-Z][a-z]{2,3} 20\d\d, \d{1,2}:\d\d [ap]m/.test(await words(p, "#order-list")),
    await words(p, "#order-list"),
  );
  await p.evaluate(() => localStorage.setItem("skiri_owner_token", "old"));
  await p.reload();
  await p.waitForTimeout(900);
  ok(
    "2. a refused sign-in still goes to Log In",
    /login\.html\?expired=1/.test(p.url()),
    p.url(),
  );
  for (const page of [
    "dashboard",
    "products",
    "settings",
    "contacts",
    "campaigns",
  ]) {
    const q = await open(page, 390, (x) => {
      x.off = () => true;
    });
    ok(
      "2. " + page + ": the same",
      new RegExp(page).test(q.url()) &&
        /Try again/.test(await words(q, "main")) &&
        !q.errs.length,
      [q.url(), q.errs],
    );
  }
  p = await open("orders", 390, (x) => {
    x.off = (a) => a === "listOwnerOrders";
  });
  ok(
    "11. the list did not come: why, and a button",
    /could not be loaded. Check your internet connection/.test(
      await words(p, "#orders-status"),
    ) && (await p.isVisible("#orders-status button")),
    await words(p, "#orders-status"),
  );

  /* 3, 4, 12: the dashboard */
  for (const w of [320, 390, 768, 1024, 1180, 1280, 1600]) {
    p = await open("dashboard", w);
    const g = await p.evaluate(() => {
      const t = document.querySelector("#recent-orders .dash-table"),
        panel = t.closest(".dash-panel").getBoundingClientRect();
      // A word is cut when a line break stands inside it: a range over each word has one line.
      const cut = [];
      const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode())
        for (const m of n.textContent.matchAll(/[A-Za-z]+/g)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          if (
            new Set(
              [...r.getClientRects()]
                .filter((x) => x.width > 1)
                .map((x) => Math.round(x.top)),
            ).size > 1
          )
            cut.push(m[0]);
        }
      const td = t.querySelector("td[data-label=Status]"),
        label = getComputedStyle(td, "::before");
      return {
        wide: document.documentElement.scrollWidth - innerWidth,
        over: Math.round(t.getBoundingClientRect().right - panel.right),
        cut,
        label: label.content === "none" || label.float === "left",
      };
    });
    ok(
      "3. " + w + " wide: the orders table fits and no word is cut",
      g.wide <= 0 && g.over <= 0 && !g.cut.length && g.label,
      g,
    );
    if (w === 390 || w === 1280) {
      await p.locator("#recent-orders").scrollIntoViewIfNeeded();
      await shot(p, "dash-" + w);
    }
    if (w === 390 || w === 1280) {
      const c = await p.evaluate(() => {
        const s = document.querySelector("#sales-chart svg");
        if (!s) return null;
        const b = s.getBoundingClientRect();
        const t = [...s.querySelectorAll("text")].map((x) =>
          x.getBoundingClientRect(),
        );
        return {
          inside: t.every(
            (r) => r.left >= b.left - 1 && r.right <= b.right + 1,
          ),
          apart: t.slice(3).every((r, i, a) => !i || r.left >= a[i - 1].right),
          n: t.length,
        };
      });
      ok(
        "12. " + w + ": every word of the chart is whole and on its own",
        c && c.inside && c.apart && c.n > 4,
        c,
      );
    }
  }
  p = await open("dashboard");
  const knob = () =>
    p.evaluate(() => {
      const s = document
          .getElementById("store-status-toggle")
          .getBoundingClientRect(),
        k = document
          .querySelector(".store-status-toggle-knob")
          .getBoundingClientRect();
      return k.left + k.width / 2 < s.left + s.width / 2 ? "OPEN" : "CLOSED";
    });
  const openKnob = await knob();
  await p.click("#store-status-toggle");
  await p.waitForTimeout(900);
  const shutKnob = await knob(),
    shut = await words(p, "#store-status-toggle-hint");
  ok(
    "4. the knob stands at the word that is true",
    openKnob === "OPEN" && shutKnob === "CLOSED" && /CLOSED/.test(shut),
    [openKnob, shutKnob, shut],
  );
  await p.click("#store-status-toggle");
  await p.waitForTimeout(900);
  ok(
    "4. and back",
    (await knob()) === "OPEN" && rows("Owners")[0].Status === "active",
  );
  ok(
    "12. the sales line: money first, then the orders that came in",
    /AUD 5\.00 confirmed in the last 7 days\. 2 orders came in\./.test(
      await words(p, "#sales-total"),
    ) && !/\(s\)/.test(await words(p, "main")),
    await words(p, "main"),
  );
  ok("no script errors on the dashboard", !p.errs.length, p.errs);

  /* 6 */
  p = await open("campaigns");
  await p
    .locator("button:visible,a:visible")
    .filter({ hasText: /^(New campaign|Create your first campaign)$/ })
    .first()
    .click();
  await p.waitForTimeout(600);
  await p
    .locator("label:visible")
    .filter({ hasText: "Promote selected products" })
    .first()
    .click();
  await p.click("#cs-next-btn");
  await p.waitForTimeout(900);
  await p.click("#cs-next-btn");
  await p.waitForTimeout(500);
  const e6 = await p.evaluate(() => {
    const r = document.getElementById("cs-step-error").getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      text: document.getElementById("cs-step-error").textContent,
    };
  });
  ok(
    "6. My Campaigns: the message of Continue is in sight",
    /at least one product/.test(e6.text) && e6.top > 60 && e6.bottom < 780,
    e6,
  );

  /* 7, 10 */
  p = await open("engagement");
  await p.selectOption("#ec-category", cat);
  await p.fill("#ec-title", "New");
  await p.fill("#ec-body", "Come");
  await p.click("#ec-preview");
  await p.waitForTimeout(500);
  ok(
    "7. page: how many now, and why not all",
    /reach 0 of 2 shoppers now\. The others already got/.test(
      await words(p, "#ec-audience-hint"),
    ),
    await words(p, "#ec-audience-hint"),
  );
  ok(
    "10. the page has the shop name and Log Out like the others",
    /Alpha/.test(await words(p, "#store-name-label")) &&
      (await p.isVisible("#logout-link")),
  );
  p = await open("engagement", 1280);
  ok(
    "10. and stands in the menu, marked",
    await p.evaluate(() => {
      const a = document.querySelector(
        '.seller-sidebar a[href="engagement.html"]',
      );
      return (
        !!a &&
        a.classList.contains("is-active") &&
        a.textContent.trim() === 'Notifications' &&
        a.scrollWidth <= a.clientWidth + 1
      );
    }),
  );
  await shot(p, "menu");

  /* 8, 12 */
  p = await open("bookings");
  p.off = (a) => a === "updateBookingStatus";
  await p.locator(".booking-status-select").selectOption("Confirmed");
  await p.waitForTimeout(700);
  ok(
    "8. not saved: the list does not say Confirmed, and the page says what to do",
    (await p.locator(".booking-status-select").inputValue()) === "Pending" &&
      /cannot tell whether/.test(await words(p, "#bookings-status")),
    await words(p, "main"),
  );
  p.off = null;
  await p.locator(".booking-status-select").selectOption("Confirmed");
  await p.waitForTimeout(900);
  ok(
    "8. saved: it does",
    rows("Bookings")[0].Status === "Confirmed" &&
      /Confirmed/.test(await words(p, "#booking-list")),
  );
  ok(
    "12. a booking has the name of the listing, not its long code",
    /^Car hire/.test((await words(p, "#booking-list")).trim()) &&
      !/bkg_/.test(await words(p, "#booking-list")),
    await words(p, "#booking-list"),
  );
  await shot(p, "booking");

  await browser.close();
  console.log("\n" + pass + "/" + (pass + fail) + " passed");
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.log("FAIL  stopped: " + e.stack.split("\n").slice(0, 4).join(" | "));
  process.exit(1);
});
