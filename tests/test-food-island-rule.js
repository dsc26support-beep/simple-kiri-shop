/**
 * Owner decision, 1 January 2027: the food rule is gone. Every store, retailer
 * or wholesaler, on every island or with none set, may list Food & Groceries,
 * and food listed before (hidden on South Tarawa until now) is shown again.
 * On the REAL backend sources (gas-harness).
 */
const fs = require('fs');
const { makeBox } = require('./lib/gas-harness.js');
let bad = 0, n = 0;
const ok = (t, c, e) => { n++; if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + t + (c ? '' : '  [' + JSON.stringify(e) + ']')); };
const shops = [['o_st', 'retailer', 'South Tarawa'], ['o_ki', 'retailer', 'Kiritimati'], ['o_none', '', ''], ['o_ab', 'retailer', 'Abaiang'], ['o_wh', 'wholesaler', 'South Tarawa']];
const box = makeBox({
  Owners: [['OwnerId', 'StoreName', 'StoreSlug', 'Status', 'StoreType', 'Island', 'Village', 'DeliveryPickPay']].concat(shops.map(([id, type, island]) => [id, id, 's-' + id, 'active', type, island, 'X', 'true'])),
  Products: [['ProductId', 'OwnerId', 'StoreSlug', 'Name', 'Description', 'Status', 'Category', 'ListingType']].concat(shops.map(([id]) => ['p_' + id, id, 's-' + id, 'Rice bag', 'Rice', 'active', 'food', 'product'])),
  Variants: [['VariantId', 'ProductId', 'OwnerId', 'Label', 'Price', 'StockQty', 'Status']].concat(shops.map(([id]) => ['v_' + id, 'p_' + id, id, 'Default', '10', '5', 'active'])),
  Featured: [['Type', 'RefId', 'SortOrder'], ['product', 'p_o_st', '1']]
});
const owner = (id) => box.__sheets.Owners.objects().find((o) => o.OwnerId === id);
const ids = (r) => (r.products || []).map((p) => p.productId);
const found = ids(box.actionSearchProducts({ q: 'rice' }));
for (const [id, type, island] of shops) {
  const who = (type || 'no type') + ', ' + (island || 'no island');
  ok(who + ': food listed before is in the search and on the store page', found.includes('p_' + id) && ids(box.actionListProducts({ storeSlug: 's-' + id })).includes('p_' + id), found);
  const r = box.actionCreateOrUpdateProduct(owner(id), { name: 'Flour 10 kg', description: 'Flour', category: 'food', listingType: 'product', price: 12, stockQty: 4, variants: [{ label: 'Standard', price: 12, stockQty: 4 }] });
  ok(who + ': may list new food', r.ok === true, r);
}
ok('a featured food item is among the tips', ids(box.actionGetTips({})).includes('p_o_st'));
const r = box.actionCreateOrder({ storeSlug: 's-o_st', customerName: 'Tia', customerPhone: '73000001', island: 'South Tarawa', village: 'Bairiki', deliveryMethod: 'pickpay', paymentMethod: 'cash', items: [{ productId: 'p_o_st', variantId: 'v_o_st', quantity: 1 }] });
ok('and it can be ordered (not "no longer available")', !/no longer available/.test(r.error || ''), r);
const pages = ['owner/products.html', 'owner/login.html', 'assets/js/owner-products.js', 'assets/js/admin.js', 'assets/js/help-content.js'].filter((f) => /retailers on South Tarawa|Groceries on any island/i.test(fs.readFileSync(__dirname + '/../' + f, 'utf8')));
ok('no page still speaks of the old rule', pages.length === 0, pages);
console.log('\n' + (n - bad) + '/' + n + ' passed');
process.exit(bad ? 1 : 0);
