/**
 * Booking-listing requests (rental cars, hotels, tours, etc.) and their
 * confirm/decline lifecycle. Kept separate from Orders.gs: a booking has no
 * cart, no delivery method, and a stricter status lifecycle - Pending only
 * ever moves to Confirmed or Declined, Confirmed only ever moves to
 * Cancelled, nothing else is legal - unlike actionUpdateOrderStatus's
 * any-status-to-any-status Orders update. All of that exists to support one
 * real guarantee: two Confirmed bookings for the same ProductId can never
 * have overlapping dates. See actionUpdateBookingStatus below for where
 * that's actually enforced.
 */

var BOOKING_PHONE_ERROR = 'Local phone numbers must start with 730 or 630. For an overseas number, include your country code.';
var VALID_BOOKING_STATUSES = ['Pending', 'Confirmed', 'Declined', 'Cancelled'];
var BOOKING_TRANSITIONS = {
  Pending: ['Confirmed', 'Declined'],
  Confirmed: ['Cancelled']
};

/**
 * A booking's day as 'YYYY-MM-DD', whatever the sheet made of it: Google Sheets turns a written '2027-02-05' into a real
 * date at midnight in Kiribati. Compared with a day as text, that is half a day off: a free day was refused, and the edit
 * form could not show the date (31 Dec 2026). So every reader goes through here, and days are compared as text.
 */
function bookingDay(v) { return headerAdDay(v); }

/** Today in Kiribati, not in London. */
function bookingToday() { return headerAdToday(); }

/** Half-open interval overlap: true iff [aStart,aEnd) and [bStart,bEnd) share any day. The return day is free again. */
function datesOverlap(aStart, aEnd, bStart, bEnd) {
  return bookingDay(aStart) < bookingDay(bEnd) && bookingDay(bStart) < bookingDay(aEnd);
}

/** '09:30' or ''. Kept in the sheet as '09h30', which Sheets leaves alone; '09:30' would become a date in 1899. */
function bookingTime(v) {
  var m = /^([01]\d|2[0-3])[h:]([0-5]\d)$/.exec(String(v == null ? '' : v).trim());
  return m ? m[1] + ':' + m[2] : '';
}

/**
 * Can these two not both be confirmed? Rentals: a shared day. Services: the same day at the same time - a person can do
 * several jobs on one day, so a day alone is no clash.
 */
function bookingsClash(service, a, b) {
  if (!service) return datesOverlap(a.StartDate, a.EndDate, b.StartDate, b.EndDate);
  var t = bookingTime(a.StartTime);
  return !!t && t === bookingTime(b.StartTime) && bookingDay(a.StartDate) === bookingDay(b.StartDate);
}

/**
 * What the whole booking costs, or null when only the seller can say. The rate is the seller's own words ("Per day",
 * "per week"), so only plain ones are counted: never a guess. product-page.js shows the same sum before sending.
 */
function bookingTotal(label, price, startDate, endDate, service) {
  var l = String(label || '').toLowerCase();
  if (service || /[\d\u00bd]|half|hour|person|month/.test(l) || !(Number(price) > 0)) return null;
  var days = Math.round((Date.parse(bookingDay(endDate)) - Date.parse(bookingDay(startDate))) / 86400000);
  if (!(days > 0)) return null;
  if (/\b(week|weeks|weekly)\b/.test(l)) return days % 7 === 0 ? roundMoney(price * days / 7) : null;
  return /\b(day|days|daily|night|nights)\b/.test(l) ? roundMoney(price * days) : null;
}

/** '5 Feb 2027' */
function bookingDayText(v) {
  var p = bookingDay(v).split('-');
  return p.length === 3 ? Number(p[2]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(p[1]) - 1] + ' ' + p[0] : '';
}

/** 'Toyota Hilux, 5 Feb 2027 to 8 Feb 2027' and the lines both mails share. */
function bookingLines(b, service) {
  var time = bookingTime(b.StartTime);
  var total = bookingTotal(b.RateLabel, b.RatePrice, b.StartDate, b.EndDate, service);
  return b.ProductName + '\n' +
    (service ? 'Day: ' + bookingDayText(b.StartDate) + (time ? ' at ' + time : ' (no time given)')
      : 'Pick-up: ' + bookingDayText(b.StartDate) + '\nReturn: ' + bookingDayText(b.EndDate)) + '\n' +
    'Rate: ' + b.RateLabel + ', ' + orderMoney(b.RatePrice) + '\n' +
    'Total: ' + (total == null ? 'the seller says' : orderMoney(total)) + '\n';
}

