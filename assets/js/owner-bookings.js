document.addEventListener('DOMContentLoaded', init);

// Mirrors apps-script/Bookings.gs's BOOKING_TRANSITIONS - the server is the
// source of truth (see actionUpdateBookingStatus's lock-guarded overlap
// re-check), this just keeps the UI from ever offering a doomed transition.
const BOOKING_TRANSITIONS = {
  Pending: ['Confirmed', 'Declined'],
  Confirmed: ['Cancelled']
};
const BOOKINGS_PAGE_SIZE = 20;
let ownerBookings = [];
let bookingsHasMore = false;

async function init() {
  const owner = await Auth.guardOwnerAuth();
  if (!owner) return;
  document.getElementById('store-name-label').textContent = shortStoreName(owner.storeName);

  document.getElementById('booking-list').addEventListener('change', onStatusChange);
  document.getElementById('bookings-load-more').addEventListener('click', onLoadMore);
  document.getElementById('own-booking-form').addEventListener('submit', onAddOwn);
  document.getElementById('own-listing').addEventListener('change', fitOwnForm);
  await loadBookings();
}

/** Same growing-limit reload pattern as loadOrders (owner-orders.js) - see that file's comment. */
async function loadBookings(opts) {
  const limit = (opts && opts.limit) || ownerBookings.length || BOOKINGS_PAGE_SIZE;
  const statusEl = document.getElementById('bookings-status');
  const stopLoading = startLoadingMessage(statusEl);
  const res = await Api.post('listOwnerBookings', { token: Auth.getToken(), limit });
  stopLoading();
  if (!res.ok) {
    showLoadFailedMessage(statusEl);
    return;
  }
  ownerBookings = res.bookings;
  bookingsHasMore = !!res.hasMore;
  fillOwnListings(res.listings || []);
  statusEl.textContent = ownerBookings.length === 0 ? 'No booking requests yet.' : `${ownerBookings.length} of ${countText(res.total, 'booking')} shown.`;
  document.getElementById('bookings-load-more').classList.toggle('hidden', !bookingsHasMore);
  render();
}

/* ---------- a booking the seller took by phone or in the shop ---------- */

let ownListings = [];
function fillOwnListings(list) {
  const select = document.getElementById('own-listing');
  const chosen = select.value;
  ownListings = list;
  select.innerHTML = list.map((l) => `<option value="${escapeHtml(l.productId)}">${escapeHtml(l.name)}</option>`).join('');
  if (list.some((l) => l.productId === chosen)) select.value = chosen;
  document.getElementById('own-booking').hidden = !list.length;
  fitOwnForm();
}

/** A rental has a pick-up and a return date, a service one day and a time. */
function fitOwnForm() {
  const service = isOwnService();
  document.getElementById('own-start-label').textContent = service ? 'Day' : 'Pick-up date';
  document.getElementById('own-end-field').hidden = service;
  document.getElementById('own-time-field').hidden = !service;
}
const isOwnService = () => (ownListings.find((l) => l.productId === document.getElementById('own-listing').value) || {}).service === true;

async function onAddOwn(e) {
  e.preventDefault();
  const value = (id) => document.getElementById(id).value.trim();
  const errorEl = document.getElementById('own-error');
  const service = isOwnService();
  const start = value('own-start'), end = value('own-end'), time = value('own-time');
  errorEl.textContent = service ? (!start || !time ? 'Choose a day and a time.' : '')
    : !start || !end ? 'Choose a pick-up and a return date.' : start >= end ? 'Return date must be after pick-up date.' : '';
  if (errorEl.textContent) return;
  const asked = { productId: value('own-listing'), startDate: start, endDate: service ? start : end, startTime: service ? time : '', customerName: value('own-name') };
  const done = setButtonBusy(document.getElementById('own-save'), 'Adding');
  const res = await Api.post('addOwnBooking', Object.assign({ token: Auth.getToken(), requestId: sendOnceId('skiri_own_booking_try', asked) }, asked));
  done();
  if (res.ok || !/^Network error/.test(res.error || '')) sendOnceDone('skiri_own_booking_try');
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not add this booking.';
    return;
  }
  const what = `${ownListings.find((l) => l.productId === asked.productId).name}, ${bookingWhenText(Object.assign({ service }, asked))}`;
  ['own-start', 'own-end', 'own-time', 'own-name'].forEach((id) => { document.getElementById(id).value = ''; });
  await loadBookings({ limit: ownerBookings.length + 1 });
  document.getElementById('bookings-status').textContent = `Added: ${what}. Buyers can no longer ask for ${service ? 'this time' : 'these days'}. To free ${service ? 'it' : 'them'} again, set the booking to Cancelled.`;
}

function onLoadMore() {
  loadBookings({ limit: ownerBookings.length + BOOKINGS_PAGE_SIZE });
}

