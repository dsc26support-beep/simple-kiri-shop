/**
 * The seller-badge component: metadata, rendering, disclosure, accessibility.
 *
 * Nothing is wired into a page yet (that is a later section), so the module is
 * injected onto a page that already has helpers.js and exercised there.
 *
 * THE ASSERTIONS THAT MATTER MOST
 *
 * 1. COLOUR IS NEVER THE DIFFERENCE. A screenshot in greyscale, a
 *    forced-colours display, or a shopper who cannot separate the blue from
 *    the purple must still see four different things. So the four tiers are
 *    checked for differing SHAPE - border width, border radius, fill - and not
 *    merely differing hue.
 *
 * 2. THE PANEL STAYS ON SCREEN. A badge near the right edge of a 390px phone
 *    opening a 288px panel half off the screen is worse than one that does not
 *    open: the text is there and unreadable. Measured, not assumed.
 *
 * 3. OPENING ONE MOVES NOTHING. A panel that pushed the page down on every tap
 *    would be a layout shift on interaction, which is the same defect as one
 *    on load. A sibling's box is measured before and after.
 *
 * 4. NO BUTTON INSIDE A LINK. Product cards are a single <a>; a <button> in
 *    one is invalid and navigates instead of explaining. interactive:false is
 *    what makes card badges safe, and it is asserted to emit no button.
 */
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:8099';
const REPO = '/home/user/simple-kiri-shop/';
let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
  if (cond) { pass++; console.log('PASS  ' + name + (detail ? '  [' + detail + ']' : '')); }
  else { fail++; console.log('FAIL  ' + name + (detail ? '  [' + detail + ']' : '')); }
};

// 'unchecked' (Oct 2026): "Not yet checked" - every store Mwakete has not phoned, emailed and visited.
const ALL = ['recommended', 'top', 'verified', 'responsive', 'delivery', 'favourite', 'popular', 'new', 'unchecked'];
// A real store never has "Not yet checked" next to Verified or New, so the
// checks that show a whole row of badges use every badge but that one.
const TOGETHER = ALL.filter((id) => id !== 'unchecked');

async function open(browser, width) {
  const ctx = await browser.newContext({ viewport: { width: width || 390, height: 844 },
    bypassCSP: true }); // badges.js is added by this suite, which the page's own rules rightly refuse
  await ctx.route('**/macros/s/**', (r) => r.fulfill({ status: 200,
    contentType: 'application/json', body: JSON.stringify({ ok: true, products: [], stores: [] }) }));
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('skiri_cookie_consent', 'true'); } catch (e) {} });
  await page.goto(BASE + '/index.html', { waitUntil: 'load' });
  await page.addScriptTag({ path: REPO + 'assets/js/badges.js' });
  // A host for the rendered markup, outside the page's own layout so nothing
  // it does can be mistaken for the page's behaviour.
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'badge-host';
    host.style.padding = '16px';
    document.body.appendChild(host);
  });
  return { ctx, page };
}

const render = (page, ids, opts) => page.evaluate(([i, o]) => {
  const host = document.getElementById('badge-host');
  host.innerHTML = '<p id="sibling-above">above</p>'
    + renderSellerBadges(i, o) + '<p id="sibling-below">below</p>';
  wireSellerBadges(host);
  return host.innerHTML;
}, [ids, opts || {}]);

// Document-relative, not viewport-relative. getBoundingClientRect() alone is
// viewport-relative, and Playwright's click() auto-scrolls its target into
// view first if it isn't already visible - so a click on something below the
// fold moves the WHOLE VIEWPORT, and every getBoundingClientRect() on the page
// shifts with it, whether or not anything actually moved. Adding scrollY/X
// asks the question this file actually means to ask: did the element move ON
// THE PAGE, not did the page happen to scroll to reach the button that opens
// it. (The "panel stays on screen" checks elsewhere want viewport-relative
// coordinates on purpose and do not use this helper.)
const box = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x + window.scrollX), y: Math.round(r.y + window.scrollY),
    w: Math.round(r.width), h: Math.round(r.height) };
}, sel);

