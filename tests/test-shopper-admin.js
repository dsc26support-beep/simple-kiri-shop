/**
 * Closing a shopper's account from the admin page (ShopperAdmin.gs) on the REAL
 * backend sources: admins only, a reason is needed, signed out everywhere, no
 * way back in, nothing deleted, no offers or reminders any more, reopening,
 * and pointing out a new account with the phone number of a closed one.
 */
const { makeBox } = require("./lib/gas-harness.js");
const R = [];
const ok = (n, c, e) =>
  R.push([c ? "PASS" : "FAIL", n, e === undefined ? "" : e]);
const J = (x) => JSON.stringify(x).slice(0, 300);
const FUT = new Date(Date.now() + 30 * 86400000).toISOString();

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
      "DeliveryPickPay",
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
      "true",
      "retailer",
    ],
    [
      "own_s",
      "bong",
      "Bong Store",
      "s@x.test",
      "73001111",
      "active",
      "",
      "cus_s",
      "South Tarawa",
      "true",
      "retailer",
    ],
  ],
  Sessions: [
    ["Token", "OwnerId", "CreatedAt", "ExpiresAt"],
    ["tok-a", "own_a", "", FUT],
    ["tok-s", "own_s", "", FUT],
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
      "Fake Person",
      "fake@x.test",
      "+686 7300 0001",
      "true",
      "2026-12-01T00:00:00Z",
      "",
    ],
    [
      "cus_t",
      "Tia",
      "tia@x.test",
      "73000002",
      "true",
      "2026-12-02T00:00:00Z",
      "",
    ],
    [
      "cus_n",
      "New Name",
      "new@x.test",
      "73000001",
      "true",
      "2026-12-30T00:00:00Z",
      "",
    ],
    ["cus_s", "Bong Seller", "s@x.test", "73001111", "true", "", ""],
    ["cus_boss", "Boss", "boss@x.test", "73009999", "true", "", ""],
  ],
  CustomerSessions: [
    ["Token", "CustomerId", "CreatedAt", "ExpiresAt"],
    ["c1", "cus_f", "", FUT],
    ["c2", "cus_f", "", FUT],
    ["ct", "cus_t", "", FUT],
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
    ["p1", "own_s", "bong", "Rice", "", "home", "product", "active", 0, "", ""],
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
    ["v1", "p1", "own_s", "10kg", 20, "", 100, "active"],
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
    [
      "o1",
      "own_s",
      "bong",
      "Fake",
      "",
      "fake@x.test",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "[]",
      "",
      1,
      1,
      "Pending Payment",
      "",
      "",
    ],
    [
      "o2",
      "own_s",
      "bong",
      "Fake",
      "",
      "fake@x.test",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "[]",
      "",
      1,
      1,
      "Fulfilled",
      "",
      "",
    ],
  ],
  Bookings: [
    [
      "BookingId",
      "OwnerId",
      "StoreSlug",
      "ProductId",
      "CustomerName",
      "CustomerPhone",
      "CustomerEmail",
      "StartDate",
      "EndDate",
      "Status",
      "Notes",
      "CreatedAt",
      "UpdatedAt",
    ],
    [
      "b1",
      "own_s",
      "bong",
      "p1",
      "Fake",
      "",
      "fake@x.test",
      "2027-01-05",
      "2027-01-06",
      "Pending",
      "",
      "",
      "",
    ],
  ],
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
    ["f1", "cus_f", "bong", "active", "true", "", ""],
    ["f2", "cus_t", "bong", "active", "true", "", ""],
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
      "CreatedAt",
      "UpdatedAt",
    ],
  ],
  AbandonedCarts: [["CartId", "StoreSlug", "Email", "ConvertedOrderId"]],
});
box.__props.SITE_BASE_URL = "https://mwakete.com";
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
const call = (action, body) => {
  Object.keys(box.__cache).forEach((k) => delete box.__cache[k]);
  return JSON.parse(
    box.doPost({
      postData: { contents: JSON.stringify(Object.assign({ action }, body)) },
    }).s,
  );
};
const admin = (action, body) =>
  call(action, Object.assign({ token: "tok-a" }, body));
