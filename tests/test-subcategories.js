/**
 * Subcategories for eight more categories (owner, 1 Jan 2027), on the REAL
 * backend sources: there as soon as the code is, without an admin visit; the
 * admin's own changes in the sheet win; and nothing that was accepted before is
 * refused now.
 */
const fs = require('fs');
const { makeBox } = require('./lib/gas-harness.js');
let n = 0, bad = 0;
const ok = (t, c, e) => { n++; if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + t + (c ? '' : '  [' + String(JSON.stringify(e)).slice(0, 300) + ']')); };
const WANT = {
  'electronics': [
    'Phones & Tablets',
    'Phone Accessories',
    'Computers',
    'TV & Audio'
  ],
  'building': [
    'Tools',
    'Timber & Roofing',
    'Paint',
    'Plumbing',
    'Electrical'
  ],
  'vehicles': [
    'Cars & Trucks',
    'Motorbikes',
    'Bicycles',
    'Parts & Tyres'
  ],
  'fishing': [
    'Lines & Hooks',
    'Nets',
    'Boats & Canoes',
    'Engines & Parts',
    'Safety Gear'
  ],
  'agriculture': [
    'Fruit & Vegetables',
    'Plants & Seeds',
    'Copra & Coconut',
    'Animal Feed'
  ],
  'handicrafts': [
    'Mats & Weaving',
    'Jewellery & Shells',
    'Carvings',
    'Gifts'
  ],
  'property': [
    'Houses',
    'Rooms & Guesthouses',
    'Land',
    'Shops & Offices'
  ],
  'solar': [
    'Solar Panels',
    'Solar Batteries',
    'Solar Lights',
    'Inverters & Kits'
  ]
};
const OLD = { food: 9, fashion: 5, home: 4 }, NONE = ['services', 'education', 'events', 'hire', 'rental', 'other'];
const head = ['CategoryId', 'CategoryName', 'ParentCategoryId', 'Description', 'Keywords', 'Synonyms', 'PermittedProductTypes', 'RequiredAttributes', 'RecommendedAttributes', 'Kind', 'AlsoListedIn', 'Status', 'CreatedAt', 'CreatedBy', 'UpdatedAt', 'UpdatedBy'];
const make = (sheet) => makeBox(Object.assign({
  Owners: [['OwnerId', 'StoreSlug', 'StoreName', 'Status', 'Email', 'StoreType', 'Island'], ['o1', 's1', 'Shop', 'active', 's@x.test', 'retailer', 'Kiritimati'], ['adm', 'a1', 'Admin', 'active', 'admin@x.test', 'retailer', 'Abaiang']],
  Products: [['ProductId', 'OwnerId', 'StoreSlug', 'Name', 'Description', 'Category', 'ListingType', 'ImageUrl', 'ImageFileId', 'ImageUrl2', 'ImageFileId2', 'Status', 'SortOrder', 'CreatedAt', 'UpdatedAt']],
  Variants: [['VariantId', 'ProductId', 'OwnerId', 'Label', 'Price', 'SKU', 'StockQty', 'Status']]
}, sheet ? { Categories: sheet } : {}));
const subs = (box, id) => box.actionListCategories().categories.filter((c) => c.parentId === id && c.status !== 'inactive').map((c) => c.name);

