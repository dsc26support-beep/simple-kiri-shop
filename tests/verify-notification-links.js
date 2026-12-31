/**
 * Price alerts and sellers' notifications in a real browser at phone size,
 * against the REAL apps-script backend (gas-harness): the alert opens the
 * right product, an old alert is corrected, a link to another website is
 * neither saved nor shown.
 */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const { makeBox, TEST_SHOPPER_TOKEN } = require("./lib/gas-harness.js");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
const R = [];
const ok = (n, c, e) =>
  R.push([
    c ? "PASS" : "FAIL",
    n,
    e === undefined ? "" : JSON.stringify(e).slice(0, 300),
  ]);
const FUT = new Date(Date.now() + 30 * 86400000).toISOString();
const OLD = new Date(Date.now() - 10 * 86400000).toISOString();

function build() {
  const p = (id, name) => [
    id,
    "own_s",
    "bong",
    name,
    "",
    "home",
    "product",
    "",
    "active",
    0,
    OLD,
    OLD,
  ];
  const v = (id, pid, price) => [id, pid, "own_s", "", price, "", 50, "active"];
  const w = (id, pid, vid, price, stock) => [
    id,
    pid,
    vid,
    "bong",
    "retail",
    price,
    OLD,
    stock,
    "",
    OLD,
    OLD,
  ];
  const box = makeBox(
    {
      Owners: [
        [
          "OwnerId",
          "StoreSlug",
          "StoreName",
          "Email",
          "Phone",
          "Status",
          "Island",
          "Village",
          "StoreType",
        ],
        [
          "own_s",
          "bong",
          "Bong Store",
          "s@x.test",
          "73001111",
          "active",
          "South Tarawa",
          "Bairiki",
          "retailer",
        ],
      ],
      Sessions: [
        ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
        ["tok-s", "own_s", "", FUT],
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
          "Status",
          "SortOrder",
          "CreatedAt",
          "UpdatedAt",
        ],
        p("p1", "Rice bag"),
        p("p2", "Fishing line"),
        p("p3", "Solar lamp"),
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
        v("v1", "p1", 20),
        v("v2", "p2", 9),
        v("v3", "p3", 30),
      ],
      Orders: [
        ["OrderId", "OwnerId", "StoreSlug", "ItemsJson", "Status", "CreatedAt"],
      ],
      Conversations: [
        ["ConversationId", "OwnerId", "CustomerId", "Status", "UpdatedAt"],
      ],
      Messages: [
        [
          "MessageId",
          "ConversationId",
          "Sender",
          "Body",
          "ReadAt",
          "CreatedAt",
        ],
      ],
      StoreFollows: [
        [
          "FollowId",
          "CustomerId",
          "StoreSlug",
          "Status",
          "NotifyOn",
          "CreatedAt",
          "UpdatedAt",
        ],
        ["f1", "cus_harness", "bong", "active", "true", OLD, OLD],
      ],
      StoreLikes: [
        [
          "LikeId",
          "CustomerId",
          "StoreSlug",
          "Status",
          "NotifyOn",
          "CreatedAt",
          "UpdatedAt",
        ],
      ],
      StoreMarketingConsents: [
        [
          "ConsentId",
          "CustomerId",
          "StoreSlug",
          "Status",
          "OptInAt",
          "WithdrawnAt",
          "CreatedAt",
          "UpdatedAt",
        ],
      ],
      Notifications: [
        [
          "NotificationId",
          "CustomerId",
          "StoreSlug",
          "Category",
          "Title",
          "Body",
          "ImageUrl",
          "DeepLink",
          "CampaignId",
          "SourceKey",
          "ReadAt",
          "CreatedAt",
        ],
        [
          "n_old",
          "cus_harness",
          "bong",
          "price_drop",
          "Old alert",
          "B",
          "",
          "product.html?id=p1",
          "",
          "a",
          "",
          OLD,
        ],
        [
          "n_evil",
          "cus_harness",
          "bong",
          "store_announcement",
          "Evil note",
          "B",
          "",
          "https://evil.test/login",
          "",
          "b",
          "",
          OLD,
        ],
      ],
      PushSubscriptions: [
        [
          "SubId",
          "CustomerId",
          "FcmToken",
          "UserAgent",
          "Platform",
          "Status",
          "LastSeenAt",
          "CreatedAt",
        ],
      ],
      ProductWatch: [
        [
          "WatchId",
          "ProductId",
          "VariantId",
          "StoreSlug",
          "PriceType",
          "LastPrice",
          "PriceSince",
          "LastStock",
          "LastNotifiedPrice",
          "FirstSeenAt",
          "UpdatedAt",
        ],
        w("w1", "p1", "v1", 25, 50),
        w("w2", "p2", "v2", 9, 0),
      ],
      CesnAudit: [
        [
          "EventId",
          "StoreSlug",
          "Category",
          "SourceKey",
          "Audience",
          "Queued",
          "SkippedFreq",
          "SkippedDup",
          "CreatedAt",
        ],
      ],
      Bookings: [['Id', 'CustomerId']],
    MarketingPreferences: [['CustomerId', 'Email', 'PromotionalEmailOptIn', 'FrequencyLimit', 'LastPromotionalEmailAt', 'UpdatedAt', 'OptInAt', 'UnsubscribeToken']],
    EngagementCampaigns: [
        [
          "CampaignId",
          "OwnerId",
          "StoreSlug",
          "Category",
          "Title",
          "Body",
          "DeepLink",
          "ImageUrl",
          "Status",
          "ScheduleAt",
          "CreatedAt",
          "UpdatedAt",
          "CreatedBy",
          "Audience",
          "Queued",
          "SkippedFreq",
          "SkippedDup",
          "SentAt",
        ],
      ],
    },
    {},
  );
  Object.assign(box.__props, {
    CESN_ENABLED: "true",
    CESN_MIN_INTERVAL_MIN: "0",
    CESN_MAX_PER_DAY: "20",
    CESN_MAX_PER_WEEK: "50",
    SITE_BASE_URL: "https://mwakete.com",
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
  return box;
}
const clearCache = (box) =>
  Object.keys(box.__cache || {}).forEach((k) => delete box.__cache[k]);
const answer = (box, req) => {
  clearCache(box);
  const b = req.postData();
  if (b) return box.doPost({ postData: { contents: b } }).s;
  const p = {};
  new URL(req.url()).searchParams.forEach((x, k) => {
    p[k] = x;
  });
  return box.doGet({ parameter: p }).s;
};

(async () => {
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
  });
  const box = build();
  const errors = [];
  box.runEngagementSweep();
  const context = async (owner) => {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 780 },
      serviceWorkers: "block",
    });
    await ctx.addInitScript(
      (o) => {
        localStorage.setItem("skiri_cookie_consent", "true");
        if (o.owner) {
          localStorage.setItem("skiri_owner_token", "tok-s");
          localStorage.setItem(
            "skiri_owner_profile",
            JSON.stringify({
              ownerId: "own_s",
              storeName: "Bong Store",
              storeSlug: "bong",
            }),
          );
        } else localStorage.setItem("skiri_customer_token", o.token);
      },
      { owner, token: TEST_SHOPPER_TOKEN },
    );
    await ctx.route(
      (u) => u.hostname !== "127.0.0.1",
      (route) =>
        /\/macros\/s\//.test(route.request().url())
          ? route.fulfill({
              status: 200,
              contentType: "application/json",
              body: answer(box, route.request()),
            })
          : route.abort(),
    );
    return ctx;
  };

  const ctx = await context(false);
  for (const [title, name] of [
    ["20% off at Bong Store", "Rice bag"],
    ["Back in stock at Bong Store", "Fishing line"],
    ["New at Bong Store", "Solar lamp"],
    ["Old alert", "Rice bag"],
  ]) {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(BASE + "/customer-dashboard.html", { waitUntil: "load" });
    const a = p.locator("#notif-list a.notif-link", { hasText: title });
    await a
      .first()
      .waitFor({ state: "attached", timeout: 8000 })
      .catch(() => {});
    const n = await a.count();
    if (n) {
      await a.first().evaluate((el) => el.click());
      await p.waitForURL(/product\.html/, { timeout: 8000 }).catch(() => {});
      await p
        .waitForFunction(
          (x) => document.querySelector("main").innerText.includes(x),
          name,
          { timeout: 8000 },
        )
        .catch(() => {});
    }
    const text = (await p.innerText("main")).replace(/\s+/g, " ");
    ok(
      '"' + title + '" opens ' + name,
      n === 1 &&
        /product\.html\?store=bong&product=p/.test(p.url()) &&
        text.includes(name) &&
        !/Product not found/.test(text),
      { n, url: p.url(), text: text.slice(0, 90) },
    );
    await p.close();
  }
  {
    const p = await ctx.newPage();
    await p.goto(BASE + "/customer-dashboard.html", { waitUntil: "load" });
    await p
      .locator("#notif-list .notif-item", { hasText: "Evil note" })
      .waitFor({ state: "attached", timeout: 8000 })
      .catch(() => {});
    const r = await p.evaluate(() => ({
      shown: [...document.querySelectorAll("#notif-list .notif-item")].some(
        (x) => x.textContent.includes("Evil note"),
      ),
      out: [...document.querySelectorAll("#notif-list a")].filter(
        (x) => x.origin !== location.origin,
      ).length,
    }));
    ok(
      "an old note with a bad link is shown without the link",
      r.shown && r.out === 0,
      r,
    );
  }
  await ctx.close();

  const sctx = await context(true);
  const s = await sctx.newPage();
  s.on("pageerror", (e) => errors.push(String(e)));
  s.on("dialog", (d) => d.accept());
  await s.goto(BASE + "/owner/engagement.html", { waitUntil: "load" });
  await s.waitForTimeout(800);
  const fill = (link) =>
    s.evaluate((l) => {
      document.getElementById("ec-title").value = "Hello";
      document.getElementById("ec-body").value = "News";
      document.getElementById("ec-link").value = l;
    }, link);
  const saves = async (link) => {
    await fill(link);
    const id = await s.evaluate(() => saveDraft());
    return { id, text: await s.innerText("main") };
  };
  const bad = await saves("https://evil.test/login");
  ok(
    "the seller is told that the link must open a Mwakete page",
    bad.id === "" &&
      /The link must open a page on Mwakete, for example store\.html\?store=bong\./.test(
        bad.text,
      ),
    bad.text.slice(0, 200),
  );
  const good = await saves("https://mwakete.com/store.html?store=bong");
  ok(
    "a Mwakete address is saved",
    !!good.id &&
      box.__sheets.EngagementCampaigns.objects().slice(-1)[0].DeepLink ===
        "store.html?store=bong",
  );
  ok("no page errors", errors.length === 0, errors);
  await browser.close();
  R.forEach((r) => console.log(r.join("  ")));
  const bads = R.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${R.length - bads}/${R.length} passed`);
  process.exit(bads ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