const row = (id) =>
  box.__sheets.Customers.objects().find((c) => c.CustomerId === id);
const mails = (to) => box.__mail.filter((m) => m[0] === to);

/* ---------- who may ---------- */
ok(
  "nobody without a sign-in",
  !call("adminFindShoppers", { q: "fake" }).ok &&
    !call("adminSetShopperClosed", {
      customerId: "cus_f",
      decision: "close",
      note: "x",
    }).ok,
);
ok(
  "a seller who is no admin may not look or close",
  /Not authorized/.test(
    call("adminFindShoppers", { token: "tok-s", q: "fake" }).error,
  ) &&
    /Not authorized/.test(
      call("adminSetShopperClosed", {
        token: "tok-s",
        customerId: "cus_f",
        decision: "close",
        note: "x",
      }).error,
    ),
);

/* ---------- finding ---------- */
const ids = (q) =>
  (admin("adminFindShoppers", { q }).shoppers || [])
    .map((s) => s.customerId)
    .sort()
    .join();
ok(
  "found by part of the name, or by email",
  ids("fake per") === "cus_f" && ids("TIA@x") === "cus_t",
);
ok(
  "found by phone, however it is written",
  ids("73000001") === "cus_f,cus_n" && ids("+686 7300-0001") === "cus_f,cus_n",
  ids("+686 7300-0001"),
);
ok(
  "two letters are too few to search",
  /at least 3/.test(admin("adminFindShoppers", { q: "ti" }).error),
);
let s = admin("adminFindShoppers", { q: "fake@" }).shoppers[0];
ok(
  "the admin sees what is still open",
  s.openOrders === 1 && s.openBookings === 1 && s.closed === false,
  J(s),
);
ok(
  "...and nothing secret",
  !/Token|Hash|Sub/i.test(Object.keys(s).join()),
  Object.keys(s).join(),
);
ok(
  "a seller's store is pointed out",
  admin("adminFindShoppers", { q: "s@x.test" }).shoppers.some(
    (x) => x.openStores.join() === "Bong Store",
  ),
);

/* ---------- closing ---------- */
const close = (id, note) =>
  admin("adminSetShopperClosed", { customerId: id, decision: "close", note });
ok(
  "a reason is needed",
  /reason/.test(close("cus_f", " ").error) && !row("cus_f").Status,
);
ok(
  "an admin's own account cannot be closed",
  /admin account/.test(close("cus_boss", "x").error) && !row("cus_boss").Status,
);
ok("an unknown account", /not found/.test(close("cus_nope", "x").error));
const before = [
  box.__sheets.Orders.grid.length,
  box.__sheets.Bookings.grid.length,
  box.__sheets.Customers.grid.length,
].join();
box.__mail.length = 0;
let r = close("cus_f", "The phone number belongs to someone else.");
ok(
  "closed, with date, admin and reason",
  r.ok &&
    r.shopper.closed &&
    r.emailed &&
    row("cus_f").Status === "suspended" &&
    row("cus_f").ClosedBy === "own_a" &&
    !!row("cus_f").ClosedAt,
  J(r),
);
ok(
  "signed out on every device; others stay signed in",
  !box.__sheets.CustomerSessions.objects().some(
    (x) => x.CustomerId === "cus_f",
  ) &&
    box.__sheets.CustomerSessions.objects().some(
      (x) => x.CustomerId === "cus_t",
    ),
);
const m = mails("fake@x.test")[0];
ok(
  "the email gives the reason, the 14 days to appeal and what is kept",
  m &&
    /account is closed/.test(m[1]) &&
    /belongs to someone else/.test(m[2]) &&
    /admin@mwakete\.com within 14 days/.test(m[2]) &&
    /We keep the records/.test(m[2]),
  J(m),
);
ok(
  "nothing is deleted",
  before ===
    [
      box.__sheets.Orders.grid.length,
      box.__sheets.Bookings.grid.length,
      box.__sheets.Customers.grid.length,
    ].join(),
);
ok(
  "the decision is logged",
  box.__sheets.AuthEvents.objects().some(
    (e) =>
      e.Event === "customer-closed" &&
      e.SubjectId === "cus_f" &&
      /own_a/.test(e.Detail),
  ),
);
ok(
  "closing twice says so",
  /already closed/.test(close("cus_f", "again").error),
);

