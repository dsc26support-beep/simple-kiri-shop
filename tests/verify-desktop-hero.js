/**
 * Desktop homepage hero (owner request, 17 Nov 2026).
 *
 * On a computer (>=1025px) the hero search is the page's focal point: a brand
 * band behind it, a headline above it, and a bigger, centred search bar - a
 * large-marketplace home pattern in Mwakete's OWN look. It must REUSE the same
 * #search-form wired to the same handler (routes to categories.html?q=...).
 *
 * The assertions that matter most are the ones about what must NOT change:
 *   - The PHONE homepage is untouched: no headline, no brand band on the hero,
 *     the search still fills the width and still routes the same way.
 *   - It is desktop-only: at 1024px (tablet) the headline is still hidden.
 *   - No console errors, no horizontal scroll at any width.
 */
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const BASE = 'http://127.0.0.1:8099';
const R = []; const ok = (n, c, e) => R.push([c ? 'PASS' : 'FAIL', n, e === undefined ? '' : e]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  async function open(w) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('skiri_cookie_consent', 'true'); } catch (e) {} });
    await ctx.route('**/macros/s/**', (r) => r.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ ok: true, products: [], stores: [] }) }));
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(BASE + '/index.html', { waitUntil: 'load' });
    await page.waitForSelector('#search-form');
    await page.waitForTimeout(200);
    return { ctx, page, errs };
  }

  const snap = (page) => page.evaluate(() => {
    const hero = document.querySelector('.hero');
    const heroCs = getComputedStyle(hero);
    const headline = document.querySelector('.hero-headline');
    const sub = document.querySelector('.hero-sub');
    const form = document.querySelector('#search-form');
    const box = document.querySelector('.search-box--voice').getBoundingClientRect();
    const cont = document.querySelector('.home-main .container').getBoundingClientRect();
    const input = document.getElementById('search-input');
    return {
      heroBg: heroCs.backgroundColor,
      heroImg: heroCs.backgroundImage,
      headlineDisplay: getComputedStyle(headline).display,
      // Not to be seen on phones and tablets, but there for screen readers (1 Jan 2027).
      headlineWidth: headline.getBoundingClientRect().width,
      subDisplay: getComputedStyle(sub).display,
      // the form is the SAME reused search form + handler
      sameForm: !!(form && form.id === 'search-form' && document.getElementById('search-input')),
      boxW: Math.round(box.width),
      centreOff: Math.round(Math.abs((box.left + box.right) / 2 - (cont.left + cont.right) / 2)),
      inputFontPx: parseFloat(getComputedStyle(input).fontSize),
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth
    };
  });

  async function routes(page) {
    await page.fill('#search-input', 'rice & beans');
    await page.evaluate(() => {
      const f = document.getElementById('search-form');
      if (f.requestSubmit) f.requestSubmit();
      else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    });
    await page.waitForTimeout(150);
    return page.url();
  }

  /* ---------- desktop ---------- */
  for (const w of [1280, 1440]) {
    const { ctx, page, errs } = await open(w);
    const m = await snap(page);
    ok(w + 'px: the hero headline is shown', m.headlineDisplay !== 'none' && m.headlineWidth > 200, m.headlineWidth);
    ok(w + 'px: the hero carries a brand band of its own', m.heroImg !== 'none', m.heroImg.slice(0, 40));
    ok(w + 'px: the search is prominent - wider than a phone bar', m.boxW >= 700, m.boxW + 'px');
    ok(w + 'px: the search is centred', m.centreOff < 3, m.centreOff);
    ok(w + 'px: the search text is enlarged (>16px)', m.inputFontPx > 16, m.inputFontPx + 'px');
    ok(w + 'px: it is the same reused #search-form', m.sameForm);
    ok(w + 'px: no sideways scroll', m.noOverflow);
    ok(w + 'px: no console errors', errs.length === 0, errs.join(' | '));
    const url = await routes(page);
    ok(w + 'px: submitting routes to categories.html?q=...',
      url.indexOf('categories.html?q=') !== -1 && url.indexOf(encodeURIComponent('rice & beans')) !== -1, url);
    await ctx.close();
  }

  /* ---------- tablet: desktop-only, so still no headline at 1024 ---------- */
  {
    const { ctx, page } = await open(1024);
    const m = await snap(page);
    ok('1024px: the hero headline stays out of sight (desktop only)', m.headlineWidth <= 1, m.headlineWidth);
    ok('1024px: no brand band yet (desktop only)', m.heroImg === 'none', m.heroImg.slice(0, 40));
    await ctx.close();
  }

  /* ---------- phone: left exactly as it was ---------- */
  {
    const { ctx, page, errs } = await open(390);
    const m = await snap(page);
    ok('390px: the hero headline is out of sight', m.headlineWidth <= 1, m.headlineWidth);
    ok('390px: the hero tagline is hidden', m.subDisplay === 'none', m.subDisplay);
    ok('390px: the hero has NO background of its own (unchanged)',
      m.heroBg === 'rgba(0, 0, 0, 0)' && m.heroImg === 'none', JSON.stringify({ bg: m.heroBg, img: m.heroImg }));
    ok('390px: the search still fills the width (>300px)', m.boxW > 300, m.boxW + 'px');
    ok('390px: the search text is the ordinary 16px', m.inputFontPx === 16, m.inputFontPx + 'px');
    ok('390px: no console errors', errs.length === 0, errs.join(' | '));
    const url = await routes(page);
    ok('390px: submitting still routes to categories.html?q=...',
      url.indexOf('categories.html?q=') !== -1, url);
    await ctx.close();
  }

  await browser.close();
  let f = 0;
  console.log('\n--- Desktop homepage hero ---');
  for (const [s, n, e] of R) { if (s === 'FAIL') f++; console.log(`${s}  ${n}${e !== '' ? '  [' + e + ']' : ''}`); }
  console.log(`\n${R.length - f}/${R.length} passed`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
