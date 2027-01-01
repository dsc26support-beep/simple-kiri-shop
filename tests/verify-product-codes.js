/**
 * A barcode for every new product (owner, 1 January 2027): scanned with the
 * camera, typed, or "No barcode" and then an internal SKU. On the REAL backend:
 * who gets a code, who keeps none, and no barcode twice. In the browser: the
 * seller's form, sizes, and the real reader for phones without one of their own.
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
          (typeof e === "string" ? e : JSON.stringify(e)).slice(0, 500) +
          "]"),
  );
};
const FUT = new Date(Date.now() + 9e8).toISOString(),
  NOW = new Date().toISOString();
const OWN = /^MW-[2-9B-DF-HJKMNP-TV-Z]{5}$/;

const P = [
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
];
const prod = (id, name, status, type) => [
  id,
  "own_a",
  "alpha",
  name,
  "",
  "fashion",
  "",
  "product",
  "",
  "",
  "",
  "",
  status || "active",
  "",
  0,
  type === undefined ? "single" : type,
  "",
  "",
  NOW,
  NOW,
];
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
      "Alpha Store",
      "a@x.test",
      "73000001",
      "active",
      "retailer",
      "Abaiang",
      "Taburao",
    ],
    [
      "own_b",
      "beta",
      "Beta Store",
      "b@x.test",
      "73000002",
      "active",
      "retailer",
      "Abaiang",
      "Taburao",
    ],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok", "own_a", NOW, FUT],
    ["tokb", "own_b", NOW, FUT],
  ],
  Products: [
    P,
    prod("p1", "Socks"),
    prod("p2", "Old mat"),
    prod("p3", "Gone hat", "archived"),
    prod("p4", "Old shoes", "active", ""),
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
      "Barcode",
    ],
    ["v1", "p1", "own_a", "Standard", 5, "012345678905", 9, 0, "active", ""],
    ["v2", "p2", "own_a", "Standard", 20, "", 2, 0, "active", ""],
    ["v3", "p3", "own_a", "Standard", 8, "", 1, 0, "active", "5550001112223"],
    ["v4", "p4", "own_a", "Size 42", 60, "", 4, 0, "active", ""],
  ],
  Conversations: [
    [
      "ConversationId",
      "StoreSlug",
      "OwnerId",
      "CustomerId",
      "CustomerName",
      "Status",
      "LastMessageAt",
    ],
  ],
  Messages: [
    ["MessageId", "ConversationId", "SenderType", "Body", "CreatedAt"],
  ],
  Orders: [["OrderId", "OwnerId", "StoreSlug", "Status", "CreatedAt"]],
  Bookings: [
    ["BookingId", "OwnerId", "StoreSlug", "ProductId", "Status", "CreatedAt"],
  ],
});
box.Logger = { log() {} };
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
const rows = (n) => (box.__sheets[n] ? box.__sheets[n].objects() : []);
const call = (body) =>
  JSON.parse(
    box.doPost({
      postData: {
        contents: JSON.stringify(Object.assign({ token: "tok" }, body)),
      },
    }).s,
  );
const codesOf = (name) => {
  const p = rows("Products")
    .filter((x) => x.Name === name)
    .pop();
  return p
    ? rows("Variants")
        .filter((v) => v.ProductId === p.ProductId && v.Status !== "deleted")
        .map((v) => v.SKU)
    : [];
};
const base = (o) =>
  Object.assign(
    {
      action: "createProduct",
      description: "",
      category: "fashion",
      listingType: "product",
      productType: "single",
      status: "active",
      acknowledgeWarnings: true,
      requestId: "test-" + Math.random().toString(36).slice(2),
    },
    o,
  );
const one = (sku, more) => [
  Object.assign(
    { price: 5, stockQty: 3 },
    sku === undefined ? {} : { sku },
    more,
  ),
];

/* ---- the backend ---- */
let r = call(base({ name: "Sandals", variants: one("") }));
ok(
  "a new product without a code gets an internal SKU, also from an older page or till",
  r.ok && OWN.test(codesOf("Sandals")[0]),
  [r, codesOf("Sandals")],
);
r = call(base({ name: "Blouse", variants: one("4006381333931") }));
ok(
  "with a barcode it keeps that",
  r.ok && codesOf("Blouse")[0] === "4006381333931",
  r,
);
const sizes = [
  {
    id: "o_size1",
    name: "Size",
    type: "size",
    values: ["Small", "Medium", "Large"].map((l) => ({
      id: "v_" + l.toLowerCase(),
      label: l,
    })),
  },
];
r = call(
  base({
    name: "T-shirt",
    productType: "options",
    options: sizes,
    variants: box
      .generateOptionCombinations(sizes)
      .map((values, i) => ({
        values,
        active: true,
        price: 9,
        stockQty: 1,
        sku: i === 1 ? "4006381333948" : "",
      })),
  }),
);
let c = codesOf("T-shirt");
ok(
  "sizes: each its own, and the rest an internal SKU, all different",
  r.ok &&
    c.length === 3 &&
    OWN.test(c[0]) &&
    c[1] === "4006381333948" &&
    OWN.test(c[2]) &&
    c[0] !== c[2],
  [r, c],
);
r = call(
  base({
    name: "Car hire",
    category: "hire",
    listingType: "rental",
    productType: undefined,
    variants: [
      { label: "Per day", price: 80, stockQty: 1 },
      { label: "Per week", price: 400, stockQty: 1 },
    ],
  }),
);
c = codesOf("Car hire");
ok(
  "a rental gets them without a question",
  r.ok && c.length === 2 && c.every((x) => OWN.test(x)) && c[0] !== c[1],
  [r, c],
);
r = call(
  base({
    action: "updateProduct",
    productId: "p2",
    name: "Old mat",
    description: "Now with words",
    variants: one("", { variantId: "v2" }),
  }),
);
ok("a product from before keeps none", r.ok && codesOf("Old mat")[0] === "", [
  r,
  codesOf("Old mat"),
]);
const sandals = rows("Products").find((x) => x.Name === "Sandals").ProductId,
  own = codesOf("Sandals")[0],
  sv = rows("Variants").find((v) => v.ProductId === sandals).VariantId;
