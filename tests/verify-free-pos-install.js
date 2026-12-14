// free-pos.html: the "Install the free Mwakete POS?" pop-up.
//
// Needs a static server on 127.0.0.1:8099 (python3 -m http.server 8099 --bind 127.0.0.1).
//
// The POS is a separate app at mwakete-pos.web.app, so Install must OPEN the POS
// (the browser's own install prompt can only be raised from there) - it must not
// try to raise an install prompt for this site, which would install the marketplace.
const { assertCacheBump } = require("./lib/cache-bump.js");
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const BASE = "http://127.0.0.1:8099";
const REPO = "/home/user/simple-kiri-shop/";
const R = [];
const ok = (n, c, e) => R.push([c ? "PASS" : "FAIL", n, e || ""]);

(async () => {
  const browser = await chromium.launch();

  async function visit(width) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    await ctx.route("**/script.google.com/**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, products: [], stores: [] }),
      }),
    );
    const page = await ctx.newPage();
    await page.goto(BASE + "/free-pos.html", { waitUntil: "load" });
    return { ctx, page };
  }

  for (const w of [390, 1280]) {
    const { ctx, page } = await visit(w);
    await page
      .waitForSelector("#pos-install-pop:not([hidden])", { timeout: 4000 })
      .catch(() => {});
    const shown = await page.isVisible("#pos-install-pop");
    ok(`${w}px: the pop-up appears on the POS page`, shown);
    const title = await page.textContent("#pos-install-title").catch(() => "");
    ok(
      `${w}px: it asks whether to install`,
      /Install the free Mwakete POS\?/.test(title),
      title,
    );

    // Mid-screen: the card is centred horizontally and sits in the middle band vertically.
    const box = await page.$eval(".pos-install-card", (el) => {
      const r = el.getBoundingClientRect();
      return {
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        vw: innerWidth,
        vh: innerHeight,
      };
    });
    ok(
      `${w}px: the card is in the middle of the screen`,
      Math.abs(box.cx - box.vw / 2) < 2 &&
        Math.abs(box.cy - box.vh / 2) < box.vh * 0.2,
      JSON.stringify(box),
    );

    // Install opens the POS app (new tab), and closes the pop-up.
    const href = await page.getAttribute("#pos-install-go", "href");
    const rel = await page.getAttribute("#pos-install-go", "rel");
    const tgt = await page.getAttribute("#pos-install-go", "target");
    ok(
      `${w}px: Install goes to the POS app, not an install of this site`,
      href === "https://mwakete-pos.web.app" &&
        tgt === "_blank" &&
        /noopener/.test(rel),
      href + " " + tgt + " " + rel,
    );
    const popupPromise = ctx
      .waitForEvent("page", { timeout: 3000 })
      .catch(() => null);
    await ctx.route("https://mwakete-pos.web.app/**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<title>pos</title>",
      }),
    );
    await page.click("#pos-install-go");
    const opened = await popupPromise;
    ok(`${w}px: Install opens the POS in a new tab`, !!opened);
    ok(
      `${w}px: Install closes the pop-up`,
      await page.isHidden("#pos-install-pop"),
    );
    await ctx.close();
  }

  // Not now closes it - for this visit only: a fresh visit shows it again.
  {
    const { ctx, page } = await visit(390);
    await page.waitForSelector("#pos-install-pop:not([hidden])", {
      timeout: 4000,
    });
    await page.click("#pos-install-later");
    ok("Not now closes the pop-up", await page.isHidden("#pos-install-pop"));
    await page.reload({ waitUntil: "load" });
    await page
      .waitForSelector("#pos-install-pop:not([hidden])", { timeout: 4000 })
      .catch(() => {});
    ok(
      "the next visit shows it again",
      await page.isVisible("#pos-install-pop"),
    );
    await page.keyboard.press("Escape");
    ok("Escape closes it", await page.isHidden("#pos-install-pop"));
    await ctx.close();
  }

  // Only the POS page has it.
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 800 },
    });
    const page = await ctx.newPage();
    await page.goto(BASE + "/index.html", { waitUntil: "load" });
    await page.waitForTimeout(1500);
    ok(
      "the home page has no install pop-up",
      (await page.$("#pos-install-pop")) === null,
    );
    await ctx.close();
  }

  await browser.close();
  assertCacheBump(REPO, ok, "free-pos install");

  let f = 0;
  console.log("\n--- Free POS install pop-up ---");
  for (const [st, n, e] of R) {
    if (st === "FAIL") f++;
    console.log(`${st}  ${n}${e ? "  [" + e + "]" : ""}`);
  }
  console.log(`\n${R.length - f}/${R.length} passed`);
  process.exit(f ? 1 : 0);
})();
