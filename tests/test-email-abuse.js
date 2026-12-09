/**
 * Abuse limits on the customer code / notice emails (real Customers.gs).
 *
 * 1. The per-address cap did nothing against an attacker cycling through many
 *    different addresses (each had its own counter) while all of them drain the
 *    one shared mail quota. A global hourly cap now stops that.
 * 2. The "name" a person typed was put after "Hi " in an email sent to
 *    whatever address they gave, so Mwakete could be made to deliver a
 *    phishing message to a third party. The greeting name is now sanitized.
 */
const { makeBox } = require("./lib/gas-harness.js");

const R = [];
const ok = (n, c, e) =>
  R.push([c ? "PASS" : "FAIL", n, e === undefined ? "" : String(e)]);

const box = makeBox({}, { guest: true });

// 1. Global cap across distinct addresses.
let limitedAt = 0;
for (let i = 1; i <= 80; i++) {
  if (box.customerCodeRateLimited("victim" + i + "@example.com")) {
    limitedAt = i;
    break;
  }
}
ok("distinct addresses are capped globally", limitedAt === 61, limitedAt);
ok(
  "a fresh address is still refused once the global cap is hit",
  box.customerCodeRateLimited("someone.new@example.com") === true,
);

// Per-address cap still works on its own (separate sandbox, global untouched).
const box2 = makeBox({}, { guest: true });
let per = 0;
for (let i = 1; i <= 8; i++) {
  if (box2.customerCodeRateLimited("same@example.com")) {
    per = i;
    break;
  }
}
ok("per-address cap unchanged (6th request)", per === 6, per);

// 2. Greeting name sanitizing.
const g = (s) => box.safeGreetingName(s);
ok("plain name kept", g("Tekeraoi") === "Tekeraoi", g("Tekeraoi"));
ok(
  "link dropped",
  g("Click https://evil.example/pay") === "",
  g("Click https://evil.example/pay"),
);
ok(
  "bare domain dropped",
  g("visit evil.example") === "",
  g("visit evil.example"),
);
ok("email address dropped", g("a@b.com") === "", g("a@b.com"));
ok(
  "newlines flattened",
  g("Ann\n\nYour account is locked") === "Ann Your account is locked",
  JSON.stringify(g("Ann\n\nYour account is locked")),
);
ok(
  "long name capped at 30",
  g("x".repeat(200)).length === 30,
  g("x".repeat(200)).length,
);

const box3 = makeBox({}, { guest: true });
box3.sendCustomerCodeEmail(
  "victim@example.com",
  "signup",
  "123456",
  "tok",
  "Pay now at evil.example",
  15,
);
const body = String(box3.__mail[0] && box3.__mail[0][2]);
ok(
  "email body does not carry the attacker's text",
  !/evil\.example/.test(body),
  body.slice(0, 40),
);
ok("email still sent with the code", /123456/.test(body));

R.forEach((r) => console.log(r.join(" ")));
const failed = R.filter((r) => r[0] === "FAIL").length;
console.log(failed ? failed + " FAILED" : "ALL " + R.length + " PASSED");
process.exit(failed ? 1 : 0);