r = call(
  base({
    action: "updateProduct",
    productId: sandals,
    name: "Sandals",
    variants: one("", { variantId: sv }),
    requestId: "posfix-" + Date.now(),
  }),
);
ok(
  "a till that does not know the internal SKU does not empty it",
  r.ok && codesOf("Sandals")[0] === own,
  codesOf("Sandals"),
);
r = call(
  base({
    action: "updateProduct",
    productId: sandals,
    name: "Sandals",
    variants: one(""),
  }),
);
ok(
  "nor one that does not send which variety it is",
  r.ok && codesOf("Sandals").join() === own,
  codesOf("Sandals"),
);
r = call(
  base({
    action: "updateProduct",
    productId: sandals,
    name: "Sandals",
    variants: one("4006381333955", { variantId: sv }),
  }),
);
ok(
  "a real barcode takes its place",
  r.ok && codesOf("Sandals")[0] === "4006381333955",
  codesOf("Sandals"),
);
const before = rows("Products").length;
r = call(
  base({
    name: "Other socks",
    checkCodes: true,
    variants: one("0012345678905"),
  }),
);
ok(
  "the form: a barcode that another product has is refused by name, also with a 0 in front",
  !r.ok &&
    /"Socks" already has the barcode/.test(r.error) &&
    r.codeTaken.productId === "p1" &&
    rows("Products").length === before,
  r,
);
r = call(
  base({ name: "Other hat", checkCodes: true, variants: one("5550001112223") }),
);
ok(
  "an archived one is named as such; the barcode on the Stock page counts too",
  !r.ok && /"Gone hat" \(archived\)/.test(r.error),
  r,
);
r = call(
  base({
    name: "Socks from a till",
    requestId: "pospub-" + Date.now(),
    variants: one("012345678905"),
  }),
);
ok("a till is not refused, as before", r.ok, r);
r = call(
  base({
    token: "tokb",
    name: "Beta socks",
    checkCodes: true,
    variants: one("012345678905"),
  }),
);
ok("another store may have the same barcode", r.ok, r);
r = call(
  base({
    name: "Cap",
    checkCodes: true,
    variants: one(own.replace(/.$/, own.endsWith("2") ? "3" : "2")),
  }),
);
const made = codesOf("Cap")[0];
r = call(base({ name: "Cap two", checkCodes: true, variants: one(made) }));
ok(
  "an internal SKU that two pages made alike: the second gets another one",
  r.ok && OWN.test(codesOf("Cap two")[0]) && codesOf("Cap two")[0] !== made,
  [made, codesOf("Cap two")],
);
ok(
  "shoppers see a barcode or the shop's own code, not the internal one",
  box.publicVariantExtras({}, { SKU: made }).sku === undefined &&
    box.publicVariantExtras({}, { SKU: "SHOE-42" }).sku === "SHOE-42",
);
const imp = {
  type: "csv",
  headers: ["Product name", "Price", "Stock", "SKU", "Category"],
  mapping: {
    "Product name": "productName",
    Price: "price",
    Stock: "physicalStock",
    SKU: "sku",
    Category: "category",
  },
  createNew: true,
  fileName: "s.csv",
  rows: [
    ["Fishing line", 5, 2, "", "fishing"],
    ["Fishing hook", 6, 3, "HOOK-1", "fishing"],
  ],
};
r = call(Object.assign({ action: "previewInventoryImport" }, imp));
r = call(
  Object.assign(
    {
      action: "applyInventoryImport",
      planToken: (r.preview || r).planToken,
      requestId: "imp-" + Date.now(),
    },
    imp,
  ),
);
ok(
  "a file: the same, without a question",
  r.ok &&
    OWN.test(codesOf("Fishing line")[0]) &&
    codesOf("Fishing hook")[0] === "HOOK-1",
  [r, codesOf("Fishing line"), codesOf("Fishing hook")],
);