/** To the seller: a new request, or one that the buyer changed. */
function mailSellerBooking(owner, b, service, changed) {
  if (!owner || !owner.Email) return false;
  return sendAppEmail(owner.Email, (changed ? 'Booking request changed: ' : 'New booking request: ') + b.ProductName + ' - ' + b.CustomerName,
    (changed ? 'The buyer changed their booking request. It now reads:' : 'You have a new booking request on Mwakete.') + '\n\n' + bookingLines(b, service) +
    '\nBuyer: ' + b.CustomerName + '\nPhone: ' + b.CustomerPhone + '\n' + (b.Notes ? 'Notes: ' + b.Notes + '\n' : '') +
    '\nThe buyer waits for your answer. Confirm or decline it' + (siteBaseUrl() ? ': ' + siteBaseUrl() + '/owner/bookings.html' : ' under Bookings in your store.'));
}

/** To the buyer. status: '' when just sent, else what the seller chose. */
function mailBuyerBooking(owner, b, service, status) {
  if (!b.CustomerEmail || !owner) return false;
  var pay = paymentOptionsOf(owner).labels;
  var head = {
    '': 'We sent your booking request to ' + owner.StoreName + '. It is not confirmed yet: you get an email when they answer.',
    Confirmed: 'Good news: ' + owner.StoreName + ' confirmed your booking.',
    Declined: owner.StoreName + ' cannot take this booking. Try other days, or ask them.',
    Cancelled: owner.StoreName + ' cancelled this booking. Please contact them if you did not expect that.'
  }[status || ''];
  var subject = { '': 'Your booking request', Confirmed: 'Booking confirmed', Declined: 'Booking declined', Cancelled: 'Booking cancelled' }[status || ''];
  return sendAppEmail(b.CustomerEmail, subject + ': ' + b.ProductName,
    'Hi ' + b.CustomerName + ',\n\n' + head + '\n\n' + bookingLines(b, service) +
    (status === 'Confirmed' ? '\nHow to pay: ' + (pay.length ? 'this seller takes ' + pay.join(', ') + '. ' : '') + 'Ask the seller which account or number to use. You pay the seller, not Mwakete.\n' : '') +
    (owner.Phone ? 'Call the seller: ' + owner.Phone + '\n' : '') +
    (siteBaseUrl() ? '\nYour bookings: ' + siteBaseUrl() + '/customer-dashboard.html#my-bookings\n' : '') +
    (status === 'Declined' || status === 'Cancelled' ? '' : 'To cancel, message the seller.\n'));
}

function bookingProduct(productId) { return findRowById(getSheet('Products'), 'ProductId', productId); }

// Abuse guard against nonsensical date ranges, not a real product
// constraint - see actionCreateBookingRequest's rate-limiting comment.
var BOOKING_DATE_MAX_FUTURE_MS = 2 * 365 * 24 * 60 * 60 * 1000;

function validateBookingDates(startDate, endDate, service) {
  var start = bookingDay(startDate), end = bookingDay(endDate);
  if (!start || !end || isNaN(Date.parse(start)) || isNaN(Date.parse(end))) return fail('Please provide valid start and end dates');
  if (service ? start > end : start >= end) return fail('End date must be after start date');
  if (start < bookingToday()) return fail('Start date cannot be in the past');
  if (Date.parse(start) - Date.now() > BOOKING_DATE_MAX_FUTURE_MS) return fail('Start date is too far in the future');
  return null;
}

/**
 * Which of the given booking-category productIds have a Confirmed booking
 * covering "today" - drives the simple Available/Unavailable badge shown on
 * a listing card so a customer doesn't have to open the date picker just to
 * find out it's booked right now. Uses getSheetByName directly (not
 * getSheet(), which throws) since a store with zero booking-category
 * listings may never have created a Bookings tab at all - this must degrade
 * to "no availability data" rather than break the entire product listing
 * response over a tab that isn't relevant to that store yet. Only ever
 * called with an already-narrowed productIds list (booking-category
 * products already loaded by the caller), so this never scans Bookings for
 * a store with nothing to check.
 */
