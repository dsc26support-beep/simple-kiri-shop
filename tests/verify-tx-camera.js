/**
 * "Take photo" in the order room (owner, 1 Jan 2027): on a phone or tablet the
 * seller and the buyer can open the camera in the chat and in every form that
 * takes files. A computer keeps the one button. Real page, REAL Apps Script
 * sources (gas-harness). A browser test cannot open a camera: it hands the
 * camera button a picture, as the phone does after the photo.
 */
const fs = require("fs");
const path = require("path");
const {
  chromium,
  devices,
} = require("/opt/node22/lib/node_modules/playwright");
const { makeBox } = require("./lib/gas-harness.js");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
const R = [];
const ok = (n, c, e) =>
  R.push([
    c ? "PASS" : "FAIL",
    n,
    e === undefined ? "" : JSON.stringify(e).slice(0, 300),
  ]);
const FUTURE = new Date(Date.now() + 86400000 * 30).toISOString();

const box = makeBox({
  Owners: [
    [
      "OwnerId",
      "StoreSlug",
      "StoreName",
      "Email",
      "Status",
      "Island",
      "DeliveryPickPay",
      "DeliveryTruck",
      "DeliveryTruckCost",
      "StoreType",
    ],
    [
      "own_s",
      "bong",
      "Bong Store",
      "s@x.test",
      "active",
      "South Tarawa",
      "true",
      "true",
      5,
      "retailer",
    ],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-seller", "own_s", "", FUTURE],
  ],
  Customers: [
    [
      "CustomerId",
      "Name",
      "Email",
      "Phone",
      "EmailVerified",
      "CreatedAt",
      "UpdatedAt",
    ],
    ["cus_b", "Tia", "b@x.test", "73000001", "yes", "", ""],
  ],
  CustomerSessions: [
    ["Token", "CustomerId", "CreatedAt", "ExpiresAt"],
    ["ctok-b", "cus_b", "", FUTURE],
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
      "Status",
      "SortOrder",
      "CreatedAt",
      "UpdatedAt",
    ],
    [
      "p1",
      "own_s",
      "bong",
      "Socks",
      "",
      "home",
      "product",
      "active",
      0,
      "",
      "",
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
      "Status",
    ],
    ["v1", "p1", "own_s", "", 5, "", 50, "active"],
  ],
  Orders: [
    [
      "OrderId",
      "OwnerId",
      "StoreSlug",
      "CustomerName",
      "CustomerPhone",
      "CustomerEmail",
      "Island",
      "Village",
      "DeliveryAddress",
      "DeliveryMethod",
      "DeliveryCost",
      "Notes",
      "PaymentMethod",
      "PaymentReference",
      "ItemsJson",
      "ItemsSummary",
      "Subtotal",
      "Total",
      "Status",
      "CreatedAt",
      "UpdatedAt",
    ],
  ],
  AbandonedCarts: [["CartId", "StoreSlug", "Email", "ConvertedOrderId"]],
});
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
const backend = (b) => {
  Object.keys(box.__cache)
    .filter((k) => k.indexOf("ratelimit") === 0)
    .forEach((k) => delete box.__cache[k]);
  return box.doPost({ postData: { contents: b } }).s;
};
const id = box.actionCreateOrder({
  storeSlug: "bong",
  items: [{ variantId: "v1", qty: 1 }],
  customerName: "Tia",
  customerPhone: "73000001",
  customerEmail: "b@x.test",
  island: "South Tarawa",
  village: "Betio",
  deliveryMethod: "truck",
}).orderId;
const files = () => box.__sheets.TxEvidence.objects();