/* ---- the page ---- */
// An EAN-13 as the camera sees it: black and white bars.
const bars = (code) => {
  const L = [
      "0001101",
      "0011001",
      "0010011",
      "0111101",
      "0100011",
      "0110001",
      "0101111",
      "0111011",
      "0110111",
      "0001011",
    ],
    flip = (s) => s.replace(/./g, (x) => (x === "0" ? "1" : "0")),
    rev = (s) => s.split("").reverse().join("");
  const par = [
    "LLLLLL",
    "LLGLGG",
    "LLGGLG",
    "LLGGGL",
    "LGLLGG",
    "LGGLLG",
    "LGGGLL",
    "LGLGLG",
    "LGLGGL",
    "LGGLGL",
  ][code[0]];
  const d = code.split("").map(Number);
  return (
    "101" +
    d
      .slice(1, 7)
      .map((n, i) => (par[i] === "L" ? L[n] : rev(flip(L[n]))))
      .join("") +
    "01010" +
    d
      .slice(7)
      .map((n) => flip(L[n]))
      .join("") +
    "101"
  );
};
(async () => {
  const browser = await chromium.launch();
  const open = async (w, cam) => {
    const ctx = await browser.newContext({
      viewport: { width: w, height: 844 },
      serviceWorkers: "block",
    });
    await ctx.addInitScript(
      ([mode, pattern]) => {
        localStorage.setItem("skiri_owner_token", "tok");
        localStorage.setItem("skiri_cookie_consent", "true");
        localStorage.setItem(
          "skiri_owner_profile",
          JSON.stringify({
            ownerId: "own_a",
            storeName: "Alpha Store",
            storeSlug: "alpha",
            storeType: "retailer",
          }),
        );
        if (mode === "none") {
          Object.defineProperty(navigator, "mediaDevices", {
            value: undefined,
          });
          return;
        }
        window.__seen = null;
        window.__live = 0;
        if (mode === "native")
          window.BarcodeDetector = class {
            async detect() {
              const s = window.__seen,
                v = Array.isArray(s) ? (s.length > 1 ? s.shift() : s[0]) : s;
              return v ? [{ rawValue: v }] : [];
            }
          };
        else delete window.BarcodeDetector;
        const cv = document.createElement("canvas");
        cv.width = 640;
        cv.height = 480;
        const g = cv.getContext("2d");
        const draw = () => {
          g.fillStyle = "#fff";
          g.fillRect(0, 0, 640, 480);
          if (mode === "bundled") {
            g.fillStyle = "#000";
            for (let i = 0; i < pattern.length; i++)
              if (pattern[i] === "1") g.fillRect(80 + i * 5, 120, 5, 240);
          }
        };
        setInterval(draw, 60);
        draw();
        navigator.mediaDevices.getUserMedia = async () => {
          const s = cv.captureStream(15);
          window.__live++;
          s.getTracks().forEach((t) => {
            const stop = t.stop.bind(t);
            t.stop = () => {
              window.__live--;
              stop();
            };
          });
          return s;
        };
      },
      [cam, bars("4006381333962")],
    );
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.said = [];
    p.errs = [];
    p.on("dialog", (d) => {
      p.said.push(d.message());
      d.accept();
    });
    p.on("pageerror", (e) => p.errs.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error" && /Content Security|wasm/i.test(m.text()))
        p.errs.push(m.text());
    });
    await ctx.route("**/macros/s/**", (route) => {
      Object.keys(box.__cache).forEach((k) => {
        if (/ratelimit|rl:/i.test(k)) delete box.__cache[k];
      });
      const b = route.request().postData();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: b ? box.doPost({ postData: { contents: b } }).s : '{"ok":true}',
      });
    });
    await p.goto(BASE + "/owner/products.html", { waitUntil: "load" });
    await p.waitForTimeout(700);
    return p;
  };
  const shot = async (p, n) => {
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/pc-" + n + ".png" });
  };
  const start = async (p, name) => {
    await p.click("#add-product-btn");
    await p.locator(".pf-mode-btn").filter({ hasText: "Quick add" }).click();
    await p.fill("#product-name", name);
    await p.selectOption("#product-listing-type", "product");
    await p.selectOption("#product-category", "fashion");
    await p.fill("#single-price", "5").catch(() => {});
  };
  const save = async (p) => {
    await p.click("#save-product-btn");
    await p.waitForTimeout(900);
  };
  const scan = async (p, button, code) => {
    await p.evaluate(() => {
      window.__seen = null;
    });
    await p.locator(button).first().click();
    await p.waitForSelector(".code-dialog[open]");
    await p.evaluate((x) => {
      window.__seen = x;
    }, code);
    await p.waitForSelector(".code-dialog:not([open])", { state: "attached" });
    await p.waitForTimeout(150);
  };
  const shown = (p) =>
    p.evaluate(
      () =>
        document
          .getElementById("product-form-section")
          .classList.contains("hidden") === false,
    );

  for (const w of [360, 1280]) {
    const p = await open(w, "native"),
      nm = w === 360 ? "Kite" : "Ball";
    await start(p, nm + " shirt");
    await save(p);
    ok(
      w + ": without a barcode it is not saved, and the form says what to do",
      (await shown(p)) &&
        /Scan or type the barcode\. Nothing on it\?/.test(
          await p.innerText("#single-fields"),
        ) &&
        !codesOf(nm + " shirt").length,
      await p.innerText("#single-fields"),
    );
    await scan(p, "#single-scan", [
      "4006381333000",
      w === 360 ? "4006381333979" : "4006381333986",
    ]);
    const got = await p.inputValue("#single-sku");
    ok(
      w + ": scanned: read twice alike, in the box, the camera off",
      got === (w === 360 ? "4006381333979" : "4006381333986") &&
        (await p.evaluate(() => window.__live)) === 0,
      got,
    );
    await save(p);
    ok(
      w + ": saved with it",
      !(await shown(p)) && codesOf(nm + " shirt")[0] === got,
      codesOf(nm + " shirt"),
    );
    await start(p, nm + " mat");
    await p.check("#single-nocode");
    const sku = await p.inputValue("#single-sku");
    await shot(p, "single-" + w);
    await save(p);
    ok(
      w + ': "No barcode": an internal SKU, seen before the save and saved',
      OWN.test(sku) && codesOf(nm + " mat")[0] === sku,
      [sku, codesOf(nm + " mat")],
    );
    await start(p, "Second socks " + w);
    await p.fill("#single-sku", "0012345678905");
    await p.locator("#single-price").focus();
    await p.waitForTimeout(150);
    ok(
      w + ": a barcode that Socks has is said at once",
      /Socks.* already has this barcode/.test(
        await p.innerText("#single-sku-note"),
      ),
      await p.innerText("#single-sku-note"),
    );
    await save(p);
    ok(
      w + ": and not saved",
      (await shown(p)) &&
        /already has the barcode/.test(
          await p.innerText("#product-form-error"),
        ) &&
        !codesOf("Second socks " + w).length,
      await p.innerText("#product-form-error"),
    );
    await p.locator("#product-form-error button").click();
    await p.waitForTimeout(400);
    ok(
      w + ": the button opens that product",
      /^Edit: Socks/.test(await p.innerText("#product-form-heading")),
      await p.innerText("#product-form-heading"),
    );
    await p.click("#cancel-product-btn");
    await p.waitForTimeout(200);

    // sizes
    await start(p, nm + " dress");
    await p.check('input[name="productType"][value="options"]');
    await p.click("#add-size-btn");
    await p.waitForTimeout(150);
    for (const s of ["Small", "Medium", "Large"]) {
      await p.locator(".ov-new").first().fill(s);
      await p.keyboard.press("Enter");
      await p.waitForTimeout(60);
    }
    await p.fill("#bulk-price", "30");
    await p.click("#generate-variants-btn");
    await p.waitForTimeout(200);
    await save(p);
    ok(
      w + ": sizes: each is asked for, by name",
      (await shown(p)) &&
        /No barcode yet: Small, Medium, Large/.test(
          await p.innerText("#options-editor"),
        ),
      await p.innerText("#options-editor"),
    );
    await scan(p, ".vg-scan", w === 360 ? "4006381334006" : "4006381334013");
    ok(
      w + ": one scanned in its own row",
      (await p.locator(".vg-sku").first().inputValue()).startsWith(
        "40063813340",
      ),
    );
    await p.click("#vg-rest-btn");
    await p.waitForTimeout(150);
    const all = await p.$$eval(".vg-sku", (l) => l.map((i) => i.value));
    ok(
      w + ': "The rest has no barcode" fills the others, and is gone then',
      all.length === 3 &&
        OWN.test(all[1]) &&
        OWN.test(all[2]) &&
        all[1] !== all[2] &&
        !(await p.isVisible("#vg-rest-btn")),
      all,
    );
    await p.locator("#variant-grid").scrollIntoViewIfNeeded();
    await shot(p, "sizes-" + w);
    await save(p);
    ok(w + ": saved", codesOf(nm + " dress").join() === all.join(), [
      codesOf(nm + " dress"),
      all,
    ]);
    ok(
      w + ": nothing wider than the screen",
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );

    // a product from before, a copy, a rental
    const edit = async (name) => {
      await p
        .locator(".owner-product-row")
        .filter({ hasText: name })
        .first()
        .locator('[data-action="edit"]')
        .click();
      await p.waitForTimeout(400);
    };
    await edit("Old mat");
    await p.fill("#product-description", "Words " + w);
    await save(p);
    ok(
      w + ": a product from before is saved without a question",
      !(await shown(p)) &&
        codesOf("Old mat")[0] === "" &&
        rows("Products").find((x) => x.ProductId === "p2").Description ===
          "Words " + w,
    );
    await p
      .locator(".owner-product-row")
      .filter({ hasText: nm + " shirt" })
      .first()
      .locator('[data-action="duplicate"]')
      .click();
    await p.waitForTimeout(400);
    ok(
      w + ": a copy is a new product: it does not take the barcode along",
      (await p.inputValue("#single-sku")) === "",
    );
    await p.click("#cancel-product-btn");
    await p.waitForTimeout(200);
    await start(p, nm + " scooter");
    await p.fill("#single-sku", "");
    await p.focus("#single-sku");
    await p.keyboard.type("4006381334099");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(200);
    ok(
      w + ": the Enter of a hardware scanner does not save the form",
      (await shown(p)) &&
        !codesOf(nm + " scooter").length &&
        (await p.inputValue("#single-sku")) === "4006381334099",
    );
    await p.locator("#single-scan").click();
    await p.waitForSelector(".code-dialog[open]");
    await p.waitForTimeout(300);
    if (w === 360) await shot(p, "camera");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    ok(
      w + ": closed without a scan: nothing changes, the camera is off",
      (await p.inputValue("#single-sku")) === "4006381334099" &&
        (await p.evaluate(() => window.__live)) === 0,
    );
    ok(w + ": no script errors", !p.errs.length, p.errs);
    await p.context().close();
  }

  let p = await open(390, "bundled");
  await start(p, "Real reader");
  await p.click("#single-scan");
  await p
    .waitForFunction(() => document.getElementById("single-sku").value, null, {
      timeout: 20000,
    })
    .catch(() => {});
  ok(
    "a phone without a reader of its own (iPhone): the bundled one reads a real barcode, within the page's security rules",
    (await p.inputValue("#single-sku")) === "4006381333962" && !p.errs.length,
    [
      await p.inputValue("#single-sku"),
      p.errs,
      await p
        .locator(".code-dialog")
        .innerText()
        .catch(() => ""),
    ],
  );
  p = await open(390, "none");
  await start(p, "No camera");
  ok(
    'no camera: no Scan button; typing and "No barcode" are there',
    (await p.locator("#single-scan").count()) === 0 &&
      (await p.isVisible("#single-nocode")),
  );

  await browser.close();
  console.log("\n" + pass + "/" + (pass + fail) + " passed");
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.log("FAIL  stopped: " + e.stack.split("\n").slice(0, 4).join(" | "));
  process.exit(1);
});
