/**
 * Admin: close (or reopen) a shopper's account (owner, 31 Dec 2026).
 *
 * The Terms say that one contact detail that is false on purpose costs a
 * shopper their account at once. Until now an admin had to type "suspended"
 * in the Customers sheet by hand; this does the same from the admin page.
 *
 * CLOSING sets Customers.Status = 'suspended'. Customers.gs then refuses every
 * signed-in call and every way to sign in (password, code, Google, Facebook),
 * also for the same email signing up again. All their sessions are ended, and
 * they get an email with the reason and how to appeal (14 days, as the Terms
 * say). Mwakete sends them no offers, reminders or store notifications.
 *
 * WHAT STAYS. No row is deleted: orders, bookings, chats and reviews are kept,
 * because the other side may need them, and the contact details are kept to
 * answer an appeal and to recognise the same person (Privacy Policy). A new
 * account with a phone number of a closed one is pointed out to the admin.
 * Open orders and bookings are left as they are; the admin sees how many.
 *
 * WHO. Only an admin (isOwnerAdmin, checked here for every call). An admin's
 * own account can never be closed. Every decision is written to AuthEvents.
 */

var SHOPPER_NOTE_MAX = 500;
var SHOPPER_FIND_MAX = 20;

/** The last 8 digits: +686 7300 0001, 0068673000001 and 73000001 are one phone. */
function shopperPhoneKey(phone) {
  var d = String(phone || '').replace(/\D/g, '');
  return d.length >= 7 ? d.slice(-8) : '';
}

/** Emails and ids of closed accounts, for everything Mwakete sends by itself. */
function closedShoppers() {
  var out = { ids: {}, emails: {} };
  var sheet = SpreadsheetApp.getActive().getSheetByName('Customers');
  if (!sheet) return out; // never stops a sending on its own account
  sheetToObjects(sheet).forEach(function (c) {
    if (!customerIsSuspended(c)) return;
    out.ids[String(c.CustomerId)] = true;
    if (normalizeEmail(c.Email)) out.emails[normalizeEmail(c.Email)] = true;
  });
  return out;
}

function shopperIsAdmin_(customer, stores) {
  if (getAdminEmails().indexOf(normalizeEmail(customer.Email)) !== -1) return true;
  return stores.some(function (o) { return isOwnerAdmin(o); });
}

/** What the admin sees. Never a password, token or provider id. */
function shopperAdminViews_(customers, all) {
  var owners = sheetToObjects(getSheet('Owners'));
  var orders = sheetToObjects(getSheet('Orders'));
  var bookings = sheetToObjects(getSheet('Bookings'));
  var closedByPhone = {};
  all.forEach(function (c) { if (customerIsSuspended(c) && shopperPhoneKey(c.Phone)) closedByPhone[shopperPhoneKey(c.Phone)] = c; });
  return customers.map(function (c) {
    var email = normalizeEmail(c.Email);
    var stores = owners.filter(function (o) { return String(o.CustomerId || '') === String(c.CustomerId) && o.Status !== 'closed'; });
    var twin = closedByPhone[shopperPhoneKey(c.Phone)];
    return {
      customerId: c.CustomerId, name: c.Name, email: c.Email, phone: String(c.Phone || ''), joinedAt: c.CreatedAt || '',
      closed: customerIsSuspended(c), closedAt: c.ClosedAt || '', closedNote: c.ClosedNote || '',
      isAdmin: shopperIsAdmin_(c, stores),
      openOrders: orders.filter(function (o) { return email && normalizeEmail(o.CustomerEmail) === email && o.Status !== 'Fulfilled' && o.Status !== 'Cancelled'; }).length,
      openBookings: bookings.filter(function (b) { return customerOwnsBooking(b, email) && (b.Status === 'Pending' || b.Status === 'Confirmed'); }).length,
      openStores: stores.filter(function (o) { return ownerApprovalStatus(o) === 'approved'; }).map(function (o) { return o.StoreName; }),
      samePhoneAsClosed: twin && twin.CustomerId !== c.CustomerId ? String(twin.Name || twin.Email) : ''
    };
  });
}

/**
 * Admin: find shoppers. body: { q } - part of a name or email, or a phone
 * number (3 characters or more). Without q: the closed accounts, newest first.
 */