function unavailableProductIdsToday(productIds) {
  var today = bookingToday(), unavailable = {}, taken = takenDays(productIds);
  Object.keys(taken).forEach(function (id) {
    if (taken[id].some(function (r) { return r.from <= today && today < r.to; })) unavailable[id] = true;
  });
  return unavailable;
}

/** The days that are gone, per rental: { productId: [{ from, to }] }, soonest first, days only - never whose they are. */
function takenDays(productIds) {
  var out = {};
  if (!productIds || productIds.length === 0) return out;
  var sheet = SpreadsheetApp.getActive().getSheetByName('Bookings');
  if (!sheet) return out;
  var today = bookingToday();
  sheetToObjects(sheet).forEach(function (b) {
    if (b.Status !== 'Confirmed' || productIds.indexOf(b.ProductId) === -1) return;
    var to = bookingDay(b.EndDate);
    if (to > today) (out[b.ProductId] = out[b.ProductId] || []).push({ from: bookingDay(b.StartDate), to: to });
  });
  Object.keys(out).forEach(function (id) { out[id].sort(function (x, y) { return x.from < y.from ? -1 : 1; }); });
  return out;
}

/**
 * Unauthenticated, like actionCreateOrder - prices/rate details are always
 * re-derived server-side from the live Variants row, never trusted from the
 * client. No dedicated rate limiter (unlike chat's checkChatRateLimit): this
 * form already requires name/phone/valid dates, a much higher friction bar
 * than firing chat messages, so length caps + date-sanity checks are the
 * abuse guard here. If real volumetric abuse shows up later, add this action
 * to a rateLimitHit() counter (Utils.gs) - not built speculatively now.
 */