(async () => {
  const browser = require('./lib/no-google.js')(await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }));

  // ---- metadata is complete and internally consistent ---------------------
  {
    const { ctx, page } = await open(browser);
    const meta = await page.evaluate(() => ({
      order: SELLER_BADGE_ORDER,
      keys: Object.keys(SELLER_BADGES),
      entries: SELLER_BADGE_ORDER.map((id) => {
        const b = SELLER_BADGES[id] || {};
        return { id: id, label: b.label, srLabel: b.srLabel, explain: b.explain,
                 tier: b.tier, category: b.category, hasIcon: !!b.icon };
      })
    }));
    ok('the priority order is the nine badges, highest first',
      meta.order.join(',') === ALL.join(','), meta.order.join(','));
    ok('every ordered id has metadata and vice versa',
      meta.keys.slice().sort().join(',') === ALL.slice().sort().join(','), meta.keys.join(','));
    meta.entries.forEach((e) => {
      ok(e.id + ': has a text label, a sentence and an icon',
        !!e.label && !!e.explain && e.explain.length > 20 && e.hasIcon,
        JSON.stringify(e.label));
      // The short label loses the noun, so someone listening rather than
      // looking needs the full one - they have no surrounding layout to tell
      // them "New" describes the seller and not the product.
      ok(e.id + ': and a fuller name for screen readers',
        !!e.srLabel && e.srLabel.length >= e.label.length,
        e.label + ' -> ' + e.srLabel);
    });

    const shown = {
      recommended: 'Recommended', top: 'Top', verified: 'Verified',
      responsive: 'Responsive', delivery: 'Delivery', favourite: 'Favourite',
      popular: 'Popular', new: 'New', unchecked: 'Not yet checked'
    };
    const heard = {
      recommended: 'Mwakete Recommended', top: 'Top Seller', verified: 'Verified Seller',
      responsive: 'Responsive Seller', delivery: 'Reliable Delivery',
      favourite: 'Customer Favourite', popular: 'Popular Seller', new: 'New Store, checked by Mwakete',
      unchecked: 'Store not yet checked by Mwakete'
    };
    Object.keys(shown).forEach((id) => {
      const e = meta.entries.filter((x) => x.id === id)[0];
      ok(id + ': reads "' + shown[id] + '"', e.label === shown[id], e.label);
      ok(id + ': and is announced as "' + heard[id] + '"', e.srLabel === heard[id], e.srLabel);
    });
    // The wording is contractual - these sentences were specified.
    const want = {
      verified: 'Store verified by Mwakete.',
      top: 'Consistently strong seller performance on Mwakete.',
      recommended: 'Recommended by Mwakete based on seller performance and customer experience.',
      responsive: 'Usually responds quickly to customer messages.',
      delivery: 'Strong record of successful fulfilment.',
      favourite: 'Popular with returning and satisfied customers.',
      popular: 'Currently receiving strong customer interest.',
      new: 'Checked by Mwakete: phoned, emailed and visited. Becomes Verified once customers rate it well.',
      unchecked: 'Mwakete has not yet phoned, emailed and visited this store. Take extra care before paying.'
    };
    const byId = {};
    meta.entries.forEach((e) => { byId[e.id] = e; });
    Object.keys(want).forEach((id) => {
      ok(id + ': the explanation is the agreed wording', byId[id].explain === want[id], byId[id].explain);
    });
    // "Not yet checked" is the exception: it sits on a row of its own on cards.
    ok('every visible label is a single word, so a card chip never wraps (bar "Not yet checked", on its own row)',
      meta.entries.every((e) => e.id === 'unchecked' || e.label.indexOf(' ') === -1),
      meta.entries.map((e) => e.label).join(' | '));
    await ctx.close();
  }

  // ---- sorting and unknown ids --------------------------------------------
  {
    const { ctx, page } = await open(browser);
    const r = await page.evaluate(() => ({
      reordered: sortSellerBadges(['new', 'verified', 'recommended']),
      unknown: sortSellerBadges(['verified', 'paid-placement', '', null, 'top']),
      dupes: sortSellerBadges(['top', 'top', 'top']),
      notArray: sortSellerBadges('top'),
      empty: sortSellerBadges([]),
      renderUnknown: renderSellerBadges(['definitely-not-a-badge'], {})
    }));
    ok('badges come back in priority order, not the order given',
      r.reordered.join(',') === 'recommended,verified,new', r.reordered.join(','));
    // Priority order, so 'top' leads - not the order they were passed in.
    ok('an id this build does not know is dropped, not rendered raw',
      r.unknown.join(',') === 'top,verified', r.unknown.join(','));
    ok('duplicates collapse', r.dupes.join(',') === 'top');
    ok('a non-array is not a crash', Array.isArray(r.notArray) && r.notArray.length === 0);
    ok('no badges renders nothing at all, not an empty container',
      r.empty.length === 0 && r.renderUnknown === '', JSON.stringify(r.renderUnknown));
    await ctx.close();
  }

  // ---- every badge keeps its text at both sizes ---------------------------
  for (const size of ['chip', 'detail']) {
    const { ctx, page } = await open(browser, 1280);
    await render(page, TOGETHER, { size: size, interactive: false });
    const texts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.seller-badge-label')).map((e) => e.textContent.trim()));
    // Only Verified shows a word (owner decision); every other badge is
    // icon-only (iconOnly in badges.js) and renders no .seller-badge-label.
    ok(size + ': only Verified shows its word',
      texts.length === 1 && texts[0] === 'Verified', texts.join(' | '));
    ok(size + ': every other badge shows its icon and no word',
      await page.evaluate(() => ['recommended', 'top', 'responsive', 'delivery', 'favourite', 'popular', 'new'].every((id) => {
        const el = document.querySelector('.seller-badge--' + id);
        return !!el && !el.querySelector('.seller-badge-label')
          && !!el.querySelector('svg, .seller-badge-emoji')
          && el.classList.contains('seller-badge--iconic');
      })));
    // The word is gone from the screen, NOT from the accessible name. Someone
    // listening to a list of products hears exactly what they heard before.
    ok(size + ': icon-only badges are still announced by full name',
      await page.evaluate(() => [['new', 'New Store, checked by Mwakete'], ['top', 'Top Seller'], ['recommended', 'Mwakete Recommended']].every(([id, name]) => {
        const el = document.querySelector('.seller-badge--' + id);
        const sr = el && el.querySelector('.sr-only');
        return !!sr && sr.textContent.trim() === name;
      })));
    const visible = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.seller-badge-label'))
        .every((e) => e.getBoundingClientRect().width > 10));
    ok(size + ': and none of them is collapsed to nothing', visible);
    ok(size + ': every icon is hidden from screen readers, so the label is the name',
      await page.evaluate(() => Array.from(document.querySelectorAll('.seller-badge svg, .seller-badge-emoji'))
        .every((e) => e.getAttribute('aria-hidden') === 'true')));
    await ctx.close();
  }

  // ---- what is READ vs what is HEARD --------------------------------------
  //
  // Not a textContent check: that would include the visually-hidden half and
  // pass whatever the markup did. This removes aria-hidden subtrees the way
  // assistive tech does, and cross-checks the interactive form against the
  // browser's own accessibility tree.
  {
    const { ctx, page } = await open(browser, 1280);
    await render(page, ALL, { size: 'chip', interactive: false });
    const rows = await page.evaluate(() => {
      const exposed = (el) => {
        let out = '';
        el.childNodes.forEach((n) => {
          if (n.nodeType === 3) { out += n.textContent; return; }
          if (n.nodeType !== 1) return;
          if (n.getAttribute('aria-hidden') === 'true') return;   // as AT does
          out += exposed(n);
        });
        return out.replace(/\s+/g, ' ').trim();
      };
      return Array.from(document.querySelectorAll('.seller-badge')).map((e) => ({
        reads: (e.querySelector('.seller-badge-label') || {}).textContent,
        hears: exposed(e)
      }));
    });
    // `reads` is null for every badge but Verified: they have no visible word. What it is announced as
    // is unchanged, which is the half that matters.
    const want = [
      [null, 'Mwakete Recommended'], [null, 'Top Seller'],
      ['Verified', 'Verified Seller'], [null, 'Responsive Seller'],
      [null, 'Reliable Delivery'], [null, 'Customer Favourite'],
      [null, 'Popular Seller'], [null, 'New Store, checked by Mwakete'], ['Not yet checked', 'Store not yet checked by Mwakete']
    ];
    want.forEach(([reads, hears], i) => {
      const label = reads === null ? 'nothing (icon only)' : '"' + reads + '"';
      const got = rows[i] ? (rows[i].reads === undefined ? null : rows[i].reads) : undefined;
      ok('a card badge reads ' + label + ' and is announced "' + hears + '"',
        rows[i] && got === reads && rows[i].hears === hears,
        rows[i] ? got + ' / ' + rows[i].hears : 'missing');
    });
    ok('the short label itself is never announced twice',
      rows.every((r) => !r.reads || r.hears.indexOf(r.reads + r.reads) === -1));
    await ctx.close();
  }

  {
    // The tappable form, through the browser's real accessible-name computation
    // rather than through the markup.
    const { ctx, page } = await open(browser, 1280);
    await render(page, ALL, { size: 'detail' });
    const cdp = await ctx.newCDPSession(page); // page.accessibility left Playwright
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    const names = nodes.filter((n) => !n.ignored && n.role && n.role.value === 'button' && n.name && n.name.value).map((n) => n.name.value);
    const badgeNames = names.filter((n) => /Seller|Recommended|Delivery|Favourite|Mwakete/.test(n));
    ok('every tappable badge has the FULL name as its accessible name',
      badgeNames.join(' | ') === 'Mwakete Recommended | Top Seller | Verified Seller | '
        + 'Responsive Seller | Reliable Delivery | Customer Favourite | Popular Seller | New Store, checked by Mwakete | Store not yet checked by Mwakete',
      badgeNames.join(' | '));
    await ctx.close();
  }

  // ---- shape, not colour --------------------------------------------------
  {
    const { ctx, page } = await open(browser, 1280);
    await render(page, ['recommended', 'verified', 'top', 'popular'], { size: 'detail', interactive: false });
    const styles = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.seller-badge')).map((e) => {
        const cs = getComputedStyle(e);
        return {
          cls: e.className,
          radius: cs.borderTopLeftRadius,
          width: cs.borderTopWidth,
          left: cs.borderLeftWidth,
          bg: cs.backgroundColor,
          weight: cs.fontWeight
        };
      }));
    // Looked up by class, never by position: renderSellerBadges re-sorts into
    // priority order, so the array does not come back in the order passed in.
    const pick = (c) => styles.filter((s) => s.cls.indexOf('seller-badge--' + c) !== -1)[0];
    const rec = pick('recommended'), ver = pick('verified'),
          top = pick('top'), pop = pick('popular');
    // No outlines on any customer surface any more, so the four tiers are told
    // apart by FILL x RADIUS x WEIGHT instead of by border width. The
    // assertions below are the same guarantee restated against that grid, and
    // the greyscale check underneath them is unchanged and is the real one.
    ok('no badge carries a resting outline',
      styles.every((s2) => parseFloat(s2.width) === 0 && parseFloat(s2.left) === 0),
      styles.map((s2) => s2.width + '/' + s2.left).join(' '));
    ok('all four tiers carry a fill, and all four differ',
      new Set(styles.map((s2) => s2.bg)).size === 4 &&
      styles.every((s2) => s2.bg !== 'rgba(0, 0, 0, 0)'),
      JSON.stringify(styles.map((s2) => s2.bg)));
    ok('Recommended is bolder than a plain chip', Number(rec.weight) > Number(pop.weight),
      rec.weight + ' vs ' + pop.weight);
    ok('Top is bolder than a plain chip too, which is what separates the two pills',
      Number(top.weight) > Number(pop.weight), top.weight + ' vs ' + pop.weight);
    ok('Recommended and Verified are square; the others are pills',
      parseFloat(rec.radius) < 10 && parseFloat(ver.radius) < 10 && parseFloat(pop.radius) > 10,
      JSON.stringify([rec.radius, ver.radius, pop.radius]));
    ok('Verified is the square one that is NOT bold, which is what separates the two squares',
      Number(ver.weight) < Number(rec.weight) && parseFloat(ver.radius) < 10,
      ver.weight + ' / ' + ver.radius);

    // THE ASSERTION THIS WHOLE BLOCK EXISTS FOR. Take the hue away entirely -
    // reduce each fill to its perceived lightness - and the four must still be
    // four different things.
    const grey = (rgb) => {
      const m = (rgb || '').match(/\d+/g) || [0, 0, 0];
      return Math.round(0.2126 * +m[0] + 0.7152 * +m[1] + 0.0722 * +m[2]);
    };
    const shapes = styles.map((s2) => s2.radius + '/' + s2.weight + '/' + grey(s2.bg));
    ok('so the four treatments differ without reference to any colour',
      new Set(shapes).size === 4, shapes.join('  '));
    // ...and belt and braces: even with the fills thrown away completely, the
    // radius x weight grid alone is still four distinct combinations, so a
    // shopper who cannot separate ANY of the greys is not left guessing.
    const noFill = styles.map((s2) => s2.radius + '/' + s2.weight);
    ok('and they still differ with the fills thrown away as well',
      new Set(noFill).size === 4, noFill.join('  '));
    await ctx.close();
  }

  // ---- overflow -----------------------------------------------------------
  {
    const { ctx, page } = await open(browser);
    await render(page, TOGETHER, { size: 'chip', max: 2, interactive: false });
    const r = await page.evaluate(() => ({
      shown: Array.from(document.querySelectorAll('.seller-badge:not(.seller-badge--more) .sr-only'))
        .map((e) => e.textContent.trim()),
      more: (document.querySelector('.seller-badge--more') || {}).textContent,
      moreAria: (document.querySelector('.seller-badge--more') || {}).getAttribute
        ? document.querySelector('.seller-badge--more').getAttribute('aria-label') : null
    }));
    ok('a capped row shows the two HIGHEST-priority badges, not the first two given',
      r.shown.join(' | ') === 'Mwakete Recommended | Top Seller', r.shown.join(' | '));
    ok('the rest collapse into one counter', (r.more || '').trim() === '+6', r.more);
    ok('and a screen reader hears what is behind it, not just "+6"',
      /6 more seller badges: Verified Seller, Responsive Seller/.test(r.moreAria || ''), r.moreAria);
    ok('the counter names the FULL versions, which is what someone listening needs',
      /Reliable Delivery, Customer Favourite, Popular Seller, New Store, checked by Mwakete/.test(r.moreAria || ''),
      r.moreAria);
    await ctx.close();
  }

  // ---- interactive:false is safe to put inside a link ---------------------
  {
    const { ctx, page } = await open(browser);
    await render(page, ALL, { size: 'chip', max: 3, interactive: false });
    const r = await page.evaluate(() => ({
      buttons: document.querySelectorAll('#badge-host button').length,
      pops: document.querySelectorAll('#badge-host .info-pop').length,
      group: (document.querySelector('.seller-badges') || {}).getAttribute
        ? document.querySelector('.seller-badges').getAttribute('aria-label') : null
    }));
    ok('a card row emits NO button - a button inside an <a> navigates instead of explaining',
      r.buttons === 0, String(r.buttons));
    ok('and no orphan popovers with it', r.pops === 0, String(r.pops));
    ok('the row is announced as a group', r.group === 'Seller badges', r.group);
    await ctx.close();
  }

  // ---- the disclosure -----------------------------------------------------
  {
    const { ctx, page } = await open(browser);
    await render(page, ['recommended', 'verified'], { size: 'detail' });

    const wiring = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button.seller-badge')).map((b) => {
        const pop = document.getElementById(b.getAttribute('aria-controls'));
        return { expanded: b.getAttribute('aria-expanded'), hasPop: !!pop,
                 hidden: pop ? pop.hidden : null, text: pop ? pop.textContent : '' };
      }));
    ok('each badge is a button pointing at a real panel', wiring.length === 2
      && wiring.every((w) => w.hasPop), JSON.stringify(wiring));
    ok('shut to begin with, and said to be shut',
      wiring.every((w) => w.hidden === true && w.expanded === 'false'));
    ok('and the panel holds that badge\'s own sentence',
      wiring[0].text === 'Recommended by Mwakete based on seller performance and customer experience.',
      wiring[0].text);

    const before = await box(page, '#sibling-below');
    await page.click('button.seller-badge >> nth=0');
    await page.waitForTimeout(150);
    const after = await box(page, '#sibling-below');
    ok('tapping it opens the panel',
      await page.locator('.seller-badge-pop >> nth=0').isVisible());
    ok('and says so', (await page.getAttribute('button.seller-badge >> nth=0', 'aria-expanded')) === 'true');
    ok('opening it moves NOTHING on the page',
      before && after && before.y === after.y, JSON.stringify([before, after]));

    // Two panels overlapping at 390px is unreadable.
    await page.click('button.seller-badge >> nth=1');
    await page.waitForTimeout(150);
    const openCount = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.seller-badge-pop')).filter((p) => !p.hidden).length);
    ok('opening a second one shuts the first', openCount === 1, String(openCount));

    await page.click('#sibling-above');
    await page.waitForTimeout(150);
    ok('tapping anywhere else shuts it',
      await page.evaluate(() => Array.from(document.querySelectorAll('.seller-badge-pop'))
        .every((p) => p.hidden)));
    await ctx.close();
  }

  // ---- keyboard -----------------------------------------------------------
  {
    const { ctx, page } = await open(browser);
    await render(page, ['top', 'new'], { size: 'detail' });
    await page.focus('button.seller-badge >> nth=0');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    ok('Enter opens it', await page.locator('.seller-badge-pop >> nth=0').isVisible());

    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    ok('Escape shuts it', await page.locator('.seller-badge-pop >> nth=0').isHidden());
    ok('and focus comes back to the badge rather than being stranded',
      await page.evaluate(() => document.activeElement
        && document.activeElement.classList.contains('seller-badge')));

    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    ok('Space opens it too', await page.locator('.seller-badge-pop >> nth=0').isVisible());
    await ctx.close();
  }

  // ---- the panel stays on screen -----------------------------------------
  for (const w of [390, 768]) {
    const { ctx, page } = await open(browser, w);
    // Eight detail badges wrap across several rows, so some sit hard against
    // the left edge and some against the right - both cases in one pass.
    await render(page, ALL, { size: 'detail' });
    const n = await page.evaluate(() => document.querySelectorAll('button.seller-badge').length);
    let worst = null;
    for (let i = 0; i < n; i++) {
      // Escape first. An open panel overlaps the badge beside it, so a tap
      // there lands on the panel and dismisses it - correct behaviour for a
      // popover, and the reason a real shopper's second tap opens rather than
      // swaps. The test has to dismiss deliberately or it just fights that.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(40);
      await page.click(`button.seller-badge >> nth=${i}`);
      await page.waitForTimeout(60);
      const r = await page.evaluate(() => {
        const p = Array.from(document.querySelectorAll('.seller-badge-pop')).find((x) => !x.hidden);
        if (!p) return null;
        const b = p.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right), vw: window.innerWidth };
      });
      if (!r) continue;
      if (r.left < 0 || r.right > r.vw) worst = r;
    }
    ok(w + 'px: every badge\'s panel opens fully on screen', worst === null, JSON.stringify(worst));
    await ctx.close();
  }

  // ---- the row wraps instead of overflowing -------------------------------
  {
    const { ctx, page } = await open(browser, 390);
    await render(page, ALL, { size: 'chip', interactive: false });
    const r = await page.evaluate(() => ({
      docWidth: document.documentElement.scrollWidth,
      vw: window.innerWidth,
      rows: new Set(Array.from(document.querySelectorAll('.seller-badge'))
        .map((e) => Math.round(e.getBoundingClientRect().top))).size,
      widest: Math.max.apply(null, Array.from(document.querySelectorAll('.seller-badge'))
        .map((e) => Math.round(e.getBoundingClientRect().width)))
    }));
    ok('at 390px eight chips wrap onto several rows', r.rows > 1, String(r.rows));
    ok('and the page does not scroll sideways because of them',
      r.docWidth <= r.vw + 1, r.docWidth + ' vs ' + r.vw);
    ok('no single badge is wider than the screen', r.widest < r.vw, String(r.widest));
    await ctx.close();
  }

  // ---- the legend ---------------------------------------------------------
  {
    const { ctx, page } = await open(browser, 390);
    await page.evaluate(() => {
      document.getElementById('badge-host').innerHTML = renderBadgeLegend();
    });
    const r = await page.evaluate(() => ({
      // The seller-badge list; the Delivery list below it (Oct 2026) is checked on its own.
      terms: document.querySelectorAll('.badge-legend:not(.badge-legend--delivery) dt').length,
      defs: Array.from(document.querySelectorAll('.badge-legend:not(.badge-legend--delivery) dd')).map((e) => e.textContent.trim()),
      delivery: Array.from(document.querySelectorAll('.badge-legend--delivery .badge-legend-row')).map((r) => r.querySelector('dt').textContent.trim() + ': ' + r.querySelector('dd').textContent.trim()),
      deliveryIcons: document.querySelectorAll('.badge-legend--delivery dt .delivery-icon svg').length,
      buttons: document.querySelectorAll('.badge-legend button').length,
      names: Array.from(document.querySelectorAll('.badge-legend dt .seller-badge-label')).map((e) => e.textContent.trim()),
      overflow: document.documentElement.scrollWidth <= window.innerWidth + 1
    }));
    ok('the legend explains all nine', r.terms === 9 && r.defs.length === 9, String(r.terms));
    ok('and names every badge in full, New included', r.names.join(',') ===
      'Mwakete Recommended,Top Seller,Verified Seller,Responsive Seller,Reliable Delivery,Customer Favourite,Popular Seller,New Store, checked by Mwakete,Store not yet checked by Mwakete', r.names.join(','));
    ok('each with its own sentence', r.defs.every((d) => d.length > 20) && new Set(r.defs).size === 9);
    ok('Delivery: truck, ship, air cargo, Pick & Pay and the green icon, each with its icon and a short line',
      r.delivery.join(' | ') === "Truck: Delivered by truck on the store's island. | Ship: Sent by ship to other islands. | Air cargo: Sent by plane to other islands. | Pick & Pay: Collect from the store and pay there. Always free. | Green icon: That delivery is free."
      && r.deliveryIcons === 5, r.delivery.join(' | '));
    ok('and no popovers in it - the panel IS the explanation', r.buttons === 0, String(r.buttons));
    ok('it fits a 390px screen', r.overflow);
    await ctx.close();
  }

  // ---- nothing breaks on the page it was injected into --------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/macros/s/**', (r) => r.fulfill({ status: 200,
      contentType: 'application/json', body: JSON.stringify({ ok: true, products: [], stores: [] }) }));
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.addInitScript(() => { try { localStorage.setItem('skiri_cookie_consent', 'true'); } catch (e) {} });
    await page.goto(BASE + '/customer-login.html', { waitUntil: 'load' });
    await page.waitForTimeout(900);
    ok('customer-login still loads with no JS errors with the shared info pop in helpers',
      errs.length === 0, errs.join(' | '));
    // Its shared-device info dot was removed with the box (owner request,
    // Oct 2026); wireInfoPop is still exercised by the seller badges above.
    await ctx.close();
  }

  await browser.close();

  // ---- read from the source: things a runtime test cannot see -------------
  const css = fs.readFileSync(REPO + 'assets/css/styles.css', 'utf8');
  ok('there is a forced-colours block, so high contrast keeps the shape differences',
    /@media \(forced-colors: active\)[\s\S]{0,1200}seller-badge--ribbon/.test(css));
  ok('and a reduced-motion block',
    /@media \(prefers-reduced-motion: reduce\)[\s\S]{0,200}\.seller-badge \{\s*transition: none/.test(css));
  // Importance must not be carried by movement.
  const badgeCss = css.slice(css.indexOf('.seller-badges {'), css.indexOf('---- Legal pages'));
  ok('no badge animates - nothing in this set communicates by movement',
    !/animation:/.test(badgeCss) && !/@keyframes/.test(badgeCss));
  ok('the only transition is on colour', (badgeCss.match(/transition:/g) || []).length === 2
    && /transition: background-color .12s ease, box-shadow .12s ease/.test(badgeCss));

  const js = fs.readFileSync(REPO + 'assets/js/badges.js', 'utf8');
  ok('no badge loads an image or an icon font - the icons are inline',
    !/<img/.test(js) && !/url\(/.test(js) && !/\.svg["']/.test(js));
  ok('labels and explanations go through escapeHtml',
    (js.match(/escapeHtml\((fullNames \? b\.srLabel : )?b\.label\)/g) || []).length >= 1
    && (js.match(/escapeHtml\(b\.explain\)/g) || []).length >= 1);

  // The component must not have quietly re-introduced the duplicate it replaced.
  const login = fs.readFileSync(REPO + 'assets/js/customer-login.js', 'utf8');
  const helpers = fs.readFileSync(REPO + 'assets/js/helpers.js', 'utf8');
  ok('wireInfoPop exists in exactly one place',
    /function wireInfoPop/.test(helpers) && !/function wireInfoPop/.test(login));
  ok('and so does closeAllInfoPops',
    /function closeAllInfoPops/.test(helpers) && !/function closeAllInfoPops/.test(login));

  ok('the new module is precached, or returning visitors get old markup',
    /assets\/js\/badges\.min\.js/.test(fs.readFileSync(REPO + 'sw.js', 'utf8')));

  console.log('\n' + pass + '/' + (pass + fail) + ' passed');
  process.exit(fail ? 1 : 0);
})();
