/**
 * The arrow beside the Messenger and chat buttons (fab-fold.js; owner, 1 Jan
 * 2027): > folds both away, < brings them back, remembered on the device, with
 * the unread number on the arrow. Store, product, cart and checkout, on phone,
 * tablet and computer, also when the chat button was moved by hand.
 */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
const R = [];
const ok = (n, c, e) =>
  R.push([
    c ? "PASS" : "FAIL",
    n,
    e === undefined ? "" : JSON.stringify(e).slice(0, 300),
  ]);
const store = {
  storeSlug: "bong",
  storeName: "Bong",
  storePhone: "73001111",
  storeMessenger: "https://m.me/bong",
  messenger: "https://m.me/bong",
  storeIsland: "South Tarawa",
  storeVillage: "Betio",
  storeOpen: true,
  isOpen: true,
  deliveryTruck: true,
  storeDeliveryTruck: true,
};
const products = [1, 2, 3, 4, 5, 6].map((i) => ({
  productId: "p" + i,
  name: "Rice " + i,
  description: "",
  category: "home",
  listingType: "product",
  productType: "single",
  imageUrl: "",
  images: [],
  details: [],
  storeSlug: "bong",
  storeName: "Bong",
  variants: [{ variantId: "v" + i, label: "Standard", price: 5, stockQty: 9 }],
}));
const PAGES = [
  "store.html?store=bong",
  "product.html?store=bong&product=p1",
  "cart.html?store=bong",
  "checkout.html",
];
const SCREENS = {
  phone: [360, 740, true],
  small: [320, 600, true],
  tablet: [820, 1180, true],
  computer: [1280, 800, false],
};

