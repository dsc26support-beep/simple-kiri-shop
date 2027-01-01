/**
 * Every seller page shows the moving dots from the first moment, also while the
 * sign-in is still being checked (owner, 1 Jan 2027: Orders was just white), and
 * none is left when the page is ready.
 */
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const BASE = process.env.TX_BASE || 'http://127.0.0.1:8099';
const PAGES = ['bookings','campaigns','orders','products','messages','contacts','feature','inventory-sync','inventory','invoices','sms','dashboard','integrations'];
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + n + (c || e === undefined ? '' : '  [' + JSON.stringify(e).slice(0, 300) + ']')); };
(async () => {
  const b = await chromium.launch();
  const one = async (page, w) => {
    const ctx = await b.newContext({ viewport: { width: w, height: 760 }, serviceWorkers: 'block' });
    const owner = { ownerId: 'o1', storeName: 'DSC26', storeSlug: 'dsc26', storeType: 'retailer', status: 'active', posHub: true, contactsSms: true };
    await ctx.addInitScript((o) => { localStorage.setItem('skiri_owner_token', 't'); localStorage.setItem('skiri_cookie_consent', 'true'); localStorage.setItem('skiri_owner_profile', JSON.stringify(o)); }, owner);
    let signIn, rest; const gate1 = new Promise((r) => { signIn = r; }), gate2 = new Promise((r) => { rest = r; });
    await ctx.route('**/macros/s/**', async (r) => {
      let a = ''; try { a = JSON.parse(r.request().postData()).action; } catch (e) { /* a GET */ }
      await (a === 'getOwnerProfile' ? gate1 : gate2);
      const empty = {}; ['products', 'orders', 'bookings', 'conversations', 'campaigns', 'contacts', 'categories', 'invoices', 'items', 'jobs', 'connections', 'connectors', 'featured', 'stores', 'messages', 'devices', 'templates', 'groups', 'events', 'locations', 'variants', 'documents', 'history', 'movements'].forEach((k) => { empty[k] = []; });
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(Object.assign({ ok: true, owner, total: 0, enabled: true }, empty)) }).catch(() => {});
    });
    const p = await ctx.newPage(); await p.goto(BASE + '/owner/' + page + '.html', { waitUntil: 'load' }); await p.waitForTimeout(250);
    const look = () => p.evaluate(() => { const d = [...document.querySelectorAll('main .loading-dots')].filter((e) => e.checkVisibility()).map((e) => { const r = e.getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect(); return { seen: r.top < innerHeight && r.bottom > 0 && r.width > 10, moves: getComputedStyle(e.firstElementChild).animationName !== 'none', mid: Math.round(r.left + r.width / 2 - m.left - m.width / 2), top: Math.round(r.top) }; }); return d; });
    const first = await look();
    ok(w + ' ' + page + ': moving dots while the sign-in is checked', first.some((d) => d.seen && d.moves), first);
    if (process.env.SHOTS && /orders|invoices/.test(page)) await p.screenshot({ path: process.env.SHOTS + '/load-' + page + '-' + w + '.png' });
    signIn(); await p.waitForTimeout(450);
    const then = await look();
    ok(w + ' ' + page + ': and while its content loads, in the same place', then.some((d) => d.seen && d.moves) && (page === 'dashboard' || page === 'integrations' || Math.abs(then[0].top - first[0].top) <= 2), [first[0], then[0]]);
    rest(); await p.waitForTimeout(700);
    return { ctx, p, left: (await look()).length };
  };
  for (const page of PAGES) for (const w of page === 'orders' || page === 'messages' ? [1280, 360] : [1280]) {
    const { ctx, left } = await one(page, w);
    ok(w + ' ' + page + ': none left when it is ready', left === 0, left);
    await ctx.close();
  }
  await b.close(); console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL  stopped: ' + e.message); process.exit(1); });