function actionCreateBookingRequest(body) {
  var slug = body.storeSlug;
  if (!slug) return fail('storeSlug is required');
  var owner = getOwnerBySlug(slug);
  if (!isStoreBrowsable(owner)) return fail('Store not found');
  // Guests are viewers (signedInCustomer); same as orders.
  var customer = signedInCustomer(body.customerSession);
  if (!customer) return signInRequiredFail('send a booking request');
  if (customer.Email) body.customerEmail = customer.Email;
  // A standby (closed) store still takes booking requests - same as chat, the
  // request just waits for the owner to come back and process it. See
  // isStoreOpenForBusiness's header comment in Auth.gs.

  var customerName = String(body.customerName || '').trim();
  var customerPhone = String(body.customerPhone || '').trim();
  if (!customerName || !customerPhone) return fail('Name and phone number are required');
  if (!isCustomerPhoneValid(customerPhone)) return fail(BOOKING_PHONE_ERROR);
  var nameErr = capLength(customerName, 100, 'Name');
  if (nameErr) return nameErr;
  var phoneErr = capLength(customerPhone, 30, 'Phone number');
  if (phoneErr) return phoneErr;
  var islandErr = capLength(body.island, 100, 'Island');
  if (islandErr) return islandErr;
  var villageErr = capLength(body.village, 100, 'Village');
  if (villageErr) return villageErr;
  var notesErr = capLength(body.notes, 2000, 'Notes');
  if (notesErr) return notesErr;
  if (!body.productId || !body.variantId) return fail('A rate/product selection is required');

  // Retry safety, as for orders (Orders.gs): the same request sent again gets the first answer, never a second request.
  var requestId = cleanRequestId(body.requestId);
  var cacheKey = requestId ? 'idem:booking:' + slug + ':' + requestId : '';
  var cache = CacheService.getScriptCache();
  var response, row, service;

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var seen = cacheKey ? cache.get(cacheKey) : null;
    if (seen) { try { var prior = JSON.parse(seen); prior.replayed = true; return prior; } catch (e) { /* fall through */ } }
    var product = sheetToObjects(getSheet('Products')).filter(function (p) {
      return p.ProductId === body.productId && p.OwnerId === owner.OwnerId && p.Status === 'active';
    })[0];
    if (!product || !isBookingRow(product)) return fail('This listing is not available for booking');
    service = isServiceListing(product);
    // One day for a service. A page from before that still sends two.
    var startDate = bookingDay(body.startDate), endDate = bookingDay(body.endDate) || (service ? startDate : '');
    var startTime = service ? bookingTime(body.startTime) : '';
    var dateErr = validateBookingDates(startDate, endDate, service);
    if (dateErr) return dateErr;

    var variant = sheetToObjects(getSheet('Variants')).filter(function (v) {
      return v.VariantId === body.variantId && v.ProductId === product.ProductId && v.Status === 'active';
    })[0];
    if (!variant) return fail('That rate is no longer available. Please refresh and try again.');

    // Fresh, uncached read (never getCached - see actionUpdateBookingStatus's
    // matching comment for why): blocks requesting dates that are already
    // Confirmed elsewhere. Deliberately does NOT block on overlapping
    // Pending requests - multiple customers can have pending requests for
    // the same window, the vendor picks one at confirm time.
    var bookingsSheet = getSheet('Bookings');
    ensureColumn(bookingsSheet, 'StartTime');
    var wanted = { StartDate: startDate, EndDate: endDate, StartTime: startTime };
    var conflictsConfirmed = sheetToObjects(bookingsSheet).some(function (b) {
      return b.ProductId === product.ProductId && b.Status === 'Confirmed' && bookingsClash(service, wanted, b);
    });
    if (conflictsConfirmed) return fail(service ? 'That time is already booked. Please choose another time.' : 'Those dates are already booked. Please choose different dates.');

    var bookingId = newId('bkg');
    var now = nowIso();
    row = {
      BookingId: bookingId,
      OwnerId: owner.OwnerId,
      StoreSlug: slug,
      ProductId: product.ProductId,
      ProductName: product.Name,
      VariantId: variant.VariantId,
      RateLabel: variant.Label,
      RatePrice: Number(variant.Price),
      CustomerName: customerName,
      CustomerPhone: customerPhone,
      CustomerEmail: body.customerEmail || '',
      Island: body.island || '',
      Village: body.village || '',
      Notes: body.notes || '',
      StartDate: startDate,
      EndDate: endDate,
      StartTime: startTime.replace(':', 'h'),
      Status: 'Pending',
      CreatedAt: now,
      UpdatedAt: now
    };
    appendRowFromObject(bookingsSheet, row);

    response = ok({
      bookingId: bookingId,
      status: 'Pending',
      productName: product.Name,
      rateLabel: variant.Label,
      ratePrice: Number(variant.Price),
      startDate: startDate,
      endDate: endDate,
      startTime: startTime,
      total: bookingTotal(variant.Label, variant.Price, startDate, endDate, service),
      emailedBuyer: false
    });
    if (cacheKey) { try { cache.put(cacheKey, JSON.stringify(response), 3600); } catch (e) { /* best effort */ } }
  } finally {
    lock.releaseLock();
  }
  // Outside the lock: a mail can be slow, and it must not hold up or undo a request that is safely written.
  mailSellerBooking(owner, row, service, false);
  response.emailedBuyer = mailBuyerBooking(owner, row, service, '');
  if (cacheKey) { try { cache.put(cacheKey, JSON.stringify(response), 3600); } catch (e) { /* best effort */ } }
  return response;
}

/**
 * Paginated via body.limit/offset (same shape as actionListOwnerOrders) -
 * see docs/production-readiness-report.md Finding 10. Flags each Pending
 * booking whose dates overlap an already-Confirmed booking on the same
 * ProductId (overlapsConfirmed) so the vendor can see at a glance which
 * requests to manually decline - the app deliberately does not auto-decline
 * them (nothing else in this codebase auto-cascades a status change onto
 * other rows, and the vendor may still want to offer the customer
 * alternate dates via chat).
 */
