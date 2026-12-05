/**
 * Store expiry (owner decision, Dec 2026) on the REAL backend (gas-harness):
 *  - the 21-day clock runs only while a store is untouched (no check ticked) and
 *    active; the deadline is max(CreatedAt, launch) + 21 days, so existing stores
 *    get a fresh 21 days at launch and are never deleted on the first run;
 *  - the daily sweep warns the seller at ~7 and ~1 days left (once each) and
 *    soft-deletes at the deadline (Status -> 'expired', data kept);
 *  - it never touches a store that has any check, an exemption, an extension, or
 *    a non-active status, and re-runs are idempotent;
 *  - an admin can Extend or Exempt, which also restores an already-expired store.
 */
const { makeBox } = require('./lib/gas-harness.js');
const R = []; const ok = (n, c, e) => R.push([c ? 'PASS' : 'FAIL', n, e === undefined ? '' : e]);
const J = (x) => JSON.stringify(x).slice(0, 200);
const DAY = 86400000;
const iso = (days) => new Date(Date.now() + days * DAY).toISOString();

const oHead = ['OwnerId', 'StoreName', 'StoreSlug', 'Email', 'Phone', 'Status', 'CreatedAt',
  'CheckCall', 'CheckEmail', 'CheckVisit', 'CheckMessenger',
  'ExpiryExtendUntil', 'ExpiryExempt', 'ExpiryWarn1Sent', 'ExpiryWarn2Sent', 'ExpiredAt', 'Visits', 'DeliveryPickPay'];
function store(id, over) {
  const base = {
    OwnerId: id, StoreName: id, StoreSlug: id, Email: id + '@x.test', Phone: '730', Status: 'active',
    CreatedAt: iso(-100), CheckCall: '', CheckEmail: '', CheckVisit: '', CheckMessenger: '',
    ExpiryExtendUntil: '', ExpiryExempt: '', ExpiryWarn1Sent: '', ExpiryWarn2Sent: '', ExpiredAt: '', Visits: 0, DeliveryPickPay: 'true'
  };
  Object.assign(base, over || {});
  return oHead.map((h) => (base[h] === undefined ? '' : base[h]));
}
const admRow = store('adm', { Email: 'boss@mwakete.com', StoreName: 'Admin', StoreSlug: 'mwakete-admin' });

function mk(extra, launch) {
  const b = makeBox({
    Owners: [oHead, admRow].concat(extra),
    Products: [['ProductId', 'OwnerId', 'StoreSlug', 'Name', 'Description', 'Category', 'ListingType', 'Status', 'Views']],
    Variants: [['VariantId', 'ProductId', 'OwnerId', 'Label', 'Price', 'StockQty', 'Status']],
    Reviews: [['ReviewId', 'ProductId', 'OwnerId', 'CustomerId', 'CustomerName', 'Rating', 'Comment', 'Status', 'CreatedAt']],
    Orders: [['OrderId', 'OwnerId', 'StoreSlug', 'CustomerEmail', 'Status', 'CreatedAt', 'Total']],
    Conversations: [['ConversationId', 'OwnerId']], Messages: [['MessageId', 'ConversationId', 'SenderType', 'CreatedAt']],
    SellerBadges: [['OwnerId', 'Badges', 'Score', 'MetricsJson', 'ReasonJson', 'UpdatedAt']],
    BadgeConfig: [['Key', 'Value', 'UpdatedAt']], Featured: [['Type', 'RefId', 'SortOrder']], Bookings: [['BookingId', 'OwnerId', 'Status']]
  }, { guest: true });
  b.__props.ADMIN_EMAILS = 'boss@mwakete.com';
  if (launch) b.__props.STORE_EXPIRY_LAUNCH = launch;
  return b;
}
const get = (b, id) => b.__sheets.Owners.objects().find((o) => o.OwnerId === id) || {};
const admin = (b) => { const objs = b.__sheets.Owners.objects(); const i = objs.findIndex((o) => o.OwnerId === 'adm'); return Object.assign({ __row: i + 2 }, objs[i]); };
const sweep = (b) => { Object.keys(b.__cache).forEach((k) => delete b.__cache[k]); return b.runStoreExpirySweep(); };
const mails = (b, re) => b.__mail.filter((m) => re.test(String(m[1])));

