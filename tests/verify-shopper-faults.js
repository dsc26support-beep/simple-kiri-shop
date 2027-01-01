/**
 * The repairs of the shopper pages (owner, 1 Jan 2027: "fix all 13, starting
 * with the checkout"), each as a shopper meets it. The label of an order photo
 * (fault 5) is in test-tx-rooms.js and verify-tx-room.js.
 */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const fs = require("fs");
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
        : "  [" + JSON.stringify(e).slice(0, 300) + "]"),
  );
};

const store = (slug) => ({
  storeSlug: slug,
  storeName: slug.toUpperCase(),
  storePhone: "73001111",
  phone: "73001111",
  island: "South Tarawa",
  village: "Betio",
  storeIsland: "South Tarawa",
  storeVillage: "Betio",
  storeOpen: true,
  isOpen: true,
  deliveryTruck: true,
  deliveryTruckCost: 0,
  storeDeliveryTruck: true,
  storeDeliveryTruckCost: 0,
  paymentOptions: [],
});
const prod = (slug, id, category) =>
  Object.assign(
    {
      productId: id,
      name: "Thing " + id,
      description: "",
      category,
      listingType: "product",
      productType: "single",
      imageUrl: "",
      images: [],
      details: [],
      variants: [
        {
          variantId: "v" + id,
          label: "Standard",
          price: 5,
          stockQty: 9,
          images: [],
        },
      ],
    },
    store(slug),
  );
const goods = {
  aaa: [prod("aaa", "a1", "fashion"), prod("aaa", "a2", "fashion")],
  bbb: [prod("bbb", "b1", "fishing")],
};
const answer = (action, q) => {
  const s = q.storeSlug;
  if (
    /^(listProducts|getProduct|getStorePublicInfo)$/.test(action) &&
    !goods[s]
  )
    return { ok: false, error: "Store not found" };
  if (action === "listProducts")
    return Object.assign({ ok: true, products: goods[s] }, store(s));
  if (action === "getProduct")
    return Object.assign(
      {
        ok: true,
        products: goods[s].filter((p) => p.productId === q.productId),
      },
      store(s),
    );
  if (action === "getStorePublicInfo") return { ok: true, store: store(s) };
  if (action === "listTopProducts")
    return { ok: true, products: goods.aaa.concat(goods.bbb) };
  if (action === "searchProducts")
    return {
      ok: true,
      products: goods.aaa
        .concat(goods.bbb)
        .filter((p) => !q.category || p.category === q.category),
    };
  if (action === "getTips") return { ok: true, products: [] };
  return { ok: true };
};
const line = (slug, id) => ({
  productId: id,
  variantId: "v" + id,
  label: "Thing " + id,
  price: 5,
  qty: 1,
});