(async () => {
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
  });
  const errors = [];
  let unread = 0;
  const context = async (scr, extra) => {
    const [width, height, touch] = SCREENS[scr];
    const ctx = await browser.newContext(
      Object.assign(
        {
          viewport: { width, height },
          hasTouch: touch,
          isMobile: touch && width < 820,
          serviceWorkers: "block",
        },
        extra || {},
      ),
    );
    await ctx.addInitScript(() => {
// Opened before: on a phone the cart and checkout otherwise start folded
// (verify-shopper-faults.js looks at that).
if (localStorage.getItem("mwakete_fabs_folded") === null)
  localStorage.setItem("mwakete_fabs_folded", "0");
localStorage.setItem("skiri_cookie_consent", "true");
      localStorage.setItem("skiri_active_store", "bong");
      localStorage.setItem("skiri_customer_token", "t");
      localStorage.setItem(
        "skiri_cart_bong",
        JSON.stringify([
          {
            variantId: "v1",
            productId: "p1",
            qty: 1,
            name: "Rice 1",
            productName: "Rice 1",
            label: "Standard",
            price: 5,
            unitPrice: 5,
          },
        ]),
      );
      localStorage.setItem("skiri_chat_started_bong", "1");
      localStorage.setItem("skiri_chat_token_bong", "c");
    });
    await ctx.route(
      (u) => u.hostname !== "127.0.0.1",
      (r) => {
        if (!/macros\/s/.test(r.request().url())) return r.abort();
        const messages = Array.from({ length: unread }, (_, i) => ({
          messageId: "m" + i,
          sender: "vendor",
          body: "Hello",
          createdAt: new Date().toISOString(),
          readAt: "",
        }));
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(
            Object.assign(
              {
                ok: true,
                store,
                products,
                product: products[0],
                messages,
                unreadCount: unread,
                conversation: { conversationId: "c1" },
                customer: { name: "Tia" },
              },
              store,
            ),
          ),
        });
      },
    );
    return ctx;
  };
  const open = async (ctx, path) => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(path + " " + e));
    await p.goto(BASE + "/" + path, { waitUntil: "load" });
    await p.waitForSelector("#fab-fold", { state: "attached" });
    await p.waitForTimeout(500);
    return p;
  };
  const see = (p) =>
    p.evaluate(() => {
      const box = (id) => {
        const e = document.getElementById(id);
        if (
          !e ||
          e.hidden ||
          !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        )
          return null;
        const r = e.getBoundingClientRect();
        return {
          l: r.left,
          r: r.right,
          t: r.top,
          b: r.bottom,
          m: (r.top + r.bottom) / 2,
          c: (r.left + r.right) / 2,
        };
      };
      const a = document.getElementById("fab-fold"),
        m = new DOMMatrix(getComputedStyle(a.querySelector("svg")).transform);
      return {
        arrow: box("fab-fold"),
        chat: box("chat-fab"),
        msgr: box("store-messenger-fab"),
        points: m.a < 0 ? "<" : ">",
        expanded: a.getAttribute("aria-expanded"),
        label: a.getAttribute("aria-label"),
        count: a.querySelector(".fab-fold-count").hidden
          ? ""
          : a.querySelector(".fab-fold-count").textContent,
        w: innerWidth,
        h: innerHeight,
        side: document.documentElement.scrollWidth > innerWidth,
      };
    });
  const press = async (p) => {
    await p.click("#fab-fold");
    await p.waitForTimeout(350);
  };

  for (const scr of Object.keys(SCREENS)) {
    for (const path of PAGES) {
      const ctx = await context(scr),
        p = await open(ctx, path),
        n = scr + ", " + path.split(".")[0];
      const has = /store|product/.test(path.split(".")[0]);
      let s = await see(p);
      ok(
        n + ": open, > is left of the buttons, in the middle",
        s.arrow &&
          s.chat &&
          !!s.msgr === has &&
          s.points === ">" &&
          s.expanded === "true" &&
          s.arrow.r <= s.chat.l &&
          s.chat.l - s.arrow.r < 12 &&
          Math.abs(s.arrow.m - (has ? (s.msgr.t + s.chat.b) / 2 : s.chat.m)) <
            2,
        s,
      );
      await press(p);
      s = await see(p);
      ok(
        n + ": folded, both are gone and < is on the edge",
        s.arrow &&
          !s.chat &&
          !s.msgr &&
          s.points === "<" &&
          s.expanded === "false" &&
          s.label === "Show the chat buttons" &&
          Math.abs(s.arrow.r - s.w) < 1 &&
          s.arrow.t > 0 &&
          s.arrow.b < s.h &&
          !s.side,
        s,
      );
      await press(p);
      s = await see(p);
      ok(
        n + ": < brings them back",
        s.chat &&
          !!s.msgr === has &&
          s.points === ">" &&
          s.label === "Hide the chat buttons",
        s,
      );
      if (process.env.SHOTS && /store|cart/.test(path)) {
        await p.screenshot({
          path:
            process.env.SHOTS +
            "/fold-" +
            scr +
            "-" +
            path.split(".")[0] +
            "-open.png",
        });
        await press(p);
        await p.screenshot({
          path:
            process.env.SHOTS +
            "/fold-" +
            scr +
            "-" +
            path.split(".")[0] +
            "-folded.png",
        });
      }
      await ctx.close();
    }
  }

  /* ---- remembered, on every page, until opened again ---- */
  {
    const ctx = await context("phone");
    let p = await open(ctx, PAGES[0]);
    await press(p);
    await p.close();
    p = await open(ctx, PAGES[2]);
    let s = await see(p);
    ok(
      "folded on the store page: folded in the cart",
      !s.chat && s.points === "<",
      s,
    );
    ok(
      "so nothing covers the total or the checkout button",
      await p.evaluate(() => {
        const a = document.getElementById("fab-fold").getBoundingClientRect();
        return ["checkout-btn", "cart-total"].every((id) => {
          const e = document.getElementById(id);
          if (!e) return true;
          const r = e.getBoundingClientRect();
          return (
            r.right <= a.left ||
            r.left >= a.right ||
            r.bottom <= a.top ||
            r.top >= a.bottom
          );
        });
      }),
    );
    await press(p);
    await p.close();
    p = await open(ctx, PAGES[1]);
    s = await see(p);
    ok("opened again: open on the next page", !!s.chat && !!s.msgr, s);
    await ctx.close();
  }
  /* ---- an unread message while folded ---- */
  {
    const ctx = await context("phone"),
      p = await open(ctx, PAGES[0]);
    const set = (n) =>
      p.evaluate((x) => {
        const b = document.getElementById("chat-unread-badge");
        b.textContent = x;
        b.classList.toggle("hidden", x === "0");
      }, n);
    await set("3");
    await p.waitForTimeout(80);
    let s = await see(p);
    ok(
      "open: the number is on the chat button, not on the arrow",
      s.count === "",
      s,
    );
    await press(p);
    s = await see(p);
    ok(
      "folded: the arrow shows it, and says it",
      s.count === "3" && s.label === "Show the chat buttons, 3 new",
      s,
    );
    await set("0");
    await p.waitForTimeout(80);
    s = await see(p);
    ok(
      "read: the number goes",
      s.count === "" && s.label === "Show the chat buttons",
      s,
    );
    // Something else opens the chat (a new-message popup): closing it puts the focus where it can be seen.
    await p.evaluate(() => document.getElementById("chat-fab").click());
    await p.waitForTimeout(400);
    ok(
      "the chat can still be opened while folded",
      await p.evaluate(() =>
        document
          .getElementById("chat-window")
          .classList.contains("chat-window--open"),
      ),
    );
    await p.click("#chat-window-close");
    await p.waitForTimeout(300);
    ok(
      "and closing it goes to the arrow",
      (await p.evaluate(() => document.activeElement.id)) === "fab-fold",
    );
    await ctx.close();
  }
  /* ---- the chat button moved by hand ---- */
  {
    const ctx = await context("computer"),
      p = await open(ctx, PAGES[2]);
    let s = await see(p);
    await p.mouse.move(s.chat.c, s.chat.m);
    await p.mouse.down();
    await p.mouse.move(600, 400, { steps: 6 });
    ok("while it is moved the arrow makes way", !(await see(p)).arrow);
    await p.mouse.move(120, 320, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(300);
    s = await see(p);
    ok(
      "on the left side: < stands to the right of it",
      s.arrow &&
        s.chat.l < 40 &&
        s.arrow.l >= s.chat.r &&
        Math.abs(s.arrow.m - s.chat.m) < 2 &&
        s.points === "<",
      s,
    );
    await press(p);
    s = await see(p);
    ok(
      "folded to the left edge, > brings it back",
      !s.chat && s.arrow.l === 0 && s.points === ">",
      s,
    );
    await press(p);
    ok("back on the left", (await see(p)).chat.l < 40);
    await p.click("#chat-fab");
    await p.waitForTimeout(300);
    ok(
      "and a tap on it still opens the chat",
      await p.evaluate(() =>
        document
          .getElementById("chat-window")
          .classList.contains("chat-window--open"),
      ),
    );
    await ctx.close();
  }
  /* ---- keyboard, and movement switched off ---- */
  {
    const ctx = await context("computer", { reducedMotion: "reduce" }),
      p = await open(ctx, PAGES[0]);
    await p.focus("#fab-fold");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(60);
    let s = await see(p);
    ok(
      "works with the keyboard, at once when movement is off",
      !s.chat && s.points === "<",
      s,
    );
    await p.keyboard.press("Tab");
    ok(
      "the keyboard does not stop on a folded button",
      !/chat-fab|store-messenger-fab/.test(
        await p.evaluate(() => document.activeElement.id),
      ),
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(BASE + "/index.html");
    ok(
      "pages without a chat button have no arrow",
      (await p.locator("#fab-fold").count()) === 0,
    );
    await ctx.close();
  }

  ok("no page errors", errors.length === 0, errors);
  await browser.close();
  R.forEach((r) => console.log(r.join("  ")));
  const bad = R.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${R.length - bad}/${R.length} passed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  R.forEach((r) => console.log(r.join("  ")));
  console.error(e);
  process.exit(1);
});
