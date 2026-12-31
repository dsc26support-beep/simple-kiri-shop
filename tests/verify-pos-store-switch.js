/**
 * The switch for one store IN THE BROWSER, on the REAL Apps Script sources: the admin page (owner/admin.html) switches a
 * store off with a reason and on again; the seller's page (owner/integrations.html) says so, without the reason.
 * Needs a static server at TX_BASE (default http://127.0.0.1:8099). Screenshots go to SHOT_DIR if set.
 */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const { makeBox } = require("./lib/gas-harness.js");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
const SHOT = process.env.SHOT_DIR || "";
let pass = 0,
  fail = 0;
const ok = (n, c, e) => {
  if (c) pass++;
  else fail++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      n +
      (c || e === undefined ? "" : "  [" + e + "]"),
  );
};
const FUT = new Date(Date.now() + 9e8).toISOString();
const box = makeBox({
  Owners: [
    [
      "OwnerId",
      "StoreSlug",
      "StoreName",
      "Email",
      "Phone",
      "Status",
      "Island",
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
      "",
    ],
    [
      "own_n",
      "nei",
      "Nei Store",
      "n@x.test",
      "73001112",
      "active",
      "South Tarawa",
      "",
    ],
    [
      "own_m",
      "mwa",
      "Mwakete",
      "admin@x.test",
      "73001113",
      "active",
      "South Tarawa",
      "",
    ],
  ],
  /* tabs that other parts of these pages ask for */
  Orders: [['OrderId', 'OwnerId', 'Status', 'CreatedAt', 'Total']], Products: [['ProductId', 'OwnerId', 'Name', 'Status']], Variants: [['VariantId', 'ProductId', 'OwnerId', 'StockQty', 'Status']],
  Featured: [['FeaturedId', 'ProductId']], Campaigns: [['CampaignId']], TxState: [['OrderId']],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-s", "own_s", "", FUT],
    ["tok-m", "own_m", "", FUT],
  ],
});
box.__props.POS_HUB = "on";
box.__props.ADMIN_EMAILS = "admin@x.test";
box.ContentService = {
  createTextOutput: (s) => ({
    s,
    setMimeType() {
      return this;
    },
  }),
  MimeType: { JSON: "json" },
};
let old = false; // a backend from before the switch
const backend = (b) => {
  if (old && /adminListPosStores/.test(b))
    return JSON.stringify({
      ok: false,
      error: "Unknown action: adminListPosStores",
    });
  Object.keys(box.__cache)
    .filter((k) => k.indexOf("ratelimit") === 0)
    .forEach((k) => delete box.__cache[k]);
  try {
    return box.doPost({ postData: { contents: b } }).s;
  } catch (e) {
    return JSON.stringify({ ok: false, error: String(e.message || e) });
  }
};
const post = (b) => JSON.parse(backend(JSON.stringify(b)));
const row = (id) => box.__sheets.Owners.objects().find((o) => o.OwnerId === id);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (token, profile, url) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    await ctx.addInitScript(
      (s) => {
        Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v));
        localStorage.setItem("skiri_cookie_consent", "accepted");
      },
      {
        skiri_owner_token: token,
        skiri_owner_profile: JSON.stringify(profile),
      },
    );
    await ctx.route("**/macros/s/**", (route) => {
      const b = route.request().postData();
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: b ? backend(b) : '{"ok":true}',
      });
    });
    const p = await ctx.newPage();
    p.asked = [];
    p.on("pageerror", (e) => errors.push(url + ": " + e));
    p.on("dialog", (d) => {
      p.asked.push(d.message());
      d.accept();
    });
    await p.goto(BASE + "/" + url, { waitUntil: "load" });
    return p;
  };
  const admin = () =>
    open(
      "tok-m",
      { storeName: "Mwakete", storeSlug: "mwa", isAdmin: true, posHub: true },
      "owner/admin.html",
    );
  const seller = () =>
    open(
      "tok-s",
      { storeName: "Bong Store", storeSlug: "bong", posHub: true },
      "owner/integrations.html",
    );
  const status = (p, re) =>
    p
      .waitForFunction(
        (s) =>
          new RegExp(s).test(document.getElementById("ps-status").textContent),
        re,
        { timeout: 10000 },
      )
      .then(
        () => true,
        () => false,
      );
  const noScroll = (p) =>
    p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
  const shot = async (p, sel, name) => {
    if (SHOT) await p.locator(sel).screenshot({ path: `${SHOT}/${name}.png` });
  };

  old = true;
  let p = await admin();
  ok(
    "before the backend update the admin page says so",
    await status(p, "update|not available"),
  );
  old = false;

  p = await admin();
  ok(
    "no store has a till yet: it says so",
    await status(p, "No store has linked a till yet"),
  );
  post({
    action: "pairPosTill",
    name: "Front",
    code: post({ action: "createPosTillCode", token: "tok-s" }).code,
  });
  p = await admin();
  await status(p, "Switched on for every store");
  const item = (id) => p.locator(`#ps-list [data-id="${id}"]`);
  ok(
    "a store with a till is shown, others only when searched",
    (await item("own_s").count()) === 1 &&
      (await item("own_n").count()) === 0 &&
      /1 till/.test(await item("own_s").textContent()),
  );
  await p.fill("#ps-search", "nei");
  ok(
    "search finds a store without a till",
    (await item("own_n").count()) === 1 && (await item("own_s").count()) === 0,
  );
  await p.fill("#ps-search", "");

  await item("own_s").getByRole("button").click();
  ok(
    "no reason: asked for one, nothing changed",
    /short reason/.test(
      await item("own_s").locator(".form-error").textContent(),
    ) &&
      !row("own_s").PosSwitch &&
      p.asked.length === 0,
  );
  await item("own_s").locator(".ps-reason").fill("Counts are <i>wrong</i>");
  await item("own_s").getByRole("button").click();
  ok(
    "switched off",
    (await status(p, "1 store is switched off")) &&
      row("own_s").PosSwitch === "off",
  );
  ok(
    "the admin was asked first, by name",
    p.asked.length === 1 &&
      /Bong Store/.test(p.asked[0]) &&
      /stays open/.test(p.asked[0]),
  );
  ok(
    "it shows Off and the reason as plain text",
    /Off/.test(await item("own_s").textContent()) &&
      /Counts are/.test(await item("own_s").textContent()) &&
      (await item("own_s").locator("i").count()) === 0,
  );
  ok("no sideways scroll on a phone", await noScroll(p));
  await shot(p, "#pos-stores", "admin-off");

  const s = await seller();
  await s
    .waitForSelector("#hub-store-off:not(.hidden)", { timeout: 10000 })
    .catch(() => {});
  ok(
    "the seller reads that Mwakete switched it off, and whom to ask",
    (await s.isVisible("#hub-store-off")) &&
      (await s.isVisible('#hub-store-off a[href^="mailto:"]')),
  );
  ok(
    'not the text for "not introduced yet", and no till settings',
    !(await s.isVisible("#hub-off")) && !(await s.isVisible("#hub-main")),
  );
  ok(
    "the reason is not on the seller's page",
    !/Counts are/.test(await s.content()),
  );
  ok("no sideways scroll for the seller", await noScroll(s));
  await shot(s, "#hub-store-off", "seller-off");

  await item("own_s").getByRole("button").click();
  ok(
    "switched on again",
    (await status(p, "Switched on for every store")) && !row("own_s").PosSwitch,
  );
  const s2 = await seller();
  await s2
    .waitForSelector("#hub-main:not(.hidden)", { timeout: 10000 })
    .catch(() => {});
  ok(
    "the seller has the page back, with the same till",
    (await s2.isVisible("#hub-main")) &&
      !(await s2.isVisible("#hub-store-off")) &&
      /Front/.test(await s2.textContent("#till-list")),
  );
  ok("no page errors", !errors.length, errors.join(" | "));

  console.log(`\n${pass}/${pass + fail} passed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("FAILED: " + e.message);
  process.exit(1);
});
