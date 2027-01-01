/**
 * Looks at the LIVE site, backend and POS, as a visitor. Read-only: it opens
 * pages and asks the public questions a visitor's browser asks. It signs in
 * nowhere, orders nothing and writes nothing. Runs on GitHub
 * (.github/workflows/live-check.yml), because the development sandbox cannot
 * reach mwakete.com.
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const SITE = "https://mwakete.com";
const POS = "https://mwakete-pos.web.app";
const ROOT = path.resolve(__dirname, "../..");
const API = fs
  .readFileSync(path.join(ROOT, "assets/js/config.js"), "utf8")
  .match(/APPS_SCRIPT_URL: '([^']+)'/)[1];
const WANT = fs
  .readFileSync(path.join(ROOT, "apps-script/Code.gs"), "utf8")
  .match(/^var APP_VERSION = '([^']+)'/m)[1];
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
          (typeof e === "string" ? e : JSON.stringify(e)).slice(0, 600) +
          "]"),
  );
};
const note = (s) => console.log("NOTE  " + s);

async function api(params, post) {
  const t = Date.now();
  const r = await fetch(
    API + (post ? "" : "?" + new URLSearchParams(params)),
    post
      ? {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(params),
        }
      : {},
  );
  const text = await r.text();
  let j;
  try {
    j = JSON.parse(text);
  } catch (e) {
    j = { ok: false, error: "not JSON: " + text.slice(0, 120) };
  }
  return Object.assign(j, { __ms: Date.now() - t, __bytes: text.length });
}

(async () => {
  console.log("== Backend");
  const v = await api({ action: "getVersion" });
  ok("runs the version in the repo", v.version === WANT, {
    live: v.version,
    repo: WANT,
  });
  const setup = await api({ action: "checkSetup" });
  ok(
    "its own set-up check is clean",
    setup.ok && !(setup.problems || []).length,
    setup.problems || setup,
  );
  const stores = await api({ action: "listStores" });
  ok("answers the store list", stores.ok, stores);
  note("stores now: " + (stores.stores || []).length);
  for (const [n, q] of [
    ["home page", { action: "getHomePageData" }],
    ["search", { action: "searchProducts", q: "rice" }],
    ["categories", { action: "listCategories" }],
    ["counts", { action: "siteStats" }],
    ["tips", { action: "getTips" }],
    ["header ads", { action: "getHeaderAds" }],
  ]) {
    const r = await api(q);
    ok("answers: " + n, r.ok, r);
    note(n + ": " + r.__ms + " ms, " + Math.round(r.__bytes / 1024) + " KB");
  }
  for (const a of [
    "listOwnerOrders",
    "getOwnerProfile",
    "listCustomerOrders",
  ]) {
    const r = await api({ action: a }, true);
    ok(
      "refuses " + a + " without a sign-in",
      r.ok === false && !r.orders && !r.owner,
      r,
    );
  }

  console.log("\n== Files and headers");
  for (const f of [
    
    "/manifest.json",
    "/sw.js",
    "/assets/css/styles.min.css",
    "/assets/data/marketplace-categories.json",
  ]) {
    const r = await fetch(SITE + f);
    ok("serves " + f, r.ok, r.status);
    // The tills (mwakete-pos.web.app) read the category list from there.
    if (f.endsWith("categories.json"))
      ok(
        "the till may read the category list",
        r.headers.get("access-control-allow-origin") === "*",
        r.headers.get("access-control-allow-origin"),
      );
  }
  const live = (await (await fetch(SITE + "/sw.js")).text()).match(
    /CACHE\s*=\s*'([^']+)'/,
  );
  const repo = fs
    .readFileSync(path.join(ROOT, "sw.js"), "utf8")
    .match(/CACHE\s*=\s*'([^']+)'/);
  ok("the live site is the one in the repo", !!live && live[1] === repo[1], [
    live && live[1],
    repo[1],
  ]);
  const plain = await fetch("http://mwakete.com/", { redirect: "manual" });
  ok(
    "http goes to https",
    [301, 302, 307, 308].includes(plain.status) &&
      /^https:/.test(plain.headers.get("location") || ""),
    [plain.status, plain.headers.get("location")],
  );
  ok(
    "a wrong address gives a 404",
    (await fetch(SITE + "/no-such-page-xyz")).status === 404,
  );

  console.log("\n== Pages");
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
  const PAGES = [
    "/",
    "/stores.html",
    "/categories.html",
    "/categories.html?q=rice",
    "/cart.html",
    "/my-carts.html",
    "/recent.html",
    "/customer-tips.html",
    "/customer-login.html",
    "/customer-dashboard.html",
    "/help.html",
    "/free-pos.html",
    "/terms.html",
    "/privacy.html",
    "/data-deletion.html",
    "/driver.html",
    "/owner/login.html",
    "/owner/dashboard.html",
    "/owner/admin.html",
  ];
  for (const [who, opt] of [
    ["phone", devices["Pixel 7"]],
    ["computer", { viewport: { width: 1366, height: 768 } }],
  ]) {
    const ctx = await browser.newContext(opt);
    for (const p of PAGES) {
      const page = await ctx.newPage();
      const errs = [],
        bad = [];
      page.on("pageerror", (e) => errs.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error" && /Content Security Policy/i.test(m.text()))
          errs.push(m.text().slice(0, 200));
      });
      page.on("response", (r) => {
        if (r.status() >= 400 && r.url().startsWith(SITE))
          bad.push(r.status() + " " + r.url());
      });
      const t = Date.now();
      let status = 0;
      try {
        status = (
          await page.goto(SITE + p, { waitUntil: "load", timeout: 45000 })
        ).status();
      } catch (e) {
        errs.push(e.message.slice(0, 160));
      }
      const ms = Date.now() - t;
      await page.waitForTimeout(3500);
      const look = await page
        .evaluate(() => ({
          wide:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
          text: (document.querySelector("main") || document.body).innerText
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 160),
          broken: [...document.images]
            .filter(
              (i) => i.complete && i.src && !i.naturalWidth && i.offsetParent,
            )
            .map((i) => i.src)
            .slice(0, 3),
        }))
        .catch((e) => ({ wide: 0, text: "", broken: [], gone: e.message }));
      ok(
        who + " " + p,
        status === 200 &&
          !errs.length &&
          !bad.length &&
          look.wide <= 1 &&
          !look.broken.length &&
          look.text.length > 10,
        { status, errs, bad, look },
      );
      if (ms > 4000) note(who + " " + p + " took " + ms + " ms to load");
      if (["/", "/stores.html"].includes(p))
        note(who + " " + p + " says: " + look.text);
      if (p === "/customer-login.html") {
        // Google draws its own button, invisible, over ours. Tapping it must open Google's window; nobody signs in.
        const said = [];
        page.on('response', (r) => { if (/accounts\.google\.com/.test(r.url())) said.push(r.status() + ' ' + r.url().split('?')[0]); });
        page.on('console', (m) => { if (/GSI|origin|google/i.test(m.text())) said.push(m.type() + ': ' + m.text().slice(0, 220)); });
        await page.reload({ waitUntil: 'load' });
        await page.waitForTimeout(9000);
        const g = await page.evaluate(() => {
          const h = document.getElementById('google-signin-btn');
          const b = document.querySelector('#google-signin-wrap .auth-provider-btn').getBoundingClientRect();
          const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          return { frames: [...h.querySelectorAll('iframe')].map((f) => f.offsetWidth + 'x' + f.offsetHeight), children: h.children.length, over: top && (top.id || top.className || top.tagName), x: b.x + b.width / 2, y: b.y + b.height / 2 };
        });
        ok(who + ': Google draws its sign-in button', g.children > 0, { g, said });
        const popup = page.waitForEvent('popup', { timeout: 12000 }).catch(() => null);
        await page.mouse.click(g.x, g.y);
        const w = await popup;
        let text = '';
        if (w) { await w.waitForTimeout(5000); text = (await w.evaluate(() => document.body.innerText).catch((e) => e.message)).replace(/\s+/g, ' ').slice(0, 260); }
        ok(who + ': tapping it opens Google\'s sign-in window, without an error', !!w && /accounts\.google\.com/.test(w.url()) && !/Error 4\d\d|origin_mismatch|invalid_client|blocked/i.test(text), { opened: !!w && w.url().split('?')[0], text, g, said });
        note(who + ' Google window says: ' + text);
        if (w) await w.close();
      }
      await page.close();
    }
    if (who === "phone") {
      const page = await ctx.newPage();
      await page.goto(SITE + "/", { waitUntil: "load" });
      const ready = await page.evaluate(() =>
        Promise.race([
          navigator.serviceWorker.ready.then(() => true),
          new Promise((r) => setTimeout(() => r(false), 20000)),
        ]),
      );
      ok("the site installs for offline use", ready);
      await page.waitForTimeout(3000);
      await ctx.setOffline(true);
      const r = await page
        .goto(SITE + "/stores.html", { waitUntil: "load" })
        .then(
          (x) => x.status(),
          (e) => e.message,
        );
      ok("and opens the stores page without internet", r === 200, r);
      await ctx.setOffline(false);
      await page.close();
    }
    await ctx.close();
  }

  console.log("\n== POS");
  const ctx = await browser.newContext(devices["Pixel 7"]);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(POS + "/", { waitUntil: "load" });
  await page.waitForTimeout(5000);
  ok(
    "the till opens without errors",
    !errs.length && (await page.locator("#checkout").count()) === 1,
    errs,
  );
  ok(
    "it can reach Google's sign-in code",
    await page.evaluate(() =>
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js").then(
        () => true,
        () => false,
      ),
    ),
  );
  note(
    "POS version: " +
      ((await (await fetch(POS + "/service-worker.js")).text()).match(
        /shell-v\d+/,
      ) || [""])[0],
  );
  const h = (await fetch(POS + "/")).headers;
  ok(
    "it sends its security headers",
    !!h.get("content-security-policy") && !!h.get("x-content-type-options"),
    [...h.keys()].join(),
  );
  await browser.close();
  console.log(`\n${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.log("STOPPED " + e.stack);
  process.exit(1);
});