function actionAdminFindShoppers(owner, body) {
  if (!isOwnerAdmin(owner)) return fail('Not authorized');
  var q = String((body && body.q) || '').trim().toLowerCase();
  if (q && q.length < 3) return fail('Type at least 3 letters or numbers.');
  var all = sheetToObjects(getSheet('Customers')).filter(function (c) { return !!c.CustomerId; });
  var phone = /^[\d\s()+.-]+$/.test(q) ? q.replace(/\D/g, '') : '';
  var hits = all.filter(function (c) {
    if (!q) return customerIsSuspended(c);
    if (String(c.Name || '').toLowerCase().indexOf(q) !== -1 || normalizeEmail(c.Email).indexOf(q) !== -1) return true;
    return phone.length >= 3 && String(c.Phone || '').replace(/\D/g, '').indexOf(shopperPhoneKey(phone) || phone) !== -1;
  });
  hits.sort(function (a, b) {
    return q ? String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || '')) : String(b.ClosedAt || '').localeCompare(String(a.ClosedAt || ''));
  });
  return ok({ shoppers: shopperAdminViews_(hits.slice(0, SHOPPER_FIND_MAX), all), more: hits.length > SHOPPER_FIND_MAX });
}

/** Admin: body { customerId, decision: close|reopen, note }. */
function actionAdminSetShopperClosed(owner, body) {
  if (!isOwnerAdmin(owner)) return fail('Not authorized');
  body = body || {};
  var close = body.decision === 'close';
  if (!close && body.decision !== 'reopen') return fail('Unknown decision');
  var note = String(body.note || '').trim();
  if (note.length > SHOPPER_NOTE_MAX) return fail('Keep the reason under ' + SHOPPER_NOTE_MAX + ' characters');
  if (close && !note) return fail('Write a short reason - the shopper sees it in the email.');

  var sheet = getSheet('Customers');
  ['Status', 'ClosedAt', 'ClosedBy', 'ClosedNote'].forEach(function (c) { ensureColumn(sheet, c); });
  var customer;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    customer = findRowById(sheet, 'CustomerId', String(body.customerId || ''));
    if (!customer) return fail('Account not found');
    if (close) {
      var stores = sheetToObjects(getSheet('Owners')).filter(function (o) { return String(o.CustomerId || '') === String(customer.CustomerId); });
      if (shopperIsAdmin_(customer, stores)) return fail('An admin account cannot be closed here.');
    }
    if (customerIsSuspended(customer) === close) return fail(close ? 'This account is already closed.' : 'This account is not closed.');
    updateRowFromObject(sheet, customer.__row, {
      Status: close ? 'suspended' : '', ClosedAt: close ? nowIso() : '', ClosedBy: close ? owner.OwnerId : '',
      ClosedNote: close ? sanitizeForSheetCell(note) : '', UpdatedAt: nowIso()
    });
    if (close) revokeAllCustomerSessions(customer.CustomerId);
  } finally {
    lock.releaseLock();
  }
  logAuthEvent(close ? 'customer-closed' : 'customer-reopened', customer.CustomerId, 'by ' + owner.OwnerId + (note ? ': ' + note : ''));
  var emailed = notifyShopperClosed_(customer, close, note);
  var all = sheetToObjects(sheet);
  var fresh = all.filter(function (c) { return c.CustomerId === customer.CustomerId; });
  return ok({ shopper: shopperAdminViews_(fresh, all)[0], emailed: emailed });
}

/** Best effort: a failed email never undoes the decision. */
function notifyShopperClosed_(customer, closed, note) {
  if (!normalizeEmail(customer.Email)) return false;
  var base = siteBaseUrl();
  try {
    return sendAppEmail(customer.Email, closed ? 'Your Mwakete account is closed' : 'Your Mwakete account is open again',
      closed
        ? 'Your Mwakete account (' + customer.Email + ') is closed, and you can no longer sign in.\n\nReason: ' + note +
          '\n\nIf we got it wrong, email ' + SHOPPER_APPEAL_EMAIL + ' within 14 days and show us that your details are real. If you are right, we open the account again.' +
          '\n\nWe keep the records of past orders, bookings and deliveries, because the other person may still need them.' +
          (base ? '\n\nOur Terms: ' + base + '/terms.html#fake-accounts' : '')
        : 'Your Mwakete account (' + customer.Email + ') is open again. You can sign in as before' + (base ? ': ' + base + '/customer-login.html' : '.') +
          (note ? '\n\nNote from Mwakete: ' + note : '')) === true;
  } catch (e) {
    Logger.log('shopper account email failed');
    return false;
  }
}

var SHOPPER_APPEAL_EMAIL = 'admin@mwakete.com';
