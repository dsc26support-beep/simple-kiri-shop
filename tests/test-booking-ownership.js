/**
 * A customer's bookings are matched by their verified account email only.
 *
 * The profile phone is self-reported and unverified. Matching bookings on it
 * let an attacker put a victim's number in their own profile and then list,
 * edit and archive the victim's bookings (IDOR). Runs the REAL Customers.gs.
 */
const { makeBox } = require("./lib/gas-harness.js");

const R = [];
const ok = (n, c, e) =>
  R.push([c ? "PASS" : "FAIL", n, e === undefined ? "" : String(e)]);

const day = (n) =>
  new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const FUTURE = new Date(Date.now() + 9e8).toISOString();

const box = makeBox(
  {
    Owners: [["OwnerId", "StoreSlug", "StoreName", "Status"]],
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
      ["c_vic", "Victim", "vic@example.com", "73011111", "yes", "", ""],
      // Attacker's profile claims the victim's phone number.
      ["c_att", "Attacker", "att@example.com", "73011111", "yes", "", ""],
    ],
    CustomerSessions: [
      ["Token", "CustomerId", "CreatedAt", "ExpiresAt"],
      ["tok-vic", "c_vic", "", FUTURE],
      ["tok-att", "c_att", "", FUTURE],
    ],
    Products: [["ProductId", "OwnerId", "Name", "Status", "ListingType"], ["p1", "own", "Boat", "active", "rental"]],
    Bookings: [
      [
        "BookingId",
        "OwnerId",
        "StoreSlug",
        "ProductId",
        "ProductName",
        "CustomerName",
        "CustomerPhone",
        "CustomerEmail",
        "StartDate",
        "EndDate",
        "Notes",
        "Status",
        "CreatedAt",
        "UpdatedAt",
      ],
      [
        "b-vic",
        "own",
        "s",
        "p1",
        "Boat",
        "Victim",
        "73011111",
        "vic@example.com",
        day(5),
        day(7),
        "",
        "Pending",
        "2026-09-01T00:00:00Z",
        "",
      ],
      [
        "b-vic-old",
        "own",
        "s",
        "p1",
        "Boat",
        "Victim",
        "73011111",
        "vic@example.com",
        day(-30),
        day(-28),
        "",
        "Declined",
        "2026-08-01T00:00:00Z",
        "",
      ],
    ],
  },
  { guest: true },
);

const ids = (r) => (r.bookings || []).map((b) => b.bookingId).sort();

const vic = box.actionListCustomerBookings({ token: "tok-vic" });
ok(
  "owner still sees own bookings",
  vic.ok && ids(vic).join() === "b-vic,b-vic-old",
  JSON.stringify(ids(vic)),
);

const att = box.actionListCustomerBookings({ token: "tok-att" });
ok(
  "same-phone attacker lists nothing",
  att.ok && ids(att).length === 0,
  JSON.stringify(ids(att)),
);

const edit = box.actionUpdateCustomerBooking({
  token: "tok-att",
  bookingId: "b-vic",
  customerName: "Hacked",
  customerPhone: "73011111",
  startDate: day(10),
  endDate: day(11),
  notes: "x",
});
ok("same-phone attacker cannot edit", edit.ok === false, JSON.stringify(edit));

const arch = box.actionSetCustomerBookingArchived({
  token: "tok-att",
  bookingId: "b-vic-old",
  archived: true,
});
ok(
  "same-phone attacker cannot archive",
  arch.ok === false,
  JSON.stringify(arch),
);

const sheet = box.SpreadsheetApp.getActive().getSheetByName("Bookings");
const row = sheet.objects().filter((b) => b.BookingId === "b-vic")[0];
ok(
  "victim's booking untouched",
  row.CustomerName === "Victim" && row.StartDate === day(5),
  JSON.stringify(row),
);

const own = box.actionSetCustomerBookingArchived({
  token: "tok-vic",
  bookingId: "b-vic-old",
  archived: true,
});
ok("owner can still archive own booking", own.ok === true, JSON.stringify(own));

R.forEach((r) => console.log(r.join(" ")));
const failed = R.filter((r) => r[0] === "FAIL").length;
console.log(failed ? failed + " FAILED" : "ALL " + R.length + " PASSED");
process.exit(failed ? 1 : 0);