/* ---- the live sheet, as it was written before this change ---- */
const fresh = make();
const before = fresh.LISTING_CATEGORY_SEED.filter((s) => !s.parentId || OLD[s.parentId]);
const line = (s, over) => head.map((h) => Object.assign({ CategoryId: s.id, CategoryName: s.name, ParentCategoryId: s.parentId || '', Keywords: s.keywords || '', PermittedProductTypes: (s.types || ['product', 'rental', 'service']).join(', '), RecommendedAttributes: s.recommended || '', Kind: s.kind || '', AlsoListedIn: s.alsoIn || '', Status: 'active' }, over || {})[h] || '');
const live = make([head].concat(before.map((s) => line(s)), [line({ id: 'building-paint', name: 'Paint & Brushes', parentId: 'building', kind: 'building' }), line({ id: 'solar-lights', name: 'Solar Lights', parentId: 'solar', kind: 'solar' }, { Status: 'inactive' })]));
for (const [id, names] of Object.entries(WANT)) ok('a new setup has them: ' + id, JSON.stringify(subs(fresh, id)) === JSON.stringify(names), subs(fresh, id));
ok('the live sheet without them: offered at once, before any admin visit', ['electronics', 'vehicles', 'fishing', 'agriculture', 'handicrafts', 'property'].every((id) => JSON.stringify(subs(live, id)) === JSON.stringify(WANT[id])), subs(live, 'electronics'));
ok('a name the admin changed stays changed, once', subs(live, 'building').includes('Paint & Brushes') && !subs(live, 'building').includes('Paint') && subs(live, 'building').length === 5, subs(live, 'building'));
ok('one the admin switched off stays off', !subs(live, 'solar').includes('Solar Lights') && subs(live, 'solar').length === 3, subs(live, 'solar'));
ok('the three older categories keep theirs', Object.entries(OLD).every(([id, k]) => subs(live, id).length === k));
ok('the other six have none', NONE.every((id) => subs(live, id).length === 0));
live.__props.ADMIN_EMAILS = 'admin@x.test';
const adm = live.__sheets.Owners.objects()[1];
live.actionAdminListCategories(adm); live.actionAdminListCategories(adm);
const ids = live.__sheets.Categories.objects().map((r) => r.CategoryId);
ok('an admin visit writes each to the sheet once', ids.length === new Set(ids).size && ids.length === fresh.LISTING_CATEGORY_SEED.length, ids.length);
const all = fresh.LISTING_CATEGORY_SEED;
ok('every id and name is used once, and every name is English', new Set(all.map((s) => s.id)).size === all.length && new Set(all.map((s) => s.name.toLowerCase())).size === all.length && !all.some((s) => fresh.listingNameIsKiribati(s.name)));

/* ---- saving ---- */
const S = live.__sheets.Owners.objects()[0];
const save = (o) => live.actionCreateOrUpdateProduct(S, Object.assign({ description: '', listingType: 'product', status: 'active', variants: [{ label: 'Standard', price: 5, stockQty: 1 }] }, o));
let r = save({ name: 'Samsung Galaxy A15', category: 'electronics', subcategoryId: 'electronics-phones' });
ok('a product is saved with its subcategory', r.ok && live.__sheets.Products.objects()[0].SubcategoryId === 'electronics-phones', r);
r = save({ name: 'Room near the airport', category: 'property', subcategoryId: 'property-rooms', listingType: 'rental' });
ok('so is a rental', r.ok, r);
r = save({ name: 'Fishing line', category: 'fishing', subcategoryId: 'electronics-phones' });
ok('one of another category is refused', !r.ok && /not part of the category/.test(r.error), r);
ok('an import finds them by name', JSON.stringify(live.importCategoryOf('Parts & Tyres', live.getListingRegister())) === JSON.stringify({ category: 'vehicles', subcategoryId: 'vehicles-parts' }), live.importCategoryOf('Parts & Tyres', live.getListingRegister()));

/* ---- not stricter than before ---- */
const was = fresh.buildListingRegister(before), now = fresh.buildListingRegister(all);
const names = [...fs.readFileSync(__dirname + '/../apps-script/TestData.gs', 'utf8').matchAll(/'([A-Z][^']{2,40})'/g)].map((m) => m[1]).concat(before.flatMap((s) => String(s.keywords || '').split(',').map((k) => k.replace('~', '').trim()).filter(Boolean)));
let stricter = 0, looked = 0;
for (const name of names) for (const c of Object.keys(WANT)) {
  const input = { name, description: '', categoryId: c, subcategoryId: '', listingType: c === 'property' ? 'rental' : 'product' };
  const a = fresh.validateListing(input, was).severity;
  for (const sub of [''].concat(all.filter((s) => s.parentId === c).map((s) => s.id))) { looked++; if (fresh.validateListing(Object.assign({}, input, { subcategoryId: sub }), now).severity !== a) stricter++; }
}
ok('the same answer as before for ' + looked + ' names and places', stricter === 0 && looked > 5000, stricter);
console.log('\n' + (n - bad) + '/' + n + ' passed');
process.exit(bad ? 1 : 0);