function actionListOwnerBookings(owner, body) {
  body = body || {};
  var allBookings = sheetToObjects(getSheet('Bookings')).filter(function (b) { return b.OwnerId === owner.OwnerId; });
  allBookings.sort(function (a, b) { return new Date(b.CreatedAt) - new Date(a.CreatedAt); });

  var types = {}; // which listings are services
  var listings = []; // what a booking can be added for
  sheetToObjects(getSheet('Products')).forEach(function (p) {
    if (p.OwnerId !== owner.OwnerId) return;
    types[p.ProductId] = isServiceListing(p);
    if (isBookingRow(p) && p.Status !== 'archived' && p.Status !== 'deleted') listings.push({ productId: p.ProductId, name: p.Name, service: types[p.ProductId] });
  });

  var confirmedByProduct = {};
  allBookings.forEach(function (b) {
    if (b.Status !== 'Confirmed') return;
    (confirmedByProduct[b.ProductId] = confirmedByProduct[b.ProductId] || []).push(b);
  });

  var limit = clampPageSize(body.limit, DEFAULT_LIST_PAGE_SIZE, MAX_LIST_PAGE_SIZE);
  var offset = Math.max(0, Number(body.offset) || 0);
  var page = allBookings.slice(offset, offset + limit);

  var result = page.map(function (b) {
    var overlapsConfirmed = false;
    if (b.Status === 'Pending') {
      overlapsConfirmed = (confirmedByProduct[b.ProductId] || []).some(function (c) {
        return c.BookingId !== b.BookingId && bookingsClash(types[b.ProductId], b, c);
      });
    }
    return {
      bookingId: b.BookingId,
      productId: b.ProductId,
      productName: b.ProductName,
      rateLabel: b.RateLabel,
      ratePrice: Number(b.RatePrice),
      customerName: b.CustomerName,
      customerPhone: b.CustomerPhone,
      customerEmail: b.CustomerEmail,
      island: b.Island,
      village: b.Village,
      notes: b.Notes,
      startDate: bookingDay(b.StartDate),
      endDate: bookingDay(b.EndDate),
      startTime: bookingTime(b.StartTime),
      service: !!types[b.ProductId],
      total: bookingTotal(b.RateLabel, b.RatePrice, b.StartDate, b.EndDate, types[b.ProductId]),
      status: b.Status,
      overlapsConfirmed: overlapsConfirmed,
      own: b.RateLabel === OWN_BOOKING_LABEL,
      createdAt: b.CreatedAt
    };
  });

  return ok({ bookings: result, total: allBookings.length, hasMore: offset + limit < allBookings.length, listings: listings });
}

// Stands where the buyer's rate would be, and marks a booking the seller added. No price, no buyer account, no emails.
var OWN_BOOKING_LABEL = 'Added by the seller';

/**
 * A booking the seller took by phone or in the shop: confirmed at once, so nobody can ask for those days online. It is an
 * ordinary Confirmed row, which is why every rule about taken days already holds for it; Cancelled frees the days.
 * May have begun before today (the car is out already), not be over. Same lock and same clash rule as confirming.
 */
