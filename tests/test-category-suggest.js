/** The category and subcategory from a product's name (owner, 1 Jan 2027). Pure part; the form is in verify-category-auto.js. */
const fs = require('fs');
const A = require('../assets/js/owner-category-suggest.js');
const m = { exports: {} }; new Function('module', fs.readFileSync(__dirname + '/../apps-script/ListingRules.gs', 'utf8') + ';')(m);
const seed = m.exports.LISTING_CATEGORY_SEED, reg = m.exports.buildListingRegister(seed);
let n = 0, bad = 0; const ok = (t, c, e) => { n++; if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + t + (c ? '' : '  [' + JSON.stringify(e) + ']')); };
const s = (name, o) => { const r = A.suggest(name, o); return r.category + (r.subcategory ? '|' + r.subcategory : ''); };
const cases = { Knife: 'home|home-kitchenware', 'Kitchen knife': 'home|home-kitchenware', Socks: 'fashion', 'Flip Flop foot wear': 'fashion|fashion-shoes', 'Sunday SHoes': 'fashion|fashion-shoes', 'Sport Shoes': 'fashion|fashion-shoes', "Men's shoes": 'fashion|fashion-shoes',
  "Women's t-shirt": 'fashion|fashion-women', "Men's shorts": 'fashion|fashion-men', "Children's shirt": 'fashion|fashion-children', 'Samsung Galaxy A15 phone': 'electronics|electronics-phones', 'Phone case': 'electronics|electronics-phone-accessories',
  'Laptop 15 inch': 'electronics|electronics-computers', 'Solar light': 'solar|solar-lights', 'Solar panel 100W': 'solar|solar-panels', 'Rice cooker': 'home|home-kitchenware', 'Rice 20kg': 'food|food-rice-grains', 'Corned beef': 'food|food-canned-meat',
  'Fishing line 50 m': 'fishing|fishing-lines-hooks', 'Cast net': 'fishing|fishing-nets', 'Outboard motor 40hp': 'fishing|fishing-engines', 'Life jacket': 'fishing|fishing-safety', 'House paint 4L': 'building|building-paint', Hammer: 'building|building-tools',
  'Roofing iron': 'building|building-timber-roofing', 'Car tyres': 'vehicles|vehicles-parts', Motorbike: 'vehicles|vehicles-motorbikes', 'Pandanus mat': 'handicrafts|handicrafts-mats', 'Shell necklace': 'handicrafts|handicrafts-shells', Banana: 'agriculture|agriculture-fruit-veg',
  Cement: 'building', 'Zorblax 3000': '', '': '', 'Big red box': '' };
Object.entries(cases).forEach(([name, want]) => ok((name || '(empty)') + ' -> ' + (want || 'nothing'), s(name) === want, s(name)));
ok('a rental: only homes, rooms, land, offices', s('Room near the airport', { type: 'rental' }) === 'property|property-rooms' && s('Car', { type: 'rental' }) === '' && s('Room fan', { type: 'product' }) === 'home', [s('Room near the airport', { type: 'rental' }), s('Car', { type: 'rental' }), s('Room fan', { type: 'product' })]);
ok('a service: nothing', s('Outboard motor repair', { type: 'service' }) === '');
const shop = [{ name: 'Knife blue', category: 'fishing', subcategoryId: 'fishing-safety' }, { name: 'Old thing', category: 'other' }];
ok('how the shop filed it before comes first', s('Knife red', { products: shop }) === 'fishing|fishing-safety' && s('Old thing', { products: shop }) === '', s('Knife red', { products: shop }));
ok('a category that is not offered is not suggested', s('Knife', { allowed: (c) => c !== 'home' }) === '');
const places = Object.keys(A.WORDS).map((p) => p.split('|'));
ok('every place exists, with the subcategory under its category', places.every(([c, x]) => reg.byId[c] && (!x || (reg.byId[x] && reg.byId[x].parentId === c))), places.filter(([c, x]) => !reg.byId[c] || (x && !reg.byId[x])));
ok('every subcategory has words', seed.filter((x) => x.parentId).every((x) => A.WORDS[x.parentId + '|' + x.id]), seed.filter((x) => x.parentId && !A.WORDS[x.parentId + '|' + x.id]).map((x) => x.id));
const all = Object.entries(A.WORDS).flatMap(([p, w]) => w.split(',').map((x) => [x.trim(), p]));
const seen = {}; all.forEach(([w, p]) => { const k = A.tokens(w).join(' '); (seen[k] = seen[k] || new Set()).add(p); });
ok('no word stands in two places', Object.values(seen).every((x) => x.size === 1), Object.entries(seen).filter((x) => x[1].size > 1).map((x) => x[0]));
const refused = all.filter(([w, p]) => { const r = A.suggest(w, { type: p.startsWith('property') ? 'rental' : 'product' }); if (!r.category) return true; const v = m.exports.validateListing({ name: w, description: '', categoryId: r.category, subcategoryId: r.subcategory, listingType: p.startsWith('property') ? 'rental' : 'product', saving: true }, reg); return v.blocked || v.severity === 'medium'; });
ok('the listing checks accept each of the ' + all.length + ' suggestions', refused.length === 0, refused);
console.log('\n' + (n - bad) + '/' + n + ' passed'); process.exit(bad ? 1 : 0);