(async () => {
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
  });
  const errors = [];
  const maker = await browser.newPage();
  // Camera-sized JPEGs (4000 x 3000), so the page has to shrink them. Each one is a
  // different picture: the backend keeps one copy of the very same file.
  const photos = (await maker.evaluate(() => [0, 1, 2, 3, 4, 5].map((n) => {
    const c = document.createElement('canvas'); c.width = 4000; c.height = 3000;
    const x = c.getContext('2d');
    x.fillStyle = '#284'; x.fillRect(0, 0, 4000, 3000);
    x.fillStyle = '#fff'; x.fillRect(300 + n * 500, 900, 900, 900);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }))).map((s) => Buffer.from(s, 'base64'));
  const photo = photos[0];
  await maker.close();
  let nr = 0;
  const next = (name) => ({ name: name || 'image.jpg', mimeType: 'image/jpeg', buffer: photos[nr++] });

  const open = async (side, opts) => {
    const ctx = await browser.newContext(
      Object.assign({ serviceWorkers: "block" }, opts),
    );
    await ctx.addInitScript((s) => {
      localStorage.setItem("skiri_cookie_consent", "true");
      if (s === "seller") {
        localStorage.setItem("skiri_owner_token", "tok-seller");
        localStorage.setItem(
          "skiri_owner_profile",
          JSON.stringify({ storeName: "Bong Store", storeSlug: "bong" }),
        );
      } else localStorage.setItem("skiri_customer_token", "ctok-b");
    }, side);
    await ctx.route(
      (u) => u.hostname !== "127.0.0.1",
      (r) =>
        /\/macros\/s\//.test(r.request().url())
          ? r.fulfill({
              status: 200,
              contentType: "application/json",
              body:
                r.request().method() === "POST"
                  ? backend(r.request().postData())
                  : '{"ok":true,"stores":[],"products":[]}',
            })
          : r.abort(),
    );
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(`${BASE}/order-room.html?order=${id}&as=${side}`, {
      waitUntil: "load",
    });
    await p.waitForSelector("#tx-body:not([hidden])", { timeout: 9000 });
    return { ctx, p };
  };
  const shown = (p, sel) =>
    p.evaluate((s) => {
      const e = document.querySelector(s);
      return !!e && e.closest("label").getClientRects().length > 0;
    }, sel);
  const row = (p) =>
    p.evaluate(() => {
      const r = document.querySelector(".tx-composer-row"),
        b = [...r.children]
          .filter((x) => x.getClientRects().length)
          .map((x) => {
            const q = x.getBoundingClientRect();
            return {
              t: x.textContent.trim(),
              l: q.left,
              r: q.right,
              top: q.top,
              bottom: q.bottom,
              h: q.height,
            };
          });
      const hit = b.some((x, i) =>
        b.some(
          (y, j) =>
            j > i &&
            x.l < y.r - 1 &&
            y.l < x.r - 1 &&
            x.top < y.bottom - 1 &&
            y.top < x.bottom - 1,
        ),
      );
      return {
        names: b.map((x) => x.t),
        hit,
        out: b.some((x) => x.l < 0 || x.r > innerWidth),
        small: b.some((x) => x.h < 43),
        wide: document.documentElement.scrollWidth > innerWidth,
      };
    });
  const phone = (w) => ({
    viewport: { width: w, height: 760 },
    hasTouch: true,
    isMobile: true,
  });

  /* ---- which screens have it, and the layout ---- */
  const screens = [
    ["phone 320", phone(320)],
    ["phone 360", phone(360)],
    ["iPhone", devices["iPhone 13"]],
    [
      "phone on its side",
      { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true },
    ],
    ["tablet", devices["iPad (gen 7)"]],
    ["tablet on its side", devices["iPad (gen 7) landscape"]],
  ];
  for (const [name, opts] of screens) {
    const o = Object.assign({}, opts);
    delete o.defaultBrowserType;
    const { ctx, p } = await open("seller", o);
    const r = await row(p);
    ok(
      name +
        ": Take photo, Add photo or PDF, Send; nothing overlaps or sticks out",
      r.names.join() === "Take photo,Add photo or PDF,Send" &&
        !r.hit &&
        !r.out &&
        !r.small &&
        !r.wide,
      r,
    );
    if (process.env.SHOTS) {
      await p.locator("#tx-composer").scrollIntoViewIfNeeded();
      await p.screenshot({
        path: path.join(process.env.SHOTS, name.replace(/ /g, "-") + ".png"),
      });
    }
    await ctx.close();
  }
  {
    const { ctx, p } = await open("seller", {
      viewport: { width: 1280, height: 900 },
    });
    const r = await row(p);
    ok(
      "computer: the one button as before",
      r.names.join() === "Add photo or PDF,Send" && !r.hit,
      r,
    );
    await p.evaluate(
      () =>
        document.querySelector('[data-action="checklist"]') &&
        document.querySelector('[data-action="checklist"]').click(),
    );
    ok(
      "computer: no camera button in the forms",
      !(await shown(p, "#f-files-camera")),
    );
    // Hidden means hidden for the keyboard too.
    const tabs = [];
    await p.focus("#tx-message");
    for (let i = 0; i < 3; i++) {
      await p.keyboard.press("Tab");
      tabs.push(await p.evaluate(() => document.activeElement.id));
    }
    ok(
      "computer: the keyboard does not stop on a hidden button",
      tabs.indexOf("tx-composer-camera") === -1,
      tabs,
    );
    await ctx.close();
  }

  /* ---- the seller's chat ---- */
  const s = await open("seller", phone(360));
  const attrs = (p, sel) =>
    p.$eval(sel, (e) => ({
      capture: e.getAttribute("capture"),
      accept: e.accept,
      multiple: e.multiple,
    }));
  const a = await attrs(s.p, "#tx-composer-camera");
  ok(
    "the button opens the back camera, for pictures only",
    a.capture === "environment" && a.accept === "image/*" && !a.multiple,
    a,
  );
  ok(
    "the other button is unchanged",
    (await attrs(s.p, "#tx-composer-files")).capture === null &&
      /application\/pdf/.test((await attrs(s.p, "#tx-composer-files")).accept),
  );
  await s.p.fill("#tx-message", "Here are the goods");
  await s.p.setInputFiles("#tx-composer-camera", [next()]);
  await s.p.waitForSelector("#tx-composer-uploads .tx-upload.is-saved", {
    timeout: 9000,
  });
  let f = files();
  ok(
    'a photo from the chat is saved as "Goods condition"',
    f.length === 1 &&
      f[0].Category === "goods" &&
      f[0].SubmitterType === "seller" &&
      f[0].MimeType === "image/jpeg",
    f,
  );
  ok(
    "it is made smaller before sending",
    Number(f[0].SizeBytes) < photo.length,
    { before: photo.length, after: f[0].SizeBytes },
  );
  ok(
    "the message being written is still there",
    (await s.p.inputValue("#tx-message")) === "Here are the goods",
  );
  await s.p.setInputFiles("#tx-composer-camera", [next()]);
  await s.p.waitForFunction(
    () =>
      document.querySelectorAll("#tx-composer-uploads .is-saved").length === 2,
    null,
    { timeout: 9000 },
  );
  ok("a second photo can follow at once", files().length === 2);
  await s.p.click('#tx-composer button[type="submit"]');
  await s.p.waitForFunction(
    () =>
      [...document.querySelectorAll("#tx-timeline .tx-event")].some((e) =>
        /Here are the goods/.test(e.textContent),
      ),
    null,
    { timeout: 9000 },
  );
  ok(
    "the message is sent",
    box.__sheets.TxEvents.objects().some(
      (e) => e.Body === "Here are the goods",
    ),
  );
  await s.p.setInputFiles("#tx-composer-files", [
    next('from-gallery.jpg'),
  ]);
  await s.p.waitForFunction(
    () =>
      document.querySelectorAll("#tx-composer-uploads .is-saved").length >= 1,
    null,
    { timeout: 9000 },
  );
  f = files();
  ok(
    'a file from the gallery keeps the label "Other"',
    f.length === 3 && f[2].Category === "other",
    f.map((x) => x.Category),
  );

  /* ---- forms: every one that takes files ---- */
  const src = fs.readFileSync(
    path.join(__dirname, "../assets/js/order-room.js"),
    "utf8",
  );
  const kinds = [...src.matchAll(/filesBlock\('f-files', '(\w+)'/g)].map(
    (m) => m[1],
  );
  ok(
    "all forms make their buttons in one place",
    kinds.join() ===
      "payment,goods,dispatch,handover,delivery,dispute,dispute,refund" ||
      kinds.length >= 7,
    kinds,
  );
  await s.p.click('#tx-action-buttons [data-action="checklist"]');
  ok(
    "goods check: both buttons",
    (await shown(s.p, "#f-files-camera")) &&
      (await shown(s.p, "#f-files-input")),
  );
  await s.p.fill("#f-packaging", "Good");
  await s.p.setInputFiles("#f-files-camera", [next()]);
  await s.p.waitForSelector("#f-files .tx-upload.is-saved", { timeout: 9000 });
  await s.p.check("#f-line-0");
  await s.p.click('#tx-form button[type="submit"]');
  await s.p.waitForFunction(
    () =>
      !document.querySelector("#tx-form") ||
      document.querySelector("#tx-form-error").textContent,
    null,
    { timeout: 9000 },
  );
  const err = await s.p.evaluate(
    () => (document.querySelector("#tx-form-error") || {}).textContent || "",
  );
  const ev = box.__sheets.TxEvents.objects().filter((e) =>
    /Goods checked/.test(e.Body),
  );
  ok(
    "the goods check is saved with its photo",
    !err &&
      ev.length === 1 &&
      files().length === 4 &&
      files()[3].Category === "goods" &&
      String(ev[0].EvidenceIds).includes(files()[3].EvidenceId),
    { err, ev },
  );
  await s.ctx.close();

  /* ---- the buyer ---- */
  const b = await open("buyer", phone(390));
  ok(
    "the buyer has the button in the chat too",
    await shown(b.p, "#tx-composer-camera"),
  );
  await b.p.click('#tx-action-buttons [data-action="submitPayment"]');
  ok(
    "payment receipt: both buttons",
    (await shown(b.p, "#f-files-camera")) &&
      (await shown(b.p, "#f-files-input")),
  );
  await b.p.setInputFiles("#f-files-camera", [next()]);
  await b.p.waitForSelector("#f-files .tx-upload.is-saved", { timeout: 9000 });
  f = files().slice(-1)[0];
  ok(
    "a receipt photographed there is a payment receipt from the buyer",
    f.Category === "payment" && f.SubmitterType === "buyer",
    f,
  );
  await b.ctx.close();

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
