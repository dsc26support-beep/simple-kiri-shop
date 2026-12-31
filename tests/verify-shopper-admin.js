/**
 * The admin page's Shoppers section in a browser, on the REAL backend sources:
 * find, a reason is asked for, close, show closed accounts, reopen, on a phone.
 */
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const { makeBox } = require("./lib/gas-harness.js");
const BASE = process.env.AUDIT_BASE || "http://127.0.0.1:8099";
const SHOTS = process.env.SHOT_DIR || "";
const R = [];
const ok = (n, c, e) =>
  R.push([c ? "PASS" : "FAIL", n, e === undefined ? "" : e]);
const FUT = new Date(Date.now() + 30 * 86400000).toISOString();
const ORDER = [
  "OrderId",
  "OwnerId",
  "StoreSlug",
  "CustomerName",
  "CustomerEmail",
  "Status",
  "ItemsJson",
  "Total",
  "CreatedAt",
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
      "ApprovalStatus",
      "CustomerId",
      "Island",
      "StoreType",
    ],
    [
      "own_a",
      "admin",
      "Admin Shop",
      "boss@x.test",
      "73009999",
      "active",
      "",
      "cus_boss",
      "South Tarawa",
      "retailer",
    ],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-a", "own_a", "", FUT],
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
    [
      "cus_f",
      "Example <b>Shopper</b>",
      "example@x.test",
      "73000001",
      "true",
      "2026-12-20T00:00:00Z",
      "",
    ],
    [
      "cus_boss",
      "Boss",
      "boss@x.test",
      "73009999",
      "true",
      "2026-01-01T00:00:00Z",
      "",
    ],
  ],
  CustomerSessions: [["Token", "CustomerId", "CreatedAt", "ExpiresAt"]],
  Orders: [
    ORDER,
    [
      "o1",
      "own_x",
      "bong",
      "E",
      "example@x.test",
      "Pending Payment",
      "[]",
      1,
      "",
    ],
  ],
  Bookings: [
    [
      "BookingId",
      "OwnerId",
      "StoreSlug",
      "ProductId",
      "CustomerEmail",
      "Status",
      "CreatedAt",
    ],
  ],
});
box.__props.ADMIN_EMAILS = "boss@x.test";
box.ContentService = {
  createTextOutput: (s) => ({
    s,
    setMimeType() {
      return this;
    },
  }),
  MimeType: { JSON: "json" },
};
const row = () =>
  box.__sheets.Customers.objects().find((c) => c.CustomerId === "cus_f");

(async () => {
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
  });
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({
      viewport: { width, height: 900 },
      serviceWorkers: "block",
      deviceScaleFactor: SHOTS ? 2 : 1,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem("skiri_cookie_consent", "true");
      localStorage.setItem("skiri_owner_token", "tok-a");
    });
    await ctx.route("**/macros/s/**", (route) => {
      const b = route.request().postData();
      const a = b ? JSON.parse(b).action : "";
      let out = '{"ok":true}';
      if (a === "getOwnerProfile")
        out = JSON.stringify({
          ok: true,
          owner: {
            ownerId: "own_a",
            storeName: "Admin Shop",
            storeSlug: "admin",
            isAdmin: true,
          },
        });
      else if (/Shopper/.test(a))
        out = box.doPost({ postData: { contents: b } }).s;
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: out,
      });
    });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    const asked = [];
    let answer = false;
    p.on("dialog", (d) => {
      asked.push(d.message());
      if (answer) d.accept();
      else d.dismiss();
    });
    await p.goto(BASE + "/owner/admin.html", { waitUntil: "load" });
    await p.waitForSelector("#sh-form", { state: "visible", timeout: 10000 });
    const at = `${width}px: `;
    const status = (re) =>
      p.waitForFunction(
        (x) =>
          new RegExp(x).test(document.getElementById("sh-status").textContent),
        re,
        { timeout: 8000 },
      );

    ok(
      at + "the section is in the admin menu",
      !!(await p.$('.admin-jump a[href="#sh-heading"]')),
    );
    await p.fill("#sh-q", "ex");
    await p.press("#sh-q", "Enter");
    ok(
      at + "two letters: asked for more",
      /at least 3/.test(await p.textContent("#sh-status")),
    );
    await p.fill("#sh-q", "example");
    await p.press("#sh-q", "Enter");
    await status("1 account");
    ok(
      at + "found, the name is escaped, and the open order is mentioned",
      /Example <b>Shopper<\/b>/.test(await p.textContent("#sh-list h3")) &&
        /Still open: 1 order, 0 bookings/.test(await p.textContent("#sh-list")),
    );
    if (SHOTS)
      await p
        .locator("#shoppers")
        .screenshot({ path: `${SHOTS}/shoppers-open-${width}.png` });
    await p.click('#sh-list [data-decision="close"]');
    ok(
      at + "no reason: stopped, nothing asked or changed",
      /Write a short reason/.test(
        await p.textContent("#sh-list .form-error"),
      ) &&
        !asked.length &&
        !row().Status,
    );
    await p.fill(".sh-note", "The phone number belongs to someone else.");
    await p.click('#sh-list [data-decision="close"]');
    ok(
      at + "it asks first, and Cancel changes nothing",
      /signed out at once/.test(asked[0] || "") && !row().Status,
      asked.join(),
    );
    answer = true;
    await p.click('#sh-list [data-decision="close"]');
    await status("is closed\\. The shopper has been emailed");
    ok(
      at + "closed: marked so, with the reason, and Reopen instead of Close",
      row().Status === "suspended" &&
        /Closed/.test(await p.textContent("#sh-list h3")) &&
        /belongs to someone else/.test(await p.textContent("#sh-list")) &&
        !!(await p.$('#sh-list [data-decision="reopen"]')) &&
        !(await p.$('#sh-list [data-decision="close"]')),
    );
    ok(
      at + "no sideways scrolling",
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await p.click("#sh-closed-btn");
    await status("1 account closed");
    if (SHOTS)
      await p
        .locator("#shoppers")
        .screenshot({ path: `${SHOTS}/shoppers-closed-${width}.png` });
    await p.click('#sh-list [data-decision="reopen"]');
    await status("open again");
    ok(
      at + "Show closed accounts finds it, and Reopen opens it again",
      row().Status === "",
    );
    await p.fill("#sh-q", "boss");
    await p.press("#sh-q", "Enter");
    await status("1 account");
    ok(
      at + "an admin account has no Close button",
      /cannot be closed here/.test(await p.textContent("#sh-list")) &&
        !(await p.$("#sh-list button")),
    );
    ok(at + "no page errors", !errors.length, errors.join(" | "));
    await ctx.close();
  }
  await browser.close();
  R.forEach((r) =>
    console.log(
      r[0] +
        "  " +
        r[1] +
        (r[0] === "FAIL" && r[2] !== "" ? "  [" + r[2] + "]" : ""),
    ),
  );
  const failed = R.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${R.length - failed}/${R.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
