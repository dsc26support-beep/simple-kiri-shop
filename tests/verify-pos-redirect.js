/**
 * The POS now lives in its own app on Firebase (mwakete-pos.web.app, the
 * mwakete-pos repo). This repo only links out to it and redirects the old
 * in-site POS pages. A static check (no browser, no server): the entry points
 * point at the new POS, the old till pages redirect to it, and the Play TWA
 * wraps it. Run: node tests/verify-pos-redirect.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const POS = 'https://mwakete-pos.web.app';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const R = [];
const ok = (n, c, e) => R.push([c ? 'PASS' : 'FAIL', n, c ? '' : (e || '')]);
const refreshTo = (html, url) => new RegExp('http-equiv=["\']refresh["\'][^>]*url=' + url.replace(/[.]/g, '\\.')).test(html);

// 1. One place holds the POS address.
const config = read('assets/js/config.js');
ok('config.js defines MWAKETE_POS_URL = the Firebase POS', new RegExp("MWAKETE_POS_URL:\\s*'" + POS + "'").test(config), 'constant missing/!=');

// 2. The old in-site till pages redirect to the new POS.
for (const p of ['pos/index.html', 'owner/pos.html', 'owner/pos-app.html']) {
  const html = read(p);
  ok(`${p} redirects to the POS app`, refreshTo(html, POS), 'no meta-refresh to ' + POS);
  ok(`${p} no longer loads the old till scripts`, !/pos-app\.min\.js|pos-standalone\.min\.js|pos-embedded\.min\.js/.test(html));
}

// 3. The seller menu links out to the POS (external), not the old in-site page.
const nav = read('assets/js/owner-nav.js');
ok('owner-nav.js uses POS_URL for the Point of Sale item', /\[POS_URL, 'Point of Sale', 'pos', true\]/.test(nav));
ok("owner-nav.js no longer links the in-site 'pos.html' till", !/'pos\.html', 'Point of Sale'/.test(nav));
ok('owner-nav.js opens external items in a new tab', /target="_blank" rel="noopener"/.test(nav));

// 4. The two help/hub pages link out to the POS.
for (const p of ['owner/integrations.html', 'owner/inventory-help.html']) {
  const html = read(p);
  ok(`${p} links Point of Sale to the POS app`, new RegExp('href="' + POS.replace(/[.]/g, '\\.') + '"[^>]*target="_blank"').test(html));
  ok(`${p} has no old href="pos.html"`, !/href="pos\.html"/.test(html));
}

// 5. The retired standalone service worker is bumped and trimmed.
const sw = read('pos/sw.js');
ok('pos/sw.js cache bumped to v6', /mwakete-pos-v6/.test(sw));
ok('pos/sw.js no longer precaches the old till bundle', !/pos-app\.min\.js|pos-standalone\.min\.js/.test(sw));

// 6. The Play TWA wraps the new POS origin, and assetlinks moved off this site.
const strings = read('pos-twa/app/src/main/res/values/strings.xml');
ok('TWA launchUrl is the POS app', new RegExp('<string name="launchUrl">' + POS.replace(/[.]/g, '\\.') + '/</').test(strings));
ok('TWA asset statement targets the POS origin', strings.includes('site\\": \\"' + POS));
const manifest = read('pos-twa/app/src/main/AndroidManifest.xml');
ok('TWA intent-filter host is the POS origin', /android:host="mwakete-pos\.web\.app"/.test(manifest));
ok('.well-known/assetlinks.json is no longer served from this repo', !exists('.well-known/assetlinks.json'));
ok('_config.yml no longer force-includes .well-known', !/^\s*-\s*\.well-known\s*$/m.test(read('_config.yml')));

let fails = 0;
console.log('\n--- POS now lives on Firebase: links, redirects, TWA ---');
for (const [s, n, x] of R) { if (s === 'FAIL') fails++; console.log(`${s}  ${n}${x ? '  [' + x + ']' : ''}`); }
console.log(`\n${R.length - fails}/${R.length} passed`);
process.exit(fails ? 1 : 0);
