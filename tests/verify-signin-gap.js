/* The shopper sign-in page keeps no empty place for its hidden button (owner, 1 Jan 2027): Google stands right under the
 * email box, and "Email me a sign-in link" slides in once an email is typed. Needs a server on :8099 and Playwright. */
const { chromium } = require("playwright");
const SITE = process.env.SITE || "http://127.0.0.1:8099";
let pass = 0,
  fail = 0;
const ok = (name, c, detail) => {
  c ? pass++ : fail++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      name +
      (c ? "" : "  [" + JSON.stringify(detail) + "]"),
  );
};

(async () => {
  const b = await chromium.launch();
  const open = async (width, opts = {}) => {
    const ctx = await b.newContext({
      viewport: { width, height: 900 },
      reducedMotion: opts.still ? "reduce" : "no-preference",
    });
    const p = await ctx.newPage();
    await p.route(/^https:/, (r) => r.abort());
    await p.addInitScript((email) => {
      localStorage.setItem("skiri_cookie_consent", "true");
      if (email) localStorage.setItem("skiri_last_email", email);
      window.__cls = 0;
      new PerformanceObserver((l) =>
        l.getEntries().forEach((e) => {
          if (!e.hadRecentInput) window.__cls += e.value;
        }),
      ).observe({ type: "layout-shift", buffered: true });
    }, opts.email || "");
    await p.goto(SITE + "/customer-login.html" + (opts.query || ""));
    await p.waitForTimeout(900);
    p.cls = await p.evaluate(() => window.__cls); // before the next line, which moves things itself
    // Google's own script is not loaded here; the place of its button is what counts.
    await p.evaluate(() => {
      const g = document.getElementById("google-signin-wrap");
      g.hidden = false;
    });
    return p;
  };
  const gaps = (p) =>
    p.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      const [email, link, google, guest] = [
        "#login-email",
        "#login-submit",
        "#google-signin-wrap",
        "#guest-continue",
      ].map(r);
      return {
        closed: google.top - email.bottom,
        toLink: link.top - email.bottom,
        toGoogle: google.top - link.bottom,
        guest: guest.top - google.bottom,
        link: link.height,
      };
    });
  const near = (a, x) => Math.abs(a - x) <= 2;
  const shown = (p) =>
    p.evaluate(
      () =>
        getComputedStyle(document.getElementById("login-submit")).visibility ===
        "visible",
    );

  for (const w of [320, 390, 768, 1280]) {
    const p = await open(w);
    const g = await gaps(p);
    ok(
      w + ": Google is as close to the email box as guest is to Google",
      near(g.closed, g.guest) && g.guest > 10,
      g,
    );
    ok(w + ": the link button is hidden", !(await shown(p)), g);
    await p.fill("#login-email", "tia@example.com");
    await p.waitForTimeout(450);
    const t = await gaps(p);
    ok(
      w + ": an email is typed: the button stands between them, evenly",
      (await shown(p)) &&
        near(t.toLink, t.guest) &&
        near(t.toGoogle, t.guest) &&
        t.link === 40,
      t,
    );
    await p.keyboard.press("Tab");
    ok(
      w + ": and Tab goes to it",
      (await p.evaluate(() => document.activeElement.id)) === "login-submit",
      await p.evaluate(() => document.activeElement.id),
    );
    await p.fill("#login-email", "tia@");
    await p.waitForTimeout(450);
    const e = await gaps(p);
    ok(
      w + ": the email is not right any more: closed again",
      !(await shown(p)) && near(e.closed, g.closed),
      e,
    );
    ok(
      w + ": nothing wider than the screen",
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.context().close();
  }

  const p = await open(390);
  await p.evaluate(() => {
    document.getElementById("login-error").textContent =
      "Something went wrong. Please try again.";
  });
  const e = await p.evaluate(() => {
    const a = document.getElementById("login-error").getBoundingClientRect(),
      g = document.getElementById("google-signin-wrap").getBoundingClientRect();
    return g.top - a.bottom;
  });
  ok("an error message still has its own place above Google", e >= 8, e);
  await p.context().close();

  const back = await open(390, { email: "tia@example.com" });
  ok("signed in here before: the button is there at once", await shown(back));
  const cls = back.cls;
  ok("and the page does not jump while it loads", cls < 0.01, cls);
  await back.context().close();

  const still = await open(390, { still: true });
  await still.fill("#login-email", "tia@example.com");
  const s = await gaps(still);
  ok(
    "without movement for people who switched that off",
    (await shown(still)) && s.link === 40,
    s,
  );
  await still.context().close();

  for (const w of [390, 1280]) {
    const u = await open(w, { query: "?tab=signup" });
    const place = () =>
      u.evaluate(() => {
        const box = document
          .getElementById("signup-password-help")
          .getBoundingClientRect();
        const btn = document.querySelector("#signup-form button[type=submit]");
        return {
          form:
            document.getElementById("signup-form").getBoundingClientRect()
              .bottom - box.bottom,
          seen: getComputedStyle(btn).visibility === "visible",
          h: btn.getBoundingClientRect().height,
        };
      });
    const a = await place();
    ok(
      w + ": Create account: no empty place for its button",
      !a.seen && a.form <= 24,
      a,
    );
    await u.fill("#signup-name", "Tia");
    await u.fill("#signup-email", "tia@example.com");
    await u.fill("#signup-password", "a long password");
    await u.waitForTimeout(450);
    const f = await place();
    ok(
      w + ": filled in: the button is there",
      f.seen && f.h === 40 && f.form >= 50,
      f,
    );
    await u.context().close();
  }
  await b.close();
  console.log("\n" + pass + "/" + (pass + fail) + " passed");
  process.exit(fail ? 1 : 0);
})();