/* ---------- 1. inert until armed ---------- */
{
  const b = mk([store('s1')]); // no launch property
  const n = sweep(b);
  ok('no launch date set -> sweep does nothing', n === 0 && get(b, 's1').Status === 'active' && b.__mail.length === 0, J({ n, status: get(b, 's1').Status }));
}

/* ---------- 2. deadline math / 21 days from launch ---------- */
{
  const b = mk([
    store('old', { CreatedAt: iso(-200) }),           // existing store
    store('fresh', { CreatedAt: iso(0) }),            // just signed up
    store('checked', { CreatedAt: iso(-200), CheckCall: iso(-1) + '|boss@mwakete.com' })
  ], iso(0));
  const eOld = b.storeExpiryState(get(b, 'old'));
  const eFresh = b.storeExpiryState(get(b, 'fresh'));
  const eChecked = b.storeExpiryState(get(b, 'checked'));
  ok('existing store gets ~21 days from launch (not deleted immediately)', eOld.daysLeft >= 20 && eOld.daysLeft <= 21, J(eOld));
  ok('a new signup gets ~21 days from its CreatedAt', eFresh.daysLeft >= 20 && eFresh.daysLeft <= 21, J(eFresh));
  ok('a store with any check done has the clock stopped (no countdown)', eChecked.daysLeft === null && eChecked.running === false, J(eChecked));
  ok('sweep at launch deletes nothing', sweep(b) === 0 && get(b, 'old').Status === 'active', get(b, 'old').Status);
}

/* ---------- 3. soft-delete at the deadline, and what is spared ---------- */
{
  const b = mk([
    store('gone', { CreatedAt: iso(-200) }),                                  // untouched, overdue
    store('kept', { CreatedAt: iso(-200), CheckEmail: iso(-2) + '|a@b.c' }),  // has a check
    store('exempt', { CreatedAt: iso(-200), ExpiryExempt: 'true' }),          // exempted
    store('extended', { CreatedAt: iso(-200), ExpiryExtendUntil: iso(10) }),  // extended out
    store('hidden', { CreatedAt: iso(-200), Status: 'hidden' })               // not active
  ], iso(-25)); // launch 25 days ago -> base deadline 4 days ago
  const n = sweep(b);
  ok('an untouched, overdue store is soft-deleted (Status expired, data kept)',
    get(b, 'gone').Status === 'expired' && !!get(b, 'gone').ExpiredAt && n === 1, J({ n, g: get(b, 'gone').Status }));
  ok('the seller is emailed that the store was removed', mails(b, /has been removed/).length === 1);
  ok('a store with a check is spared', get(b, 'kept').Status === 'active');
  ok('an exempt store is spared', get(b, 'exempt').Status === 'active');
  ok('an extended store is spared (and shows ~10 days left)',
    get(b, 'extended').Status === 'active' && b.storeExpiryState(get(b, 'extended')).daysLeft >= 9, b.storeExpiryState(get(b, 'extended')).daysLeft);
  ok('a non-active store is skipped', get(b, 'hidden').Status === 'hidden');
  // Idempotent: a second run removes nobody new and sends no new email.
  const before = b.__mail.length;
  ok('re-running the sweep deletes nobody new (idempotent)', sweep(b) === 0 && b.__mail.length === before);
}

