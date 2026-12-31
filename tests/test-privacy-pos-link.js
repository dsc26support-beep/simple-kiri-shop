/** The Privacy Policy says what a POS linked to a store shares. Fails if the old, too narrow sentence comes back. */
const fs = require('fs');
const path = require('path');
const text = fs.readFileSync(path.join(__dirname, '../privacy.html'), 'utf8').replace(/<[^>]+>/g, ' ').replace(/&[lr]dquo;/g, '"').replace(/&rsquo;/g, "'").replace(/\s+/g, ' ');
let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + n); };
ok('the old sentence is gone', !/only the store name and store logo/.test(text) && !/Nothing about sales, customers or staff is sent/.test(text));
ok('stock and products are named', /share the store name and logo, the products sold online \(name, price, category and photo\) and changes in stock/.test(text));
ok('the one-way sales push is named, without customer details', /"Send in-store sales": mwakete\.com then receives the items, the amounts and the payment method of a sale, without the customer's details/.test(text));
ok('buyers are told about orders on a till, and that the seller chooses it', /may see your open order, your first name and your phone number on the shop's Mwakete POS till, if the seller has switched this on/.test(text));
ok('and what is not shown there', /do not see your email, address or note there/.test(text));
ok('the details are not kept on the device', /shown only while the order is open and are not kept on the device/.test(text));
ok('it does not say that the POS never reads orders', !/does not read your shopper account, orders or messages/.test(text) && /does not read your shopper account or messages on Mwakete\. A shop's till can show your open order with that shop, as described below/.test(text));
process.exit(fail ? 1 : 0);
