/**
 * Where a notification may lead (cesnSafeLink_, Engagement.gs), run on the REAL
 * apps-script sources. A notification opens a Mwakete page and nothing else:
 * refused when a seller saves it, dropped when it is sent or shown. Price
 * alerts open the product, also the old ones that were saved as
 * product.html?id=... (plan: docs/FIREBASE-DYNAMIC-LINKS-MIGRATION-PLAN.md, D3).
 */
const { makeBox } = require("./lib/gas-harness.js");

let pass = 0,
  fail = 0;
const t = (n, c, e) => {
  if (c) {
    pass++;
    console.log("PASS  " + n);
  } else {
    fail++;
    console.log(
      "FAIL  " + n + (e !== undefined ? "  [" + JSON.stringify(e) + "]" : ""),
    );
  }
};

const OLD = new Date(Date.now() - 10 * 86400000).toISOString();
const own = { OwnerId: "own_s", StoreSlug: "bong", StoreName: "Bong Store" };
const GOOD = "product.html?store=bong&product=p1";

function build(seed) {
  seed = seed || {};
  const box = makeBox(
    {
      Owners: [
        ["OwnerId", "StoreSlug", "StoreName", "Status"],
        ["own_s", "bong", "Bong Store", "active"],
      ],
      Customers: [
        ["CustomerId", "Email", "Name"],
        ["cus_f", "f@example.com", "F"],
      ],
      Products: [
        ["ProductId", "OwnerId", "StoreSlug", "Name", "ImageUrl", "Status"],
        ["p1", "own_s", "bong", "Rice", "", "active"],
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
        ["v1", "p1", "own_s", "10kg", 20, "", 50, "active"],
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
      ].concat(seed.ProductWatch || []),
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
        ["f1", "cus_f", "bong", "active", "true", OLD, OLD],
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
      ].concat(seed.Notifications || []),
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
      ].concat(seed.EngagementCampaigns || []),
    },
    { guest: true },
  );
  box.__props.CESN_ENABLED = "true";
  box.__props.SITE_BASE_URL = "https://mwakete.com";
  return box;
}
const notes = (box) => box.__sheets.Notifications.objects();
const drafts = (box) => box.__sheets.EngagementCampaigns.objects();
const save = (box, link) =>
  box.actionCreateEngagementCampaign(own, {
    category: "store_announcement",
    title: "Hi",
    body: "Hello",
    deepLink: link,
  });

/* ---- the check itself ---- */
{
  const box = build();
  const keep = {
    "store.html?store=bong": "store.html?store=bong",
    [GOOD]: GOOD,
    "product.html?store=bong&product=p1#reviews":
      "product.html?store=bong&product=p1#reviews",
    "index.html": "index.html",
    "stores.html": "stores.html",
    "recent.html": "recent.html",
    "help.html#pay": "help.html#pay",
    "categories.html?type=food&q=rice%20bag":
      "categories.html?type=food&q=rice%20bag",
    "/store.html?store=bong": "store.html?store=bong",
    "https://mwakete.com/store.html?store=bong": "store.html?store=bong",
    "https://www.mwakete.com/store.html?store=bong": "store.html?store=bong",
    "HTTPS://Mwakete.com/store.html?store=bong": "store.html?store=bong",
    "https://mwakete.com/store?store=bong": "store.html?store=bong",
    "https://mwakete.com": "index.html",
    "https://mwakete.com/": "index.html",
    "https://mwakete.com/?ref=x": "index.html?ref=x",
    "product.html?id=p1": GOOD,
    "https://mwakete.com/product.html?id=p1": GOOD,
    "product.html?id=a%26b": "product.html?store=bong&product=a%26b",
    "": "",
    "   ": "",
  };
  Object.keys(keep).forEach((k) => {
    const r = box.cesnSafeLink_(k, "bong");
    t("kept: " + JSON.stringify(k), r === keep[k], r);
  });
  const bad = [
    "https://evil.test/login",
    "http://mwakete.com/store.html",
    "javascript:alert(1)",
    "java\nscript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,x",
    "//evil.test/store.html",
    "/\\evil.test/store.html",
    "\\\\evil.test",
    "///evil.test",
    "https://mwakete.com.evil.test/store.html",
    "https://mwakete.com@evil.test/store.html",
    "https://evil.test/mwakete.com/store.html",
    "https://shop.page.link/x",
    "https:evil.test",
    'store.html"onclick="x',
    "store.html?<script>",
    "store.html.evil.test",
    "store.html:80/x",
    "../owner/admin.html",
    "owner/admin.html",
    "customer-login.html?next=//evil.test",
    "https://mwakete.com//evil.test",
    "https://mwakete.com/%2F%2Fevil.test",
    "mailto:a@b.c",
    "tel:123",
    "free money",
    "product.html",
    "product.html?id=",
    "store.html?store=" + "x".repeat(600),
  ];
  bad.forEach((k) => {
    const r = box.cesnSafeLink_(k, "bong");
    t("refused: " + JSON.stringify(k).slice(0, 60), r === "", r);
  });
  t(
    "an old price alert without a store has no link",
    box.cesnSafeLink_("product.html?id=p1", "") === "",
  );
  // Whatever comes out stays on the site, both as a link on the account page and in a push message.
  const out = Object.keys(keep)
    .concat(bad)
    .map((k) => box.cesnSafeLink_(k, "bong"))
    .filter(Boolean);
  t(
    "every result stays on mwakete.com",
    out.every(
      (l) =>
        new URL(l, "https://mwakete.com/customer-dashboard.html").origin ===
        "https://mwakete.com",
    ),
  );
  t(
    "every push address stays on mwakete.com",
    out.every(
      (l) =>
        new URL(box.pushLink_({ deepLink: l })).origin ===
        "https://mwakete.com",
    ),
  );
}

