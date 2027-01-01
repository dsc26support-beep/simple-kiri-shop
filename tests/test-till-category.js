/**
 * Products that come from a till or an import get their subcategory, a clearly
 * wrong category is corrected, and the tills ask the shop (owner, 1 Jan 2027).
 * On the REAL backend sources.
 */
const { makeBox } = require('./lib/gas-harness.js');
let n = 0, bad = 0;
const ok = (t, c, e) => { n++; if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + t + (c ? '' : '  [' + String(JSON.stringify(e)).slice(0, 400) + ']')); };
const P = ['ProductId', 'OwnerId', 'StoreSlug', 'Name', 'Description', 'Category', 'SubcategoryId', 'ListingType', 'ImageUrl', 'ImageFileId', 'ImageUrl2', 'ImageFileId2', 'Status', 'SortOrder', 'CreatedAt', 'UpdatedAt'];
const old = (id, name, cat, sub, type, owner) => P.map((h) => ({ ProductId: id, OwnerId: owner || 'o1', StoreSlug: owner === 'o2' ? 's2' : 's1', Name: name, Category: cat, SubcategoryId: sub || '', ListingType: type || 'product', Status: 'active' })[h] || '');
const box = makeBox({
  Owners: [['OwnerId', 'StoreSlug', 'StoreName', 'Status', 'Email', 'StoreType', 'Island'], ['o1', 's1', 'Shop', 'active', 's@x.test', 'retailer', 'Kiritimati'], ['o2', 's2', 'Two', 'active', 't@x.test', 'retailer', 'Abaiang']],
  Products: [P, old('p1', 'Sport Shoes', 'fashion'), old('p2', 'Socks', 'fashion'), old('p3', 'Zig', 'home', 'home-cleaning'), old('p4', 'Shoe repair', 'services', '', 'service'), old('p5', 'Matau', 'fishing'), old('p6', 'Cast net', 'fishing', '', 'product', 'o2')],
  Variants: [['VariantId', 'ProductId', 'OwnerId', 'Label', 'Price', 'SKU', 'StockQty', 'Status']].concat(['p1', 'p2', 'p3', 'p5'].map((p) => ['v_' + p, p, 'o1', 'Standard', 5, '', 3, 'active']))
});
const own = () => box.__sheets.Owners.objects()[0], row = (x) => box.__sheets.Products.objects().find((p) => p.ProductId === x || p.Name === x);
const place = (x) => { const p = row(x); return p.Category + (p.SubcategoryId ? '|' + p.SubcategoryId : ''); };
const body = (name, category, more) => Object.assign({ name, description: '', category, listingType: 'product', productType: 'single', variants: [{ label: 'Standard', price: 5, stockQty: 2, sku: '' }] }, more);
let k = 0; const till = (name, category, more) => box.actionCreateOrUpdateProduct(own(), body(name, category, Object.assign({ requestId: 'pospub-' + name.replace(/\W/g, '') + (++k) }, more)));
const ask = (x) => JSON.parse(row(x).CategoryAsk || 'null');
const round = (answers) => box.posStockRound(own(), box.posStockInput({ changes: [], rev: '', answers }), 'default', 'test');
const item = (x) => round().items.find((i) => i.name === x);

/* ---- once for what is online ---- */
box.actionListOwnerProducts(own(), {});
ok('online already: a clear name gets its subcategory, for every store', place('p1') === 'fashion|fashion-shoes' && place('p6') === 'fishing|fishing-nets', [place('p1'), place('p6')]);
ok('one that the seller chose stays, an unclear one stays empty, a service is left', place('p3') === 'home|home-cleaning' && place('p2') === 'fashion' && place('p5') === 'fishing' && !row('p4').SubcategoryId);
ok('each is in the log', box.__sheets.Audit_Log.objects().filter((a) => a.Action === 'SUBCATEGORY_FILLED').length === 2);
{ const s = box.__sheets.Products; s.getRange(2, P.indexOf('SubcategoryId') + 1).setValue(''); box.actionListOwnerProducts(own(), {}); ok('only once: taken out by the seller, it stays out', place('p1') === 'fashion', place('p1')); }