/* ---------- 4. warnings fire once at ~7 and ~1 days ---------- */
{
  const b7 = mk([store('w7', { CreatedAt: iso(-200) })], iso(-15)); // deadline ~6 days out
  sweep(b7);
  ok('~7-days-left warning email is sent and flagged', get(b7, 'w7').ExpiryWarn1Sent === 'true' && mails(b7, /days left/).length === 1, J({ f: get(b7, 'w7').ExpiryWarn1Sent, m: b7.__mail.length }));
  ok('the store is NOT deleted at the 7-day warning', get(b7, 'w7').Status === 'active');
  const m1 = b7.__mail.length;
  sweep(b7);
  ok('the 7-day warning is not re-sent (once only)', b7.__mail.length === m1);

  const b1 = mk([store('w1', { CreatedAt: iso(-200) })], iso(-20)); // deadline ~1 day out
  sweep(b1);
  ok('~1-day-left final warning is sent and flagged', get(b1, 'w1').ExpiryWarn2Sent === 'true' && mails(b1, /Last day/).length === 1, J({ f: get(b1, 'w1').ExpiryWarn2Sent }));
  ok('the store is NOT deleted at the 1-day warning', get(b1, 'w1').Status === 'active');
}

/* ---------- 5. admin extend / exempt (and restore) ---------- */
{
  const b = mk([store('ex', { CreatedAt: iso(-200) })], iso(-25));
  sweep(b);
  ok('store starts expired', get(b, 'ex').Status === 'expired');
  let r = b.actionSetStoreTrust(admin(b), { ownerId: 'ex', op: 'extendExpiry', days: 21 });
  ok('admin Extend restores the store and pushes the deadline out',
    r.ok && get(b, 'ex').Status === 'active' && !get(b, 'ex').ExpiredAt && b.storeExpiryState(get(b, 'ex')).daysLeft >= 20, J({ ok: r.ok, s: get(b, 'ex').Status }));
  ok('...and a later sweep leaves the extended store alone', sweep(b) === 0 && get(b, 'ex').Status === 'active');

  const b2 = mk([store('ex2', { CreatedAt: iso(-200) })], iso(-25));
  sweep(b2);
  r = b2.actionSetStoreTrust(admin(b2), { ownerId: 'ex2', op: 'exemptExpiry' });
  ok('admin Exempt restores the store and marks it exempt',
    r.ok && get(b2, 'ex2').Status === 'active' && get(b2, 'ex2').ExpiryExempt === 'true', J({ ok: r.ok, s: get(b2, 'ex2').Status, x: get(b2, 'ex2').ExpiryExempt }));
  ok('...and it is never auto-deleted again', sweep(b2) === 0 && get(b2, 'ex2').Status === 'active');
  r = b2.actionSetStoreTrust(admin(b2), { ownerId: 'ex2', op: 'exemptExpiry' });
  ok('exempt toggles back off', r.ok && get(b2, 'ex2').ExpiryExempt !== 'true');

  // Only an admin can extend/exempt.
  const deny = b2.actionSetStoreTrust(get(b2, 'ex2'), { ownerId: 'ex2', op: 'extendExpiry', days: 7 });
  ok('a non-admin cannot extend/exempt', !deny.ok && /Not authorized/.test(deny.error), J(deny));
}

/* ---------- 6. the 4th check (messenger) stops the clock but is NOT required for New ---------- */
{
  const b = mk([store('m', { CreatedAt: iso(-200) })], iso(-25));
  b.actionSetStoreTrust(admin(b), { ownerId: 'm', op: 'check', check: 'messenger' });
  ok('ticking Messenger is accepted', !!get(b, 'm').CheckMessenger);
  ok('Messenger alone stops the deletion clock', sweep(b) === 0 && get(b, 'm').Status === 'active');
  const r = b.actionSetStoreTrust(admin(b), { ownerId: 'm', op: 'giveNew' });
  ok('...but Messenger alone does NOT earn New (still needs call+email+visit)', !r.ok && /call, email, visit/.test(r.error), J(r));
}

let fails = 0;
console.log('\n--- Store expiry (21-day store check) ---');
for (const [s, n, x] of R) { if (s === 'FAIL') fails++; console.log(`${s}  ${n}${x !== '' ? '  [' + x + ']' : ''}`); }
console.log(`\n${R.length - fails}/${R.length} passed`);
process.exit(fails ? 1 : 0);