/* ---- a seller saves ---- */
{
  const box = build();
  const r = save(box, "https://evil.test/login");
  t(
    "saving another website is refused in plain words",
    r.ok === false && /must open a page on Mwakete/.test(r.error),
    r,
  );
  t("and nothing is saved", drafts(box).length === 0);
  const g = save(box, "https://mwakete.com/store.html?store=bong");
  t(
    "a Mwakete page is saved, as the page",
    g.ok === true && drafts(box)[0].DeepLink === "store.html?store=bong",
    drafts(box),
  );
  t(
    "no link is fine",
    save(box, "").ok === true && save(box, undefined).ok === true,
  );
  const u = box.actionUpdateEngagementCampaign(own, {
    campaignId: g.campaignId,
    title: "New title",
    deepLink: "javascript:alert(1)",
  });
  t(
    "changing a draft to a bad link is refused",
    u.ok === false && /must open a page on Mwakete/.test(u.error),
    u,
  );
  t(
    "and the draft stays as it was",
    drafts(box)[0].DeepLink === "store.html?store=bong" &&
      drafts(box)[0].Title === "Hi",
    drafts(box)[0],
  );
  t(
    "the link can be taken out",
    box.actionUpdateEngagementCampaign(own, {
      campaignId: g.campaignId,
      deepLink: "",
    }).ok === true && drafts(box)[0].DeepLink === "",
  );
  t(
    "another field can change alone",
    box.actionUpdateEngagementCampaign(own, {
      campaignId: g.campaignId,
      title: "Two",
    }).ok === true && drafts(box)[0].Title === "Two",
  );
}

/* ---- drafts from before the check: sent now and scheduled ---- */
{
  const row = (id, status, at) => [
    id,
    "own_s",
    "bong",
    "store_announcement",
    "T " + id,
    "B",
    "https://evil.test/login",
    "",
    status,
    at,
    OLD,
    OLD,
    "own_s",
    "",
    "",
    "",
    "",
    "",
  ];
  const box = build({ EngagementCampaigns: [row("e1", "draft", "")] });
  const pushed = [];
  box.maybePushNotification_ = (cid, note) => pushed.push(note.deepLink);
  const r = box.actionSendEngagementCampaign(own, { campaignId: "e1" });
  t("an old draft is still sent", r.ok === true && notes(box).length === 1, r);
  t(
    "but without its link",
    notes(box)[0].DeepLink === "" && notes(box)[0].Title === "T e1",
    notes(box),
  );
  t(
    "and the push message has none either",
    pushed.length === 1 && pushed[0] === "",
    pushed,
  );
  const box2 = build({ EngagementCampaigns: [row("e2", "scheduled", OLD)] });
  const fn = Object.keys(box2).find((k) => /^process.*Campaign/i.test(k));
  t("the scheduled run was found", !!fn, fn);
  if (fn) box2[fn]();
  t(
    "a scheduled one is sent without its link",
    notes(box2).length === 1 && notes(box2)[0].DeepLink === "",
    notes(box2),
  );
}

/* ---- automatic alerts ---- */
{
  const w = (price, stock) => [
    ["w1", "p1", "v1", "bong", "retail", price, OLD, stock, "", OLD, OLD],
  ];
  [
    ["price_drop", w(25, 50)],
    ["back_in_stock", w(20, 0)],
    ["new_arrival", []],
  ].forEach(([cat, watch]) => {
    const box = build({ ProductWatch: watch });
    box.runEngagementSweep();
    const n = notes(box).filter((x) => x.Category === cat);
    t(
      cat + " leads to the product in its store",
      n.length === 1 && n[0].DeepLink === GOOD,
      n,
    );
  });
}

/* ---- the customer's list: notifications saved before the check ---- */
{
  const row = (id, link) => [
    id,
    "cus_f",
    "bong",
    "price_drop",
    "T",
    "B",
    "",
    link,
    "",
    id,
    "",
    OLD,
  ];
  const box = build({
    Notifications: [
      row("n1", "product.html?id=p1"),
      row("n2", "https://evil.test/login"),
      row("n3", "javascript:alert(1)"),
      row("n4", "store.html?store=bong"),
      row("n5", ""),
    ],
  });
  box.requireCustomerAuth = () => ({
    CustomerId: "cus_f",
    Email: "f@example.com",
  });
  const fn = Object.keys(box).find((k) =>
    /^action(List|Get).*Notifications$/.test(k),
  );
  const r = box[fn]({ token: "x" });
  const link = (id) => r.notifications.find((x) => x.id === id).deepLink;
  t(
    "an old price alert is corrected when shown",
    link("n1") === GOOD,
    link("n1"),
  );
  t(
    "an old link to another website is not shown",
    link("n2") === "" && link("n3") === "",
  );
  t(
    "a good one is unchanged, none stays none",
    link("n4") === "store.html?store=bong" && link("n5") === "",
  );
  t(
    "no notification disappears, and the sheet is not changed",
    r.notifications.length === 5 &&
      notes(box)[0].DeepLink === "product.html?id=p1",
  );
}

/* ---- the leftover test function is gone, the real sign-in is not ---- */
{
  const src = require("fs").readFileSync(
    require("path").join(__dirname, "../apps-script/Code.gs"),
    "utf8",
  );
  const box = build();
  t(
    "firebaseVerify is gone",
    !/firebaseVerify/.test(src) &&
      typeof box.actionFirebaseVerify === "undefined",
  );
  t(
    "firebaseSignIn is still there",
    /case 'firebaseSignIn'/.test(src) &&
      typeof box.actionFirebaseSignIn === "function",
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