/* ---- from a till ---- */
let r = till('Sunday shoes', 'fashion');
ok('from a till: Shoes & Sandals, nothing to ask', r.ok && place('Sunday shoes') === 'fashion|fashion-shoes' && !ask('Sunday shoes') && item('Sunday shoes').categoryAsk === undefined, [r.error, place('Sunday shoes')]);
r = till('Zorblax', 'home'); ok('an unclear name: category as sent, no subcategory', r.ok && place('Zorblax') === 'home' && !ask('Zorblax'), r);
r = till('Fishing line 50 m', 'home');
ok('clearly wrong: corrected, with its subcategory', r.ok && place('Fishing line 50 m') === 'fishing|fishing-lines-hooks', [r.error, r.ok && place('Fishing line 50 m')]);
ok('and the till hears of it', JSON.stringify(item('Fishing line 50 m').categoryAsk) === '{"from":"home","to":"fishing","moved":true,"no":0,"nextAt":0}', item('Fishing line 50 m').categoryAsk);
r = till('Propeller', 'home');
ok('in doubt: stays, the till only asks', r.ok && place('Propeller') === 'home' && ask('Propeller').to === 'fishing' && ask('Propeller').moved === false, [r.error, r.ok && place('Propeller'), r.ok && ask('Propeller')]);
r = till('Car charger', 'vehicles'); ok('a word that fits the shop\'s category: theirs is as good', r.ok && place('Car charger') === 'vehicles' && !ask('Car charger'), [r.error, r.ok && ask('Car charger')]);
r = till('Shell necklace', 'fashion'); ok('so is one the checks allow there too', r.ok && row('Shell necklace').Category === 'fashion' && !ask('Shell necklace'), [r.error, r.ok && ask('Shell necklace')]);
r = box.actionCreateOrUpdateProduct(own(), body('Fishing rod', 'home', { requestId: 'page12345' }));
ok('the seller page is not corrected: the check speaks, as before', !r.ok && /looks like/.test(r.error), r);
r = box.actionCreateOrUpdateProduct(own(), body('Laptop', 'electronics', { requestId: 'page12346', subcategoryId: '' })); ok('nor filled in behind the seller\'s back', r.ok && place('Laptop') === 'electronics', r);
r = box.actionCreateOrUpdateProduct(own(), body('Zig', 'home', { productId: 'p3', requestId: 'posfix-1' })); ok('a repair from a till keeps the subcategory', r.ok && place('p3') === 'home|home-cleaning', [r.error, place('p3')]);

/* ---- the answers ---- */
const id = row('Fishing line 50 m').ProductId, day = 86400000;
const due = () => { const p = box.__sheets.Products, i = p.objects().findIndex((x) => x.ProductId === id), a = JSON.parse(p.objects()[i].CategoryAsk); a.nextAt = Date.now() - 1; p.getRange(i + 2, p.grid[0].indexOf('CategoryAsk') + 1).setValue(JSON.stringify(a)); };
const wait = () => Math.round((ask('Fishing line 50 m').nextAt - Date.now()) / day);
const waits = [];
for (let i = 0; i < 3; i++) { round([{ productId: id, answer: 'keep' }]); waits.push(wait()); round([{ productId: id, answer: 'keep' }]); due(); }
ok('Keep mine: asked again after 1 day, 3 days and 1 week; a repeat counts once', JSON.stringify(waits) === '[1,3,7]' && ask('Fishing line 50 m').no === 3, [waits, ask('Fishing line 50 m')]);
round([{ productId: id, answer: 'keep' }]);
ok('the fourth no is the last, and online the correction stays', ask('Fishing line 50 m').no === 4 && ask('Fishing line 50 m').nextAt === 0 && place('Fishing line 50 m') === 'fishing|fishing-lines-hooks', ask('Fishing line 50 m'));
round([{ productId: id, answer: 'change' }]); ok('Change it: nothing left to ask', !ask('Fishing line 50 m') && place('Fishing line 50 m') === 'fishing|fishing-lines-hooks');
round([{ productId: row('Propeller').ProductId, answer: 'change' }]); ok('Change it where it was only asked: online too, with its subcategory', place('Propeller') === 'fishing|fishing-engines' && !ask('Propeller'), place('Propeller'));
till('Dive torch', 'home'); const h = row('Dive torch').ProductId;
box.posStockRound(box.__sheets.Owners.objects()[1], box.posStockInput({ changes: [], answers: [{ productId: h, answer: 'change' }, { productId: h, answer: 'drop' }, null, 'x'] }), 'default', 'test');
ok('another store cannot answer, and nonsense is left out', !!ask('Dive torch'), ask('Dive torch'));
r = box.actionCreateOrUpdateProduct(own(), body('Torch for parties', 'events', { productId: h, requestId: 'page12348', subcategoryId: '' }));
ok('the seller puts it somewhere else online: the question is gone', !box.__sheets.Products.objects().find((p) => p.ProductId === h).CategoryAsk, [r.error, row('Dive torch')]);
const rev = round().rev; ok('nothing new: the round stays short', box.posStockRound(own(), box.posStockInput({ changes: [], rev }), 'default', 'test').unchanged === true);

/* ---- imports ---- */
const headers = ['Product name', 'Price', 'Stock', 'SKU', 'Category'], mapping = { 'Product name': 'productName', Price: 'price', Stock: 'physicalStock', SKU: 'sku', Category: 'category' };
r = box.actionPreviewInventoryImport(own(), { type: 'csv', headers, mapping, createNew: true, rows: [['Rice 20kg', 30, 4, 'R1', 'food'], ['Blue thing', 3, 4, 'B1', 'home'], ['Tuna 185g', 3, 4, 'T1', 'Other Canned Foods']] });
const got = r.ok && r.preview.newProducts.map((x) => x.subcategoryId).join();
ok('an import gets them too, only where the file gives none and the name is clear', got === 'food-rice-grains,,food-canned-other', [r.error, got]);
ok('setup knows the two new files', box.actionCheckSetup().missingFiles.every((f) => !/Category/.test(f)));
console.log('\n' + (n - bad) + '/' + n + ' passed'); process.exit(bad ? 1 : 0);