function statusClass(status) {
  return 'status-' + status.toLowerCase().replace(/\s+/g, '-');
}

function render() {
  const listEl = document.getElementById('booking-list');
  listEl.innerHTML = ownerBookings
    .map((b) => {
      const allowedTargets = BOOKING_TRANSITIONS[b.status] || [];
      const statusControl = allowedTargets.length
        ? `<label class="sr-only" for="status-${escapeHtml(b.bookingId)}">Update status for ${escapeHtml(b.productName || 'this booking')}, ${escapeHtml(bookingWhenText(b))}</label>
           <select id="status-${escapeHtml(b.bookingId)}" class="booking-status-select" style="width:auto; min-height:36px;">
             <option value="${b.status}" selected>${b.status}</option>
             ${allowedTargets.map((s) => `<option value="${s}">${s}</option>`).join('')}
           </select>`
        : `<span class="status-badge ${statusClass(b.status)}">${escapeHtml(b.status)}</span>`;

      return `
        <article class="order-card" data-booking-id="${escapeHtml(b.bookingId)}">
          <div class="order-card-header">
            <div>
              <strong>${escapeHtml(b.productName || 'Booking')}</strong>${b.own ? ' (added by you)' : ''}
              <span class="status-badge ${statusClass(b.status)}">${escapeHtml(b.status)}</span>
              ${b.overlapsConfirmed ? '<span class="status-badge status-declined">Dates already booked elsewhere — consider declining</span>' : ''}
            </div>
            ${statusControl}
          </div>
          <dl>
            ${b.own ? '' : `<dt>Rate</dt><dd>${escapeHtml(b.rateLabel)} (${formatMoney(b.ratePrice)})</dd>`}
            <dt>${b.service ? 'Day' : 'Dates'}</dt><dd>${escapeHtml(bookingWhenText(b))}</dd>
            ${b.total ? `<dt>Total</dt><dd><strong>${formatMoney(b.total)}</strong></dd>` : ''}
            ${b.customerName ? `<dt>Customer</dt><dd>${escapeHtml(b.customerName)}</dd>` : ''}
            ${b.customerPhone ? `<dt>Phone</dt><dd>${escapeHtml(b.customerPhone)}</dd>` : ''}
            ${b.customerEmail ? `<dt>Email</dt><dd>${escapeHtml(b.customerEmail)}</dd>` : ''}
            ${(b.island || b.village) ? `<dt>Location</dt><dd>${escapeHtml([b.village, b.island].filter(Boolean).join(', '))}</dd>` : ''}
            <dt>${b.own ? 'Added' : 'Requested'}</dt><dd>${escapeHtml(whenText(b.createdAt))}</dd>
            ${b.notes ? `<dt>Notes</dt><dd>${escapeHtml(b.notes)}</dd>` : ''}
          </dl>
        </article>
      `;
    })
    .join('');
}

async function onStatusChange(e) {
  if (!e.target.classList.contains('booking-status-select')) return;
  const card = e.target.closest('.order-card');
  const bookingId = card.dataset.bookingId;
  const status = e.target.value;
  const booking = ownerBookings.find((b) => b.bookingId === bookingId);
  if (!BOOKING_TRANSITIONS[booking.status].includes(status)) return;
  // The buyer is told at once, so a slip of the finger is asked about first.
  const verb = { Confirmed: 'Confirm', Declined: 'Decline', Cancelled: 'Cancel' }[status];
  if (!confirm(booking.own ? `Cancel your booking for ${booking.productName}, ${bookingWhenText(booking)}? Buyers can then ask for ${booking.service ? 'that time' : 'those days'} again.`
    : `${verb} the booking of ${booking.customerName} for ${booking.productName}, ${bookingWhenText(booking)}? The buyer gets an email.`)) {
    e.target.value = booking.status;
    return;
  }

  const res = await Api.post('updateBookingStatus', { token: Auth.getToken(), bookingId, status });
  if (!res.ok && /^Network error/.test(res.error || '')) {
    // It may have arrived or not: the old status stays in the list, and the page says what to do.
    e.target.value = booking.status;
    document.getElementById('bookings-status').textContent = 'No connection: we cannot tell whether the booking was changed. Check your internet, then open this page again.';
    document.getElementById('bookings-status').scrollIntoView({ block: 'center' });
    return;
  }
  if (!res.ok) {
    e.target.value = booking.status;
    alert(res.error || 'Could not update this booking - it may conflict with another already-confirmed booking. Reloading the latest state.');
    await loadBookings();
    return;
  }
  await loadBookings({ limit: ownerBookings.length });
  document.getElementById('bookings-status').textContent = `${status}. ` + (booking.own ? `${booking.service ? 'That time is' : 'Those days are'} free again.` : res.emailedBuyer ? 'We emailed the buyer.' : `Please tell the buyer: ${booking.customerPhone}.`);
}