(async () => {
  const browser = await chromium.launch();
  const open = async (width, seed) => {
    const ctx = await browser.newContext({
      viewport: { width, height: 844 },
      serviceWorkers: "block",
    });
    await ctx.route("https://script.google.com/**", (route) => {
      const u = new URL(route.request().url());
      let q = Object.fromEntries(u.searchParams);
      if (route.request().method() === "POST") {
        try {
          q = JSON.parse(route.request().postData());
        } catch (e) {
          /* not JSON */
        }
      }
      if (q.action === "getStorePublicInfo" && q.storeSlug === "down")
        return route.abort();
      if (q.action === "listProducts" && q.storeSlug === "down")
        return route.abort();
      return route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(answer(q.action, q)),
      });
    });
    await ctx.route(/accounts\.google|facebook|cloudinary|gstatic/, (r) =>
      r.abort(),
    );
    const first = await ctx.newPage();
    await first.goto(BASE + "/offline.html");
    await first.evaluate(
      (s) =>
        Object.entries(s).forEach(([k, v]) =>
          localStorage.setItem(
            k,
            typeof v === "string" ? v : JSON.stringify(v),
          ),
        ),
      seed || {},
    );
    await first.close();
    return ctx;
  };
  const go = async (ctx, url) => {
    const p = await ctx.newPage();
    await p.goto(BASE + "/" + url);
    await p.waitForTimeout(900);
    return p;
  };
  const keys = fs
    .readFileSync(__dirname + "/../assets/js/cart.js", "utf8")
    .match(/['`](skiri_cart[a-z_]*)/);
  const cartKey = (slug) => keys[1] + slug;
  const carts = {
    [cartKey("aaa")]: [line("aaa", "a1")],
    [cartKey("bbb")]: [line("bbb", "b1")],
  };
  const session = {
    skiri_customer_token: "tok",
    skiri_customer: { name: "Tia", email: "t@x.test" },
  };

  /* 1: two stores in two tabs */
  let c = await open(390, Object.assign({}, carts, session));
  const a = await go(c, "cart.html?store=aaa");
  await go(c, "store.html?store=bbb");
  ok(
    "1: the other tab is now the remembered store",
    (await a.evaluate(() => localStorage.getItem("skiri_active_store"))) ===
      "bbb",
  );
  await a.click("#checkout-btn");
  await a.waitForTimeout(1200);
  ok(
    "1: the checkout stays with the cart it came from",
    /checkout\.html\?store=aaa$/.test(a.url()),
    a.url(),
  );
  const review = await a.textContent("#order-review");
  ok(
    "1: and shows that cart's goods",
    /Thing a1/.test(review) && !/Thing b1/.test(review),
    review,
  );
  ok(
    "1: Back goes to the same cart",
    (await a.getAttribute("#back-to-cart-link", "href")) ===
      "cart.html?store=aaa" &&
      (await a.getAttribute("#sp-back", "href")) === "cart.html?store=aaa",
  );
  ok(
    "6: the checkout no longer says to call about payment",
    !/call them to arrange/.test(await a.textContent("main")) &&
      /Your order page shows how to pay/.test(await a.textContent("main")),
  );
  c = await open(390, carts);
  const g = await go(c, "cart.html?store=aaa");
  await go(c, "store.html?store=bbb");
  ok(
    '13: one item, not "1 item(s)"',
    (await g.textContent("#cart-live")) === "1 item in your cart.",
    await g.textContent("#cart-live"),
  );
  ok(
    "8: on a phone the cart starts with the chat buttons folded",
    await g.evaluate(() => document.body.classList.contains("fabs-folded")),
  );
  const clear = await g.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return [
      r("#fab-fold").left,
      r("#cart-total").right,
      r("#checkout-btn").right,
    ];
  });
  ok(
    "8: and the small arrow covers neither the total nor the button",
    clear[0] >= clear[1] && clear[0] >= clear[2],
    clear,
  );
  await g.click("#fab-fold");
  await g.reload();
  await g.waitForTimeout(700);
  ok(
    "8: opened by the shopper: stays open",
    !(await g.evaluate(() => document.body.classList.contains("fabs-folded"))),
  );
  await g.click('#checkout-btn');
  await g.waitForURL(/customer-login/, { timeout: 8000 }).catch(() => {});
  ok(
    "1: a guest comes back to this checkout after signing in",
    decodeURIComponent(g.url()).includes("next=checkout.html?store=aaa"),
    g.url(),
  );

  /* 2 */
  c = await open(1280);
  let p = await go(c, "categories.html");
  ok(
    "2: Categories opens where the products are, not on an empty one",
    /Fashion/.test(await p.textContent("#category-pane-heading")) &&
      (await p.$$("#category-list > *")).length === 2,
    await p.textContent("#category-pane-heading"),
  );

  /* 3 */
  for (const w of [390, 1280]) {
    c = await open(w);
    p = await go(c, "store.html?store=nosuch");
    ok(
      `3: ${w}: an unknown store says so, with a way on`,
      /Store not found/.test(await p.textContent("#products-status")) &&
        !!(await p.$('#products-status a[href="stores.html"]')),
    );
    ok(
      `3: ${w}: nothing to search, follow or write to, and no "Loading"`,
      await p.evaluate(
        () =>
          !["#chat-fab", ".sp-actions", ".search-box"].some((s) => {
            const e = document.querySelector(s);
            return e && e.checkVisibility();
          }) &&
          !/Loading/.test(
            document.querySelector("#store-name-tagline").textContent,
          ),
      ),
    );
    ok(
      `3: ${w}: and it is not remembered`,
      (await p.evaluate(() => localStorage.getItem("skiri_active_store"))) ===
        null,
    );
  }
  p = await go(c, "product.html?store=nosuch&product=x");
  ok(
    "3: a product of an unknown store",
    /Store not found/.test(await p.textContent("main")),
  );
  p = await go(c, "product.html?store=aaa&product=x");
  ok(
    "3: an unknown product leads to its store",
    /Product not found/.test(await p.textContent("main")) &&
      !!(await p.$('main a.btn[href="store.html?store=aaa"]')),
  );
  p = await go(c, "store.html?store=down");
  await p
    .waitForFunction(
      () =>
        /Refresh page/.test(
          document.querySelector("#products-status").textContent,
        ),
      null,
      { timeout: 15000 },
    )
    .catch(() => {});
  ok(
    '3: no connection is still "Refresh page", not "not found"',
    /Refresh page/.test(await p.textContent("#products-status")),
    await p.textContent("#products-status"),
  );

  /* 4 */
  const html = fs.readFileSync(__dirname + "/../404.html", "utf8");
  p = await go(c, "404.html");
  ok(
    "4: a page for a wrong address, with a way home",
    /Page not found/.test(await p.textContent("h1")) &&
      (await p.$$("nav a")).length === 4,
  );
  ok(
    "4: its links work from any depth",
    !/(?:href|src)="(?!\/|https?:|#)/.test(html),
  );

  /* 7 */
  for (const u of [
    "categories.html",
    "stores.html",
    "store.html?store=aaa",
    "cart.html?store=aaa",
    "recent.html",
  ]) {
    p = await go(c, u);
    const mid = await p.evaluate(() =>
      [...document.querySelectorAll("nav.site-nav a, .header-bar-link")]
        .filter((e) => e.checkVisibility())
        .map((e) => {
          const b = e.getBoundingClientRect();
          return Math.round(b.top + b.height / 2);
        }),
    );
    ok(
      "7: one line in the top bar: " + u,
      mid.length >= 3 && Math.max(...mid) - Math.min(...mid) <= 1,
      mid,
    );
  }

  /* 9 */
  p = await go(c, "my-carts.html");
  ok(
    '9: "no carts yet" is centred',
    await p.evaluate(() => {
      const b = document
        .querySelector(".empty-state .btn")
        .getBoundingClientRect();
      return (
        Math.abs(
          b.left + b.width / 2 - document.documentElement.clientWidth / 2,
        ) < 2
      );
    }),
  );

  /* 10 */
  p = await go(c, "store.html?store=aaa");
  ok(
    "10: the free truck is white on the red bar",
    (await p.evaluate(
      () =>
        getComputedStyle(document.querySelector("header .delivery-icon-free"))
          .color,
    )) === "rgb(255, 255, 255)",
  );
  ok(
    "10: the copyright line is darker",
    (await p.evaluate(() => {
      const e = document.querySelector(".copyright");
      return e ? getComputedStyle(e).color : "rgb(95, 99, 104)";
    })) === "rgb(95, 99, 104)",
  );

  /* 11, 12 */
  c = await open(320);
  p = await go(c, "store.html?store=aaa");
  const size = await p.evaluate(() =>
    [".sp-act-label", ".sp-follow"].map((s) =>
      parseFloat(getComputedStyle(document.querySelector(s)).fontSize),
    ),
  );
  ok(
    "11: the small labels of a store are at least 11 px",
    Math.min(...size) >= 11,
    size,
  );
  ok(
    "11: and nothing is pushed off a small phone",
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  p = await go(c, "product.html?store=aaa&product=a1");
  ok(
    "12: the product's name is the page's heading",
    (await p.textContent("h1")) === "Thing a1",
  );
  p = await go(c, "index.html");
  ok(
    "12: the home page has a heading on a phone, heard but not seen",
    await p.evaluate(() => {
      const h = document.querySelector("h1");
      return (
        getComputedStyle(h).display !== "none" &&
        h.getBoundingClientRect().width <= 1
      );
    }),
  );
  p = await go(c, "offline.html");
  ok(
    "12: the offline page has a main part",
    !!(await p.$("main h1")) && !!(await p.$("main #retry")),
  );
  ok(
    "12: the order messages can be reached by keyboard",
    /id="tx-timeline"[^>]*tabindex="0"/.test(
      fs.readFileSync(__dirname + "/../order-room.html", "utf8"),
    ),
  );

  /* Messages from below (owner, 1 Jan 2027): clear of the site's bar, the chat buttons and the phone's own bar */
  for (const w of [320, 390, 820, 1000]) {
    c = await open(w);
    p = await go(c, 'store.html?store=aaa');
    const m = await p.evaluate(async () => {
      announceCardCart('A rather long product name, extra large - added to your cart');
      await new Promise((r) => setTimeout(r, 400));
      const e = document.getElementById('card-cart-toast'), q = e.getBoundingClientRect(), nav = document.querySelector('.bottom-nav');
      const z = (s) => { const x = document.querySelector(s); return x ? +getComputedStyle(x).zIndex || 0 : 0; };
      return { free: innerHeight - q.bottom, nav: !nav || !nav.checkVisibility() || q.bottom <= nav.getBoundingClientRect().top, front: z('#card-cart-toast') > Math.max(z('#chat-fab'), z('#fab-fold')), inside: q.left >= 0 && q.right <= innerWidth };
    });
    ok(w + ' px: "added to cart" is above every bar and in front of the chat buttons', m.free >= 64 && m.nav && m.front && m.inside, m);
    await p.evaluate(() => document.getElementById('sp-sheet').showModal()); await p.waitForTimeout(350);
    const pad = await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('sp-sheet')).paddingBottom));
    ok(w + ' px: the end of "About this store" stays above the phone\'s bar', pad >= 48, pad);
  }

  /* 6 */
  const help = fs.readFileSync(
    __dirname + "/../assets/js/help-content.js",
    "utf8",
  );
  ok(
    "6: Help knows the order page, drivers, passwords and the POS link",
    /Report a problem/.test(help) &&
      /Mwakete driver/.test(help) &&
      !/Mwakete does not deliver anything/.test(help) &&
      /or with a password/.test(help) &&
      !/Direct links to other systems are not available/.test(help),
  );

  await browser.close();
  console.log(`\n${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.log("FAIL  stopped: " + e.stack);
  process.exit(1);
});
