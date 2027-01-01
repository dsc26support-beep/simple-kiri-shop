/**
 * The category and subcategory fill themselves in from the name (owner, 1 Jan
 * 2027), on the seller's real form and the REAL backend sources.
 */
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { makePosBackend } = require("./lib/pos-live-backend.js");
const BASE = process.env.TX_BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + n + (c || e === undefined ? '' : '  [' + JSON.stringify(e).slice(0, 300) + ']')); };
(async () => {
  const be = makePosBackend();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, serviceWorkers: 'block' });
  await be.attach(ctx);
  await ctx.addInitScript(() => { localStorage.setItem('skiri_owner_token', 'tok-owner-a'); localStorage.setItem('skiri_owner_profile', '{"storeName":"Teraina Store","storeSlug":"a"}'); localStorage.setItem('skiri_cookie_consent', 'accepted'); });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  const add = async () => { await p.goto(BASE + '/owner/products.html'); await p.locator('.owner-product-row').first().waitFor(); await p.click('#add-product-btn'); await p.waitForTimeout(300); };
  const now = () => p.evaluate(() => [document.getElementById('product-category').value, document.getElementById('product-subcategory').value, !document.getElementById('category-auto-note').hidden].join(' '));
  const type = async (s) => { await p.fill('#product-name', s); await p.waitForTimeout(700); return now(); };

  await add();
  ok('an empty form has no category', (await now()) === '  false', await now());
  ok('Knife: Home & Living, Kitchenware, with a line that says so', (await type('Knife')) === 'home home-kitchenware true', await now());
  ok('the line', /^Filled in from the name/.test(await p.textContent('#category-auto-note')) && await p.isVisible('#category-auto-note'));
  ok('writing on changes both', (await type('Knife sandals')) === 'fashion fashion-shoes true', await now());
  ok('a name that says nothing empties them again', (await type('Zorblax')) === '  false', await now());
  await type('Solar light');
  await p.selectOption('#product-listing-type', 'product'); await p.waitForTimeout(200);
  ok('choosing Product keeps them', (await now()) === 'solar solar-lights true', await now());
  await p.selectOption('#product-listing-type', 'service'); await p.waitForTimeout(200);
  ok('a service is not guessed', (await now()) === '  false', await now());
  await p.selectOption('#product-listing-type', 'product'); await p.waitForTimeout(200);
  await p.selectOption('#product-category', 'home');
  ok('the seller chooses another: that stays, whatever is written', (await type('Fishing line')).startsWith('home ') && !(await p.isVisible('#category-auto-note')), await now());

  await add(); await p.fill('#product-name', 'Cast net'); await p.locator('#product-name').blur();
  ok('leaving the name fills them at once', (await now()) === 'fishing fishing-nets true', await now());
  await p.selectOption('#product-subcategory', ''); await type('Cast net large');
  ok('no subcategory on purpose: stays empty', (await now()) === 'fishing  false', await now());

  await add(); await p.selectOption('#product-listing-type', 'product'); await type('Hammer');
  await p.evaluate(() => document.querySelectorAll('.pf-step').forEach((s) => { s.hidden = false; }));
  const price = p.locator('#single-price'); if (await price.count()) { await price.fill('12'); if (await p.isVisible('#single-nocode')) await p.check('#single-nocode'); } else await p.locator('.variant-price').first().fill('12');
  await p.evaluate(() => onSaveProduct(null)); await p.waitForTimeout(1500);
  const saved = be.box.__sheets.Products.objects().find((x) => x.Name === 'Hammer');
  ok('saved like that', saved && saved.Category === 'building' && saved.SubcategoryId === 'building-tools', saved || (await p.textContent('#product-form-section')).slice(0, 400));

  await p.goto(BASE + '/owner/products.html'); await p.locator('.owner-product-row').first().waitFor();
  const before = be.box.__sheets.Products.objects()[0];
  await p.locator('.owner-product-row[data-product-id="' + before.ProductId + '"] [data-action="edit"]').click(); await p.waitForTimeout(300);
  const had = await now(); await type('Outboard motor');
  ok('an existing product keeps its category when renamed', (await now()) === had && had.trim() !== 'false', [had, await now()]);
  ok('no page errors', !errors.length, errors);
  console.log('\n' + pass + '/' + (pass + fail) + ' passed'); await browser.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL  stopped: ' + e.message); process.exit(1); });
