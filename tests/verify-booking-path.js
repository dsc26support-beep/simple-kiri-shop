/**
 * Rentals and services, from asking to the seller's answer, by taps on a small phone: a car for some days, a haircut at a
 * time. Real pages against the real backend sources (gas-harness), with two things as they are in life: Google Sheets turns
 * written days into real dates, and the clock is Kiribati's. Guards the twelve faults found on 31 Dec 2026 (nobody got an
 * email, no total, a free day refused, two requests after a lost answer, a return date for a haircut, ...).
 * Needs a static server at TX_BASE (default http://127.0.0.1:8099). Screenshots go to SHOT_DIR if set.
 */
process.env.TZ = "Pacific/Tarawa";
const fs = require("fs");
const R = require("path").resolve(__dirname, "..") + "/";
const { makeBox } = require(R + "tests/lib/gas-harness.js");
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const BASE = process.env.TX_BASE || "http://127.0.0.1:8099";
const SHOT = process.env.SHOT_DIR || "";
let pass = 0,
  bad = 0;
const ok = (n, c, e) => {
  if (c) pass++;
  else bad++;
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

const md = fs.readFileSync(R + "README.md", "utf8");
const heads = (first) =>
  md
    .match(new RegExp("`(" + first + " \\|[^`]+)`"))[1]
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
const box = makeBox(
  {
    Owners: [
      heads("OwnerId \\| StoreName").concat(
        "StoreBio",
        "BadgeVerified",
        "BadgeRecommended",
        "BadgeSuppressed",
      ),
    ],
    Products: [heads("ProductId")],
    Variants: [heads("VariantId")],
    Bookings: [heads("BookingId")],
    Orders: [heads("OrderId")],
    Sessions: [["Token", "OwnerId", "CreatedAt", "ExpiresAt"]],
    TwoFACodes: [heads("Token \\| OwnerId \\| Code")],
    AbandonedCarts: [heads("Id")],
    Conversations: [heads("ConversationId")],
    Messages: [heads("MessageId")],
  },
  { guest: true },
);
box.Logger = { log() {} };
Object.assign(box.__props, {
  ADMIN_EMAILS: "boss@mwakete.com",
  PEPPER: "pep",
  PASSWORD_ITERATIONS: "1000",
  TX_ROOMS: "on",
  POS_HUB: "on",
  SITE_BASE_URL: BASE,
  STORE_EXPIRY_LAUNCH: "2026-01-01T00:00:00Z",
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
box.setupSheets();
box.appendRowFromObject(box.getSheet("Owners"), {
  OwnerId: "adm",
  StoreName: "ADMIN",
  StoreSlug: "admin",
  Email: "boss@mwakete.com",
  Status: "active",
  CreatedAt: "2026-01-01",
});
box.appendRowFromObject(box.getSheet("Sessions"), {
  Token: "tok-admin",
  OwnerId: "adm",
  CreatedAt: "",
  ExpiresAt: new Date(Date.now() + 9e8).toISOString(),
});
const rows = (n) => (box.__sheets[n] ? box.__sheets[n].objects() : []);
const call = (method, arg) => {
  Object.keys(box.__cache).forEach((k) => {
    if (/ratelimit|rl:|custresend/i.test(k)) delete box.__cache[k];
  });
  return box[method](arg).s;
};
const post = (action, body) =>
  JSON.parse(
    call("doPost", {
      postData: { contents: JSON.stringify(Object.assign({ action }, body)) },
    }),
  );
const mail = () => box.__mail[box.__mail.length - 1];
const mailText = (m) => JSON.stringify(m).replace(/\\n/g, "\n");
/* ---- the sheet as Google makes it: a written day becomes a real date at midnight in Kiribati, 09:30 a date in 1899 ---- */
{
  const real = (v) =>
    typeof v !== "string"
      ? v
      : /^\d{4}-\d\d-\d\d$/.test(v)
        ? new Date(v + "T00:00:00+12:00")
        : /^\d\d:\d\d$/.test(v)
          ? new Date("1899-12-30T" + v + ":00+12:00")
          : v;
  const sh = box.getSheet("Bookings"),
    add = sh.appendRow.bind(sh),
    at = sh.getRange.bind(sh);
  sh.appendRow = (row) => add(row.map(real));
  sh.getRange = (...x) => {
    const r = at(...x),
      one = r.setValue,
      many = r.setValues;
    if (one) r.setValue = (v) => one.call(r, real(v));
    if (many)
      r.setValues = (m) =>
        many.call(
          r,
          m.map((q) => q.map(real)),
        );
    return r;
  };
}
const signUp = (name, email) => {
  const a = post("registerCustomer", {
    name,
    email,
    phone: "73012345",
    password: "correct horse 9 battery",
  });
  return post("verifyCustomerEmail", {
    token: a.pendingToken,
    code: rows("CustomerCodes")
      .filter((r) => r.Email === email)
      .pop().Code,
  }).token;
};
const reg = post("registerOwner", {
  customerToken: signUp("Seller", "seller@example.com"),
  storeName: "Bwai Rentals",
  phone: "73052000",
  messenger: "bwai.rentals",
  about: "Cars",
  storeType: "retailer",
});
const SELLER = reg.token;
post("updateOwnerProfile", {
  token: SELLER,
  storeName: "Bwai Rentals",
  phone: "73052000",
  messenger: "bwai.rentals",
  storeBio: "Cars",
  island: "South Tarawa",
  village: "Betio",
  deliveryPickPay: true,
  paymentMethods: ["ib", "cash"],
});
const add = (name, listingType, category, variants) =>
  post("createProduct", {
    token: SELLER,
    name,
    listingType,
    category,
    variants,
    acknowledgeWarnings: true,
  }).productId;
const CAR = add("Toyota Hilux", "rental", "vehicles", [
  { label: "Per day", price: 80, stockQty: "" },
  { label: "Per week", price: 450, stockQty: "" },
  { label: "Half day", price: 45, stockQty: "" },
]);
const CUT = add("Haircut at home", "service", "events", [
  { label: "Per person", price: 10, stockQty: "" },
]);
const SLUG = rows("Owners").find(
  (o) => o.StoreName === "Bwai Rentals",
).StoreSlug;
const wipe = () =>
  Object.keys(box.__cache).forEach((k) => {
    if (!/^idem/.test(k)) delete box.__cache[k];
  });
const mailsTo = (to, re) =>
  box.__mail
    .map(mailText)
    .filter((t) => t.includes('"' + to + '"') && re.test(t));
const Y = new Date().getFullYear() + 1; // always ahead, never more than two years
const D = (md) => `${Y}-${md}`;
const EMAIL = "tia@example.com";

(async () => {
  ok("the store and its two listings are ready", reg.ok && CAR && CUT, reg);

  console.log("\n== Days and sums, on the server");
  const T = (l, a, b, s) => box.bookingTotal(l, 80, D(a), D(b), s);
  ok(
    "per day, per night, whole weeks",
    T("Per day", "02-05", "02-08") === 240 &&
      T("per night", "02-05", "02-06") === 80 &&
      T("Per week", "02-01", "02-15") === 160,
    [T("Per day", "02-05", "02-08"), T("Per week", "02-01", "02-15")],
  );
  ok(
    "never a guess: 3 days per week, half a day, per person, a service",
    [
      T("Per week", "02-05", "02-08"),
      T("Half day", "02-05", "02-08"),
      T("½ day", "02-05", "02-08"),
      T("Per person", "02-05", "02-08"),
      T("Weekend", "02-05", "02-08"),
      T("Per day", "02-05", "02-08", true),
    ].every((x) => x === null),
  );
  const kir = (d) => new Date(d + "T00:00:00+12:00");
  ok(
    "a real date from the sheet and a written day are the same day",
    !box.datesOverlap(
      D("02-03"),
      D("02-05"),
      kir(D("02-05")),
      kir(D("02-08")),
    ) &&
      box.datesOverlap(
        D("02-04"),
        D("02-06"),
        kir(D("02-05")),
        kir(D("02-08")),
      ) &&
      !box.datesOverlap(
        D("02-08"),
        D("02-09"),
        kir(D("02-05")),
        kir(D("02-08")),
      ),
  );
  {
    const said = [], now = Date.now;
    box.appendRowFromObject(box.getSheet("Bookings"), { BookingId: "bk_badge", OwnerId: "x", ProductId: "p_badge", Status: "Confirmed", StartDate: D("04-05"), EndDate: D("04-06") });
    for (const t of ["04-04T09:00", "04-04T15:00", "04-05T09:00", "04-05T15:00", "04-06T09:00"]) {
      const at = new Date(D(t) + ":00+12:00").getTime();
      Date.now = () => at;
      said.push(!!box.unavailableProductIdsToday(["p_badge"]).p_badge);
    }
    Date.now = now;
    ok(
      "booked today: only on the day itself, morning and afternoon",
      JSON.stringify(said) === "[false,false,true,true,false]",
      said,
    );
  }

  const browser = await chromium.launch();
  const errors = [];
  let deaf = false; // the request arrives, the answer does not
  const phone = async () => {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: "block",
      timezoneId: "Pacific/Tarawa",
    });
    await ctx.addInitScript(() =>
      localStorage.setItem("skiri_cookie_consent", "accepted"),
    );
    await ctx.route("**/macros/s/**", (route) => {
      const q = route.request();
      const out =
        q.method() === "POST"
          ? call("doPost", { postData: { contents: q.postData() } })
          : call("doGet", {
              parameter: Object.fromEntries(new URL(q.url()).searchParams),
            });
      if (deaf && /"createBookingRequest"/.test(q.postData() || ""))
        return route.abort("connectionreset");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: out,
      });
    });
    await ctx.route(
      /accounts\.google\.com|fonts\.g|facebook|gstatic|googleapis|cloudflareinsights/,
      (r) => r.abort(),
    );
    const p = await ctx.newPage();
    p.setDefaultTimeout(7000);
    p.asked = [];
    p.on("pageerror", (e) => errors.push(p.url() + " " + e.message));
    p.on("dialog", (d) => {
      p.asked.push(d.message());
      if (p.no) d.dismiss();
      else d.accept();
    });
    return p;
  };
  const wait = (p, ms) => p.waitForTimeout(ms || 500);
  const words = async (p, sel) =>
    !(await p
      .locator(sel)
      .first()
      .isVisible()
      .catch(() => false))
      ? ""
      : (await p.locator(sel).first().innerText()).replace(/\s+/g, " ");
  const settle = async (p, sel, re) => {
    for (let i = 0; i < 40; i++) {
      if (re.test(await words(p, sel))) return true;
      await wait(p, 150);
    }
    return false;
  };
  const fits = async (p, what) => {
    ok(
      what + ": nothing runs off the side",
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (SHOT)
      await p.screenshot({
        path: SHOT + "/" + what.replace(/\W+/g, "-") + ".png",
        fullPage: true,
      });
  };
  const signIn = (p, tok, name, email) =>
    p.evaluate(
      ([t, n, e]) => {
        localStorage.setItem("skiri_customer_token", t);
        localStorage.setItem(
          "skiri_customer_profile",
          JSON.stringify({ name: n, email: e, phone: "73098765" }),
        );
      },
      [tok, name, email],
    );
  const go = async (p, id) => {
    wipe();
    await p.goto(BASE + "/product.html?store=" + SLUG + "&product=" + id);
    await p.waitForSelector(".request-booking-btn");
    await wait(p, 300);
  };
  const set = async (p, id, v) => {
    for (const [k, x] of Object.entries(v))
      await p.locator(`#${k}-${id}`).fill(x);
    await p.locator(`#start-${id}`).dispatchEvent("change");
  };
  const send = async (p, id) => {
    await p.locator(".request-booking-btn").tap();
    await wait(p, 900);
    return words(p, `#booking-status-${id}`);
  };
  const last = () => rows("Bookings").pop();

  console.log("\n== A car, as a guest first");
  const b = await phone();
  await go(b, CAR);
  await set(b, CAR, {
    start: D("02-05"),
    end: D("02-08"),
    name: "Tia Tekaai",
    phone: "73098765",
    notes: "For a wedding",
  });
  ok(
    "the sum before sending",
    (await words(b, "#estimate-" + CAR)) === "3 days × AUD 80.00 = AUD 240.00",
    await words(b, "#estimate-" + CAR),
  );
  await b
    .locator("#variety-" + CAR)
    .selectOption({ label: "Per week — AUD 450.00" });
  ok(
    "per week for 3 days: said, no made-up sum",
    /whole weeks and you chose 3 days/.test(await words(b, "#estimate-" + CAR)),
    await words(b, "#estimate-" + CAR),
  );
  await b
    .locator("#variety-" + CAR)
    .selectOption({ label: "Per day — AUD 80.00" });
  await fits(b, "rental form");
  await b.locator(".request-booking-btn").tap();
  await b.waitForURL(/customer-login/);
  await signIn(b, signUp("Tia Tekaai", EMAIL), "Tia Tekaai", EMAIL);
  await go(b, CAR);
  const back = await b.evaluate(
    (id) =>
      ["start", "end", "name", "phone", "notes"].map(
        (k) => document.getElementById(k + "-" + id).value,
      ),
    CAR,
  );
  ok(
    "after signing in the form is as it was left",
    JSON.stringify(back) ===
      JSON.stringify([
        D("02-05"),
        D("02-08"),
        "Tia Tekaai",
        "73098765",
        "For a wedding",
      ]),
    back,
  );
  await set(b, CAR, { phone: "12" });
  ok(
    "a phone number that cannot be one is refused",
    /730 or 630/.test(await send(b, CAR)) && rows("Bookings").length === 1,
  );
  await set(b, CAR, { phone: "73098765" });
  deaf = true;
  ok("the answer gets lost: said so", /Network error/.test(await send(b, CAR)));
  deaf = false;
  let t = await send(b, CAR);
  ok(
    "sent again: still one request",
    rows("Bookings").length === 2 &&
      /Booking request sent\. It is not confirmed yet/.test(t) &&
      /we email you/.test(t),
    [rows("Bookings").length, t],
  );
  t = await words(b, ".booking-next");
  ok(
    "what comes next: how to pay, how to cancel, the way to the request",
    /this seller takes IB, Cash/.test(t) &&
      /To cancel, message the seller/.test(t) &&
      /See your request/.test(t),
    t,
  );
  ok("Call, WhatsApp and Messenger have room", (await b.locator("#booking-contact-" + CAR + " .btn").evaluateAll((l) => l.map((e) => e.offsetWidth))).every((w) => w > 80));
  await fits(b, "requested");
  const sent = mailsTo(
    "seller@example.com",
    /New booking request: Toyota Hilux/,
  );
  ok(
    "the seller gets one email, with days, total, phone and notes",
    sent.length === 1 &&
      new RegExp(`Pick-up: 5 Feb ${Y}`).test(sent[0]) &&
      /Total: AUD 240\.00/.test(sent[0]) &&
      /73098765/.test(sent[0]) &&
      /For a wedding/.test(sent[0]) &&
      /owner\/bookings\.html/.test(sent[0]),
    sent,
  );
  ok(
    "the buyer gets one, that says it is not confirmed yet",
    mailsTo(EMAIL, /Your booking request: Toyota Hilux/).length === 1 &&
      /not confirmed yet/.test(mailsTo(EMAIL, /Your booking request/)[0]),
  );

  console.log("\n== The buyer's account");
  await b.locator("a", { hasText: "See your request" }).tap();
  await b.waitForURL(/customer-dashboard/);
  await settle(b, "#bookings-list", /Hilux/);
  t = await words(b, "#bookings-list");
  ok(
    "days, total, and how to cancel",
    t.includes(`5 Feb ${Y} → 8 Feb ${Y}`) &&
      /AUD 240\.00/.test(t) &&
      /Waiting for the seller/.test(t) &&
      /To cancel, message the seller/.test(t),
    t,
  );
  await fits(b, "account");
  await b.locator("#bookings-list button", { hasText: "Edit" }).tap();
  await wait(b, 300);
  const dates = () =>
    b.evaluate(() =>
      [...document.querySelectorAll('#bookings-list input[type="date"]')].map(
        (e) => e.value,
      ),
    );
  ok(
    "Edit opens with the days filled in",
    JSON.stringify(await dates()) === JSON.stringify([D("02-05"), D("02-08")]),
    await dates(),
  );
  await b.locator('#bookings-list input[name="endDate"]').fill(D("02-09"));
  await b.locator("#bookings-list button", { hasText: "Save" }).tap();
  await wait(b, 1600);
  ok(
    "changed: the seller is told the new days",
    mailsTo("seller@example.com", /Booking request changed: Toyota Hilux/).some(
      (m) => m.includes(`Return: 9 Feb ${Y}`) && /AUD 320\.00/.test(m),
    ),
  );

  console.log("\n== The seller answers");
  const s = await phone();
  await s.goto(BASE + "/index.html");
  await s.evaluate((x) => {
    localStorage.setItem("skiri_owner_token", x);
    localStorage.setItem("skiri_owner_profile", '{"storeName":"Bwai Rentals"}');
  }, SELLER);
  await s.goto(BASE + "/owner/bookings.html");
  await settle(s, "#booking-list", /Hilux/);
  const row = (id) => s.locator(`[data-booking-id="${id}"]`);
  const car1 = rows("Bookings").find((x) => x.ProductId === CAR).BookingId;
  t = (await row(car1).innerText()).replace(/\s+/g, " ");
  ok(
    "reads days and total",
    t.includes(`5 Feb ${Y} → 9 Feb ${Y}`) && /AUD 320\.00/.test(t),
    t,
  );
  await fits(s, "seller bookings");
  s.no = true;
  await row(car1).locator("select").selectOption("Confirmed");
  await wait(s, 700);
  ok(
    "is asked first, and No changes nothing",
    /Confirm the booking of Tia Tekaai.*The buyer gets an email/.test(
      s.asked[0] || "",
    ) &&
      rows("Bookings").find((x) => x.BookingId === car1).Status === "Pending",
    s.asked,
  );
  s.no = false;
  await row(car1).locator("select").selectOption("Confirmed");
  await settle(s, "#bookings-status", /We emailed the buyer/);
  const yes = mailsTo(EMAIL, /Booking confirmed: Toyota Hilux/);
  ok(
    "Yes: the buyer hears it, with how to pay",
    yes.length === 1 &&
      /takes IB, Cash/.test(yes[0]) &&
      /AUD 320\.00/.test(yes[0]) &&
      /We emailed the buyer/.test(await words(s, "#bookings-status")),
    yes,
  );

  console.log("\n== The next buyer");
  const h = await phone();
  await h.goto(BASE + "/index.html");
  await signIn(
    h,
    signUp("Bwere", "bwere@example.com"),
    "Bwere",
    "bwere@example.com",
  );
  await go(h, CAR);
  ok(
    "sees which days are gone, and not whose they are",
    (await words(h, ".booking-taken")).includes(
      `Already taken: 5 Feb ${Y} to 9 Feb ${Y}`,
    ) && !/Tia/.test(await words(h, "#product-detail")),
    await words(h, ".booking-taken"),
  );
  ok(
    "name and phone are filled in from the account",
    (await h.inputValue("#name-" + CAR)) === "Bwere" &&
      (await h.inputValue("#phone-" + CAR)) === "73098765",
  );
  let n = rows("Bookings").length;
  await set(h, CAR, { start: D("02-08"), end: D("02-10") });
  ok(
    "a taken day: refused before it is sent",
    /already booked/.test(await send(h, CAR)) && rows("Bookings").length === n,
  );
  ok(
    "and the server refuses it too",
    /already booked/.test(
      post("createBookingRequest", {
        customerSession: signUp("Third", "third@example.com"),
        storeSlug: SLUG,
        productId: CAR,
        variantId: rows("Variants").find((v) => v.ProductId === CAR).VariantId,
        startDate: D("02-08"),
        endDate: D("02-10"),
        customerName: "Third",
        customerPhone: "73012345",
      }).error || "",
    ),
  );
  await set(h, CAR, { start: D("02-03"), end: D("02-05") });
  t = await send(h, CAR);
  ok(
    "back on the pick-up day of the other: free",
    /Booking request sent/.test(t),
    t,
  );
  await go(h, CAR);
  await set(h, CAR, { start: D("02-09"), end: D("02-10") });
  t = await send(h, CAR);
  ok("picked up on the return day: free", /Booking request sent/.test(t), t);

  console.log("\n== A haircut");
  await go(h, CUT);
  t = await words(h, "#product-detail");
  ok(
    "one day and a time, no pick-up and return",
    /Day/.test(t) && /Time \(optional\)/.test(t) && !/Pick-up|Return/.test(t),
    t,
  );
  await set(h, CUT, { start: D("03-02"), time: "09:30" });
  ok(
    "the price is for the seller to say",
    /The seller tells you the total/.test(await words(h, "#estimate-" + CUT)),
  );
  await fits(h, "service form");
  t = await send(h, CUT);
  ok("sent", /Booking request sent/.test(t), t);
  const cut = last();
  ok(
    "the seller reads day and time",
    mailsTo("seller@example.com", /New booking request: Haircut/).some((m) =>
      m.includes(`Day: 2 Mar ${Y} at 09:30`),
    ),
    mailsTo("seller@example.com", /Haircut/),
  );
  await s.goto(BASE + "/owner/bookings.html");
  await settle(s, "#booking-list", /Haircut/);
  ok(
    "on the page too",
    (await row(cut.BookingId).innerText()).includes(`2 Mar ${Y} at 09:30`),
  );
  await row(cut.BookingId).locator("select").selectOption("Confirmed");
  await settle(s, "#bookings-status", /We emailed/);
  await go(b, CUT);
  await set(b, CUT, { start: D("03-02"), time: "09:30" });
  t = await send(b, CUT);
  ok("the same time is taken", /That time is already booked/.test(t), t);
  await set(b, CUT, { time: "11:00" });
  t = await send(b, CUT);
  ok(
    "another time that day is free: a haircut does not fill the day",
    /Booking request sent/.test(t),
    t,
  );
  const cut2 = last();
  await s.reload();
  await settle(s, "#booking-list", /11:00/);
  await row(cut2.BookingId).locator("select").selectOption("Declined");
  await settle(s, "#bookings-status", /We emailed/);
  ok(
    "declined: the buyer hears it",
    mailsTo(EMAIL, /Booking declined: Haircut/).length === 1 &&
      /cannot take this booking/.test(mailsTo(EMAIL, /Booking declined/)[0]),
  );
  await row(car1).locator("select").selectOption("Cancelled");
  await settle(s, "#bookings-status", /Cancelled/);
  ok(
    "cancelled: the buyer hears it",
    mailsTo(EMAIL, /Booking cancelled: Toyota Hilux/).length === 1,
  );
  await go(h, CAR);
  ok(
    "and the days are free again",
    !(await words(h, ".booking-taken")),
    await words(h, ".booking-taken"),
  );

console.log("\n== A booking the seller took by phone");
  const mailsBefore = box.__mail.length, before = rows("Bookings").length;
  await s.goto(BASE + "/owner/bookings.html"); await settle(s, "#own-booking", /Add a booking you took yourself/);
  await s.locator("#own-booking summary").tap(); await s.locator("#own-listing").selectOption({ label: "Toyota Hilux" });
  await s.locator("#own-save").tap(); await wait(s, 300);
  ok("nothing filled in: says what is missing", /pick-up and a return date/.test(await words(s, "#own-error")) && rows("Bookings").length === before);
  await s.locator("#own-start").fill(D("05-01")); await s.locator("#own-end").fill(D("05-04")); await s.locator("#own-name").fill("Uncle Tebau, by phone");
  await fits(s, "own booking form");
  await s.locator("#own-save").tap(); await settle(s, "#bookings-status", /Added/);
  const own = last();
  t = await words(s, "#bookings-status");
  ok("added and confirmed at once, and it says how to undo it", own.Status === "Confirmed" && rows("Bookings").length === before + 1 && t.includes(`Added: Toyota Hilux, 1 May ${Y} → 4 May ${Y}`) && /set the booking to Cancelled/.test(t), t);
  ok("nobody gets an email", box.__mail.length === mailsBefore);
  t = (await row(own.BookingId).innerText()).replace(/\s+/g, " ");
  ok("in the list: added by you, with the note, no price", /added by you/.test(t) && /Uncle Tebau/.test(t) && !/AUD/.test(t), t);
  await s.locator("#own-start").fill(D("05-03")); await s.locator("#own-end").fill(D("05-06")); await s.locator("#own-save").tap(); await settle(s, "#own-error", /already/);
  ok("the same days twice: refused", /already have a booking on some of those days/.test(await words(s, "#own-error")) && rows("Bookings").length === before + 1);
  await go(h, CAR);
  t = await words(h, "#product-detail");
  ok("a buyer sees the days taken, not the name", t.includes(`1 May ${Y} to 4 May ${Y}`) && !/Tebau/.test(t) && !/Tebau/.test(JSON.stringify(JSON.parse(call("doGet", { parameter: { action: "listProducts", storeSlug: SLUG } })))), t);
  const FOURTH = signUp("Fourth", "fourth@example.com");
  const asks = (startDate, endDate) => post("createBookingRequest", { customerSession: FOURTH, storeSlug: SLUG, productId: CAR, variantId: rows("Variants").find((v) => v.ProductId === CAR).VariantId, startDate, endDate, customerName: "Fourth", customerPhone: "73012345" });
  ok("and cannot ask for them", /already booked/.test(asks(D("05-02"), D("05-05")).error || ""));
  await s.locator("#own-listing").selectOption({ label: "Haircut at home" }); await wait(s, 200);
  ok("a service asks for a day and a time", (await s.isVisible("#own-time")) && !(await s.isVisible("#own-end")));
  await s.locator("#own-start").fill(D("05-07")); await s.locator("#own-time").fill("14:00"); await s.locator("#own-save").tap(); await settle(s, "#bookings-status", /14:00/);
  ok("and is added at that time", last().ProductId === CUT && /7 May .* at 14:00/.test(await words(s, "#bookings-status")), await words(s, "#bookings-status"));
  const api = (x, tok) => post("addOwnBooking", Object.assign({ token: tok || SELLER, productId: CAR, startDate: D("06-01"), endDate: D("06-03") }, x));
  const kday = (n) => new Date(Date.now() + 12 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  ok("a car that is out already can be added, days that are over cannot", api({ startDate: kday(-2), endDate: kday(2) }).ok && /already over/.test(api({ startDate: kday(-5), endDate: kday(-3) }).error || ""));
  const n2 = rows("Bookings").length, a1 = api({ requestId: "own-test-0001" }), a2 = api({ requestId: "own-test-0001" });
  ok("sent twice after a lost answer: one booking", a1.ok && a2.ok && a1.bookingId === a2.bookingId && rows("Bookings").length === n2 + 1, [a1, a2]);
  const reg2 = post("registerOwner", { customerToken: signUp("Other", "other@example.com"), storeName: "Other Shop", phone: "73052999", messenger: "other.shop", about: "x", storeType: "retailer" });
  ok("another seller cannot block these days, nor a stranger", reg2.ok && !api({ startDate: D("07-01"), endDate: D("07-03") }, reg2.token).ok && !post("addOwnBooking", { productId: CAR, startDate: D("07-01"), endDate: D("07-03") }).ok);
  s.asked.length = 0; await row(own.BookingId).locator("select").selectOption("Cancelled"); await settle(s, "#bookings-status", /free again/);
  ok("cancelled: asked in the right words, days free again, still no email", /Buyers can then ask for those days again/.test(s.asked[0] || "") && asks(D("05-02"), D("05-05")).ok && !box.__mail.slice(mailsBefore).some((m) => /cancelled/i.test(mailText(m))), s.asked);

  ok("no page errors", !errors.length, errors);
  console.log(`\n${pass}/${pass + bad} passed`);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.error("FAILED: " + e.message);
  process.exit(1);
});
