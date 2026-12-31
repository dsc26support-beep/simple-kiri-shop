/**
 * POS Integration Hub END TO END in the browser: owner/integrations.html
 * against the REAL Apps Script sources. Create a connection (secret shown once)
 * -> signed push -> status becomes Connected only then -> unmapped item ->
 * match -> retry -> stock applied. Also: feature-off message, no sideways
 * scroll on a phone, no page errors. Screenshots go to SHOT_DIR if set.
 *
 * The till itself (the POS app) is a separate app on Firebase now
 * (mwakete-pos.web.app, the mwakete-pos repo); owner/pos.html only redirects to
 * it (see verify-pos-redirect.js). This hub is the other half: it syncs sales
 * from any connected till system into Mwakete stock.
 */
const crypto = require('crypto');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { makeBox } = require('./lib/gas-harness.js');
const BASE = process.env.TX_BASE || 'http://127.0.0.1:8099';
const SHOT = process.env.SHOT_DIR || '';
const R = []; const ok = (n, c, e) => R.push([c ? 'PASS' : 'FAIL', n, e === undefined ? '' : e]);
const FUT = new Date(Date.now() + 9e8).toISOString();
const box = makeBox({
  Owners: [['OwnerId', 'StoreSlug', 'StoreName', 'Email', 'Phone', 'Status', 'Island', 'StoreType'], ['own_s', 'bong', 'Bong Store', 's@x.test', '73001111', 'active', 'South Tarawa', 'retailer']],
  Sessions: [['Token', 'OwnerId', 'CreatedAt', 'ExpiresAt'], ['tok-s', 'own_s', '', FUT]],
  Products: [['ProductId', 'OwnerId', 'StoreSlug', 'Name', 'Category', 'ListingType', 'Status'], ['p1', 'own_s', 'bong', 'Rice', 'food', 'product', 'active']],
  Variants: [['VariantId', 'ProductId', 'OwnerId', 'Label', 'Price', 'SKU', 'StockQty', 'Status', 'Barcode', 'ReservedQty'],
    ['v1', 'p1', 'own_s', '10kg', 20, 'RICE10', 12, 'active', '9300001', 0], ['v2', 'p1', 'own_s', '1kg', 3, 'RICE1', 40, 'active', '', 0]],
  Orders: [['OrderId', 'OwnerId', 'Status', 'CreatedAt', 'Total']]
});
box.ContentService = { createTextOutput: (s) => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } };
const backend = (b) => { Object.keys(box.__cache).filter((k) => k.indexOf('ratelimit') === 0).forEach((k) => delete box.__cache[k]);
  try { return box.doPost({ postData: { contents: b } }).s; } catch (e) { return JSON.stringify({ ok: false, error: String(e.message || e) }); } };