function actionAddOwnBooking(owner, body) {
  var name = String(body.customerName || '').trim();
  var err = capLength(name, 100, 'Name') || capLength(body.notes, 2000, 'Notes');
  if (err) return err;
  var requestId = cleanRequestId(body.requestId);
  var cacheKey = requestId ? 'idem:ownbooking:' + owner.OwnerId + ':' + requestId : '';
  var cache = CacheService.getScriptCache();

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var seen = cacheKey ? cache.get(cacheKey) : null;
    if (seen) { try { return JSON.parse(seen); } catch (e) { /* fall through */ } }
    var product = bookingProduct(body.productId);
    if (!product || product.OwnerId !== owner.OwnerId || !isBookingRow(product)) return fail('Choose one of your rentals or services.');
    var service = isServiceListing(product);
    var row = { StartDate: bookingDay(body.startDate), EndDate: service ? bookingDay(body.startDate) : bookingDay(body.endDate), StartTime: service ? bookingTime(body.startTime) : '' };
    if (!row.StartDate || !row.EndDate) return fail(service ? 'Choose a day.' : 'Choose a pick-up and a return date.');
    // Without a time a service booking would block nothing (bookingsClash).
    if (service && !row.StartTime) return fail('Choose a time.');
    if (!service && row.StartDate >= row.EndDate) return fail('Return date must be after pick-up date.');
    if (service ? row.EndDate < bookingToday() : row.EndDate <= bookingToday()) return fail('Those days are already over.');
    if (Date.parse(row.EndDate) - Date.now() > BOOKING_DATE_MAX_FUTURE_MS) return fail('That is too far in the future.');

    var sheet = getSheet('Bookings');
    ensureColumn(sheet, 'StartTime');
    var clash = sheetToObjects(sheet).some(function (b) {
      return b.ProductId === product.ProductId && b.Status === 'Confirmed' && bookingsClash(service, row, b);
    });
    if (clash) return fail(service ? 'You already have a booking at that time.' : 'You already have a booking on some of those days.');
    var now = nowIso();
    var bookingId = newId('bkg');
    appendRowFromObject(sheet, {
      BookingId: bookingId, OwnerId: owner.OwnerId, StoreSlug: owner.StoreSlug, ProductId: product.ProductId, ProductName: product.Name,
      VariantId: '', RateLabel: OWN_BOOKING_LABEL, RatePrice: '', CustomerName: name, CustomerPhone: '', CustomerEmail: '', Notes: String(body.notes || ''),
      StartDate: row.StartDate, EndDate: row.EndDate, StartTime: row.StartTime.replace(':', 'h'), Status: 'Confirmed', CreatedAt: now, UpdatedAt: now
    });
    var response = ok({ bookingId: bookingId });
    if (cacheKey) { try { cache.put(cacheKey, JSON.stringify(response), 3600); } catch (e) { /* best effort */ } }
  } finally {
    lock.releaseLock();
  }
  invalidateCache([storeProductsCacheKey(owner.StoreSlug)]);
  return response;
}

function actionUpdateBookingStatus(owner, body) {
  if (VALID_BOOKING_STATUSES.indexOf(body.status) === -1) return fail('Invalid status');
  var sheet = getSheet('Bookings');
  var existing = findRowById(sheet, 'BookingId', body.bookingId);
  if (!existing || existing.OwnerId !== owner.OwnerId) return fail('Booking not found');

  var allowed = BOOKING_TRANSITIONS[existing.Status] || [];
  if (allowed.indexOf(body.status) === -1) {
    return fail('Cannot change a ' + existing.Status + ' booking to ' + body.status);
  }

  if (body.status !== 'Confirmed') {
    // Declined/Cancelled: a single read+write, not a check-then-write race -
    // same reasoning actionUpdateOrderStatus itself relies on for skipping a
    // lock entirely.
    updateRowFromObject(sheet, existing.__row, { Status: body.status, UpdatedAt: nowIso() });
    return bookingAnswered(owner, existing, body.status);
  }

  // This is the actual double-booking guarantee. Re-check for a conflicting
  // Confirmed booking on this ProductId INSIDE the lock, reading fresh -
  // never getCached, since staleness here would be a correctness bug, not
  // just UX (same reasoning Orders.gs never caches its own reads). This is
  // the one true check-then-write race in this whole feature, matching the
  // LockService convention used everywhere else in this codebase for
  // exactly this shape of problem (e.g. actionCreateOrder,
  // apps-script/Orders.gs:98-100). Two concurrent confirm attempts on
  // overlapping Pending requests can never both succeed, because the second
  // one's locked re-check will see the first's now-Confirmed row.
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var service = isServiceListing(bookingProduct(existing.ProductId));
    var conflict = sheetToObjects(sheet).some(function (b) {
      return b.ProductId === existing.ProductId && b.Status === 'Confirmed' && b.BookingId !== existing.BookingId && bookingsClash(service, existing, b);
    });
    if (conflict) return fail('These dates were just confirmed for another booking - please decline this request instead.');

    updateRowFromObject(sheet, existing.__row, { Status: 'Confirmed', UpdatedAt: nowIso() });
  } finally {
    lock.releaseLock();
  }
  return bookingAnswered(owner, existing, 'Confirmed');
}

/** After the seller's answer: the shop shows the right free days again, and the buyer hears it. */
function bookingAnswered(owner, booking, status) {
  invalidateCache([storeProductsCacheKey(owner.StoreSlug)]);
  return ok({ emailedBuyer: mailBuyerBooking(owner, booking, isServiceListing(bookingProduct(booking.ProductId)), status) });
}