/* ---------- no way back in ---------- */
box.__sheets.CustomerSessions.grid.push(["c9", "cus_f", "", FUT]);
const order = (t, e) =>
  call("createOrder", {
    storeSlug: "bong",
    items: [{ variantId: "v1", qty: 1 }],
    customerName: "X",
    customerPhone: "73000001",
    customerEmail: e,
    island: "South Tarawa",
    village: "Betio",
    deliveryMethod: "pickPay",
    paymentMethod: "",
    customerSession: t,
  });
ok(
  "even with a session it cannot order",
  /suspended/.test(order("c9", "fake@x.test").error || ""),
  J(order("c9", "fake@x.test")),
);
ok("somebody else can", order("ct", "tia@x.test").ok);
ok(
  "a proven sign-in (Google, code, password) is refused",
  /suspended/.test(
    box.finishCustomerSignIn(row("cus_f"), {}, "code").error || "",
  ),
);

/* ---------- what Mwakete sends by itself ---------- */
ok(
  "a store's notifications no longer reach it",
  box.cesnAudienceFor("bong", "followers").join() === "cus_t",
  box.cesnAudienceFor("bong", "followers").join(),
);
{
  const old = new Date(Date.now() - 3 * 3600000).toISOString();
  box.__sheets.AbandonedCarts.grid = [
    ["CartId", "StoreSlug", "OwnerId", "Email", "CustomerName", "CartJson", "CreatedAt", "Reminded", "ConvertedOrderId"],
    ...["fake@x.test", "tia@x.test"].map((e, i) => ["cart" + i, "bong", "own_s", e, "X", JSON.stringify([{ productId: "p1", variantId: "v1", qty: 1 }]), old, "", ""]),
  ];
  box.__mail.length = 0;
  box.runReminderSweep();
  ok("the cart reminder goes to the open account and not to the closed one", mails("tia@x.test").length === 1 && !mails("fake@x.test").length, J(box.__mail.map((x) => x[0])));
}

/* ---------- the same person again ---------- */
s = admin("adminFindShoppers", { q: "new@x.test" }).shoppers[0];
ok(
  "a new account with the phone of a closed one is pointed out",
  s.samePhoneAsClosed === "Fake Person",
  J(s),
);
ok(
  "...a different phone is not",
  admin("adminFindShoppers", { q: "tia@x.test" }).shoppers[0]
    .samePhoneAsClosed === "",
);
ok(
  "without a search: the closed accounts",
  admin("adminFindShoppers", {})
    .shoppers.map((x) => x.customerId)
    .join() === "cus_f",
);

/* ---------- reopening ---------- */
box.__mail.length = 0;
r = admin("adminSetShopperClosed", { customerId: "cus_f", decision: "reopen" });
ok(
  "reopened: everything as before",
  r.ok &&
    !r.shopper.closed &&
    row("cus_f").Status === "" &&
    row("cus_f").ClosedNote === "" &&
    order("c9", "fake@x.test").ok,
);
ok(
  "...and the shopper is told",
  /open again/.test((mails("fake@x.test")[0] || [])[1] || ""),
);
ok(
  "reopening an open account says so",
  /not closed/.test(
    admin("adminSetShopperClosed", { customerId: "cus_t", decision: "reopen" })
      .error,
  ),
);

let fails = 0;
console.log("\n--- admin: close a shopper account (real backend) ---");
for (const [st, n, x] of R) {
  if (st === "FAIL") fails++;
  console.log(`${st}  ${n}${x !== "" && st === "FAIL" ? "  [" + x + "]" : ""}`);
}
console.log(`\n${R.length - fails}/${R.length} passed`);
process.exit(fails ? 1 : 0);