const stock = (id) => Number(box.__sheets.Variants.objects().find((v) => v.VariantId === id).StockQty);
const shot = async (p, name) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${name}.png`, fullPage: true }); };

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const errors = [];
  const ctxFor = async (storage, opts) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }, opts || {}));
    await ctx.addInitScript((s) => { Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)); localStorage.setItem('skiri_cookie_consent', 'accepted'); }, storage);
    await ctx.route('**/macros/s/**', (route) => { const b = route.request().postData(); route.fulfill({ status: 200, contentType: 'application/json', body: b ? backend(b) : '{"ok":true}' }); });
    return ctx;
  };
  const open = async (ctx, url) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(url + ': ' + String(e))); p.on('dialog', (d) => d.accept()); await p.goto(BASE + '/' + url, { waitUntil: 'load' }); return p; };
  const sellerCtx = await ctxFor({ skiri_owner_token: 'tok-s', skiri_owner_profile: JSON.stringify({ storeName: 'Bong Store', storeSlug: 'bong', posHub: true }) });
  const noScroll = async (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  // ---- feature off. The till itself is now a separate app on Firebase
  // (mwakete-pos.web.app); owner/pos.html just redirects there (see
  // verify-pos-redirect.js), so only the Integrations hub is exercised here.
  let p = await open(sellerCtx, 'owner/integrations.html');
  await p.waitForSelector('#hub-off:not(.hidden)', { timeout: 8000 }).catch(() => {});
  ok('Integrations page explains when the feature is off', await p.isVisible('#hub-off') && !(await p.isVisible('#hub-main')));

  // ---- switch on. The till itself (scan, sell, offline, refunds, reports) now
  // lives in the separate Mwakete POS app (the mwakete-pos repo on Firebase),
  // which has its own tests there.
  box.__props.POS_HUB = 'on';

  // ---- online orders on a till (PosOpenOrders.gs): off at first, one switch for each till
  const pairTill = (name) => JSON.parse(backend(JSON.stringify({ action: 'pairPosTill', name, code: JSON.parse(backend(JSON.stringify({ action: 'createPosTillCode', token: 'tok-s' }))).code })));
  const counter = pairTill('Counter'); const back = pairTill('Back room');
  const isOn = (t) => box.__props['POSTILLORDERS_' + t.connectionId] === 'on';
  p = await open(sellerCtx, 'owner/integrations.html');
  const sw = (t) => p.locator(`#till-list [data-id="${t.connectionId}"] .till-orders input`);
  await sw(counter).waitFor({ timeout: 8000 });
  ok('orders are off for every linked till', !(await sw(counter).isChecked()) && !(await sw(back).isChecked()) && !isOn(counter));
  ok('the page says who will see what', /first name and phone number/.test(await p.textContent('#till-list')));
  await sw(counter).click();
  for (let i = 0; i < 20 && !isOn(counter); i++) await p.waitForTimeout(100);
  ok('switched on for that till only', isOn(counter) && !isOn(back) && await sw(counter).isChecked());
  await shot(p, 'till-orders');
  ok('no sideways scroll with the switch', await noScroll(p));
  p = await open(sellerCtx, 'owner/integrations.html');
  await sw(counter).waitFor({ timeout: 8000 });
  ok('it is still on after opening the page again', await sw(counter).isChecked() && !(await sw(back).isChecked()));
  await sw(counter).click();
  for (let i = 0; i < 20 && isOn(counter); i++) await p.waitForTimeout(100);
  ok('and off again without a question', !isOn(counter));
  backend(JSON.stringify({ action: 'removePosTill', token: 'tok-s', connectionId: back.connectionId }));
  await sw(back).click(); await p.waitForTimeout(500);
  ok('if the server says no, the switch goes back', !(await sw(back).isChecked()) && /not found/.test(await p.textContent('#till-error')));
  backend(JSON.stringify({ action: 'removePosTill', token: 'tok-s', connectionId: counter.connectionId }));

  // ---- integrations
  const v2start = stock('v2');
  p = await open(sellerCtx, 'owner/integrations.html');
  await p.waitForSelector('#hub-main:not(.hidden)', { timeout: 8000 });
  await p.click('#hub-add');
  await p.fill('#wiz-name', 'Main till'); await p.fill('#wiz-provider', 'Acme POS');
  await p.click('#wiz-create');
  await p.waitForSelector('#hub-wiz-2:not(.hidden)');
  const connId = (await p.textContent('#wiz-id')).trim(); const secret = (await p.textContent('#wiz-secret')).trim();
  ok('secret shown once in the wizard', secret.length >= 32 && /^conn_/.test(connId), connId);
  ok('Next stays disabled until the seller confirms they saved the secret', await p.isDisabled('#wiz-next'));
  await shot(p, 'hub-wizard-secret');
  await p.check('#wiz-saved'); await p.click('#wiz-next');
  ok('before any signed message the page says waiting, not connected', /Waiting/.test(await p.textContent('#wiz-wait')) && !/Connected\./.test(await p.textContent('#wiz-wait')));
  const send = (obj) => { const payload = JSON.stringify(obj); const ts = Date.now(); return JSON.parse(backend(JSON.stringify({ action: 'posPush', connectionId: connId, timestamp: ts, payload, signature: crypto.createHmac('sha256', secret).update(`${connId}.${ts}.${payload}`).digest('hex') }))); };
  ok('forged message does not connect it', send && JSON.parse(backend(JSON.stringify({ action: 'posPush', connectionId: connId, timestamp: Date.now(), payload: '{"type":"ping"}', signature: 'f'.repeat(64) }))).ok === false);
  await p.click('#wiz-check');
  await p.waitForTimeout(300);
  ok('still waiting after only a forged message', /Waiting/.test(await p.textContent('#wiz-wait')));
  ok('signed ping verifies', send({ type: 'ping' }).verified === true);
  await p.click('#wiz-check');
  await p.waitForFunction(() => /^Connected/.test(document.getElementById('wiz-wait').textContent), null, { timeout: 8000 });
  ok('Connected shown only after the signed message', true);
  await p.click('#wiz-done');
  // an unknown item arrives
  const r1 = send({ type: 'sale', id: 'T-1', occurredAt: new Date().toISOString(), lines: [{ sku: 'MYSTERY', name: 'Mystery', qty: 1, unitPrice: 5 }], payment: { method: 'cash', status: 'paid' } });
  ok('sale with an unknown item is held', r1.status === 'needs_mapping' && stock('v2') === v2start, JSON.stringify(r1));
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('.hub-map', { timeout: 8000 });
  await shot(p, 'hub-main');
  ok('the item waits in "Items to match"', /MYSTERY/i.test(await p.textContent('#hub-mappings')));
  ok('the held sale is in the activity log as needing matching', /Needs matching/.test(await p.textContent('#hub-events')));
  await p.selectOption('.hub-map select', 'v2');
  await p.click('.hub-map button');
  await p.waitForFunction(() => /Nothing to match/.test(document.getElementById('hub-mappings').textContent), null, { timeout: 8000 });
  await p.click('#hub-events [data-do="retry"]'); await p.waitForTimeout(800); if (process.env.DBG) console.log(await p.textContent('#hub-events'), await p.textContent('#hub-status'));
  await p.waitForFunction(() => !document.querySelector('#hub-events [data-do="retry"]'), null, { timeout: 8000 });
  ok('after matching and retry the stock came off', stock('v2') === v2start - 1, stock('v2'));
  ok('Integrations page has no sideways scroll on a phone', await noScroll(p));
  await shot(p, 'hub-after');
  await p.click('.hub-card [data-act="settings"]');
  await p.waitForSelector('#d-save');
  ok('settings never show the secret', !(await p.content()).includes(secret));
  await shot(p, 'hub-settings');

  ok('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  R.forEach((r) => console.log(r[0] + '  ' + r[1] + (r[2] ? '  [' + r[2] + ']' : '')));
  const bad = R.filter((r) => r[0] === 'FAIL').length;
  console.log(`\n${R.length - bad}/${R.length} passed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
