document.addEventListener('DOMContentLoaded', init);

let currentCustomer = null;

async function init() {
  currentCustomer = await CustomerAuth.guardCustomerAuth();
  if (!currentCustomer) return; // guard already redirected

  renderProfile();
  const first = String(currentCustomer.name || '').trim().split(/\s+/)[0];
  document.getElementById('cust-hello').textContent = first ? `Hello, ${first}` : 'Hello';
  document.querySelectorAll('.cust-kpis [data-filter]').forEach((b) => b.addEventListener('click', () => showOrders(b.dataset.filter)));
  document.getElementById('orders-list').addEventListener('click', onBuyAgain);
  document.getElementById('customer-logout').addEventListener('click', onLogout);
  document.getElementById('profile-edit-btn').addEventListener('click', () => toggleProfileEdit(true));
  document.getElementById('profile-cancel').addEventListener('click', () => toggleProfileEdit(false));
  document.getElementById('profile-form').addEventListener('submit', onSaveProfile);

  // A seller signed in on THIS device is known without asking anyone, so this
  // is settled in the page's first script run rather than a round trip later.
  if (typeof Auth !== 'undefined' && Auth.getToken()) showStoreLink();

  wireDashActions();
  loadOrders();
  loadBookings();
  loadMarketingOptIn();
  loadFavouriteStores();
  loadNotifications();
  showAppVersion();

  // After first paint, and after the two lists that people actually came for.
  // Nothing on screen depends on the answer, so it must not compete with them.
  whenIdle(resolveStoreLink);
}

/**
 * "My Store" - shown only to somebody who has one. Two independent signals,
 * and either one is enough:
 *
 *   1. This device holds a seller token. Free: no request, so the button is
 *      revealed immediately and nothing moves at all.
 *   2. The signed-in customer's own email owns a store. That needs the
 *      backend, so it lands after first paint - which is why the button's box
 *      is reserved in the markup instead of being created here.
 *
 * Signal 1 is also why the old "Go to seller dashboard" link is gone. It was
 * this same condition wearing different words, sitting two lines below a
 * button that pointed at the same page - and the pair could disagree on
 * screen, because they were answering different questions. Folding it in keeps
 * the case it existed for: a seller whose store is registered under a
 * different address from their shopper account.
 *
 * Nobody else sees anything here. Create Store is no longer offered on this
 * page at all.
 */
function showStoreLink(storeName) {
  const link = document.getElementById('store-link');
  if (!link) return;
  if (storeName) link.setAttribute('title', storeName);
  link.classList.add('is-visible');
}

/**
 * The backend decides signal 2, and it checks the signed-in customer's OWN
 * address - never one supplied by the page - so this cannot be walked to learn
 * which addresses belong to vendors.
 */
async function resolveStoreLink() {
  const link = document.getElementById('store-link');
  if (!link || link.classList.contains('is-visible')) return;  // signal 1 settled it
  let res;
  try {
    res = await Api.post('getCustomerStore', { token: CustomerAuth.getToken() });
  } catch (e) {
    return;  // stays hidden - the honest answer when we cannot tell
  }
  if (!res || !res.ok || !res.hasStore) return;
  showStoreLink(res.storeName);
}

/* ---------- Profile ---------- */

function renderProfile() {
  document.getElementById('profile-name').textContent = currentCustomer.name || '';
  document.getElementById('profile-email').textContent = currentCustomer.email || '';
  document.getElementById('profile-phone').textContent = currentCustomer.phone || '';
}

function toggleProfileEdit(editing) {
  document.getElementById('profile-view').classList.toggle('hidden', editing);
  document.getElementById('profile-form').classList.toggle('hidden', !editing);
  if (editing) {
    document.getElementById('profile-name-input').value = currentCustomer.name || '';
    document.getElementById('profile-phone-input').value = currentCustomer.phone || '';
    document.getElementById('profile-error').textContent = '';
    // Watched AFTER the fields are filled - snapshotting an empty form and then
    // populating it would read as unsaved work the moment Edit was tapped.
    UnsavedGuard.watch(document.getElementById('profile-form'));
  } else {
    // Cancel is a decision, not an abandonment.
    UnsavedGuard.release(document.getElementById('profile-form'));
  }
}

async function onSaveProfile(e) {
  e.preventDefault();
  const errorEl = document.getElementById('profile-error');
  errorEl.textContent = '';
  const name = document.getElementById('profile-name-input').value.trim();
  const phone = document.getElementById('profile-phone-input').value.trim();
  if (!name) {
    errorEl.textContent = 'Please enter your name.';
    return;
  }
  // Optional since Oct 2026 - asked at checkout when something is delivered.
  if (phone && !isCustomerPhoneValid(phone)) {
    errorEl.textContent = 'Local phone numbers must start with 730 or 630. For an overseas number, include your country code (e.g. +64…).';
    return;
  }
  const btn = e.target.querySelector('button[type="submit"]');
  const busyDone = setButtonBusy(btn, 'Saving');
  const res = await Api.post('updateCustomerProfile', { token: CustomerAuth.getToken(), name, phone });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not save your changes.';
    return;
  }
  currentCustomer = res.customer;
  UnsavedGuard.markSaved(document.getElementById('profile-form'));
  CustomerAuth.saveSession(CustomerAuth.getToken(), currentCustomer);
  renderProfile();
  toggleProfileEdit(false);
}

async function onLogout() {
  // Feedback on the very first frame. Even with the grace period in
  // CustomerAuth.logout, a second of silence after a tap reads as a dead
  // button - which is exactly how this was reported.
  const btn = document.getElementById('customer-logout');
  setButtonBusy(btn, 'Logging out');   // the page goes to Home when done
  await CustomerAuth.logout();
  window.location.href = 'index.html';
}

/* ---------- Orders & bookings ----------
 *
 * One list per section, fetched once and then filtered in memory: the whole
 * set is already here, so a filter tap is a re-render, not a request. Only
 * "Archived" goes back to the backend, because archived rows are deliberately
 * not in the default payload.
 *
 * What may be edited or removed is decided by the backend, which sends canEdit
 * and canArchive per row. This file only draws them. That split matters: a
 * button hidden here is a courtesy, not a rule - the same conditions are
 * re-checked server-side on every write, so a crafted request gets the same
 * refusal an honest one would.
 */

let allOrders = [];
let allBookings = [];
let ordersFilter = 'All';
let bookingsFilter = 'All';
let archivedOrdersLoaded = false;
let archivedBookingsLoaded = false;
// Guards against a double-tap sending two writes for the same record.
const pending = {};

const ARCHIVED = 'Archived';

/* ---------- Orders ---------- */

async function loadOrders(opts) {
  const statusEl = document.getElementById('orders-status');
  const listEl = document.getElementById('orders-list');
  const stop = startLoadingMessage(statusEl);
  const includeArchived = !!(opts && opts.includeArchived);
  const res = await Api.post('listCustomerOrders', {
    token: CustomerAuth.getToken(),
    includeArchived: includeArchived
  });
  stop();
  if (!res.ok) {
    listEl.innerHTML = '';
    showLoadFailedMessage(statusEl);
    return;
  }
  if (includeArchived) archivedOrdersLoaded = true;
  // Hidden until the backend says drivers are switched on (an older backend
  // sends nothing, so it stays hidden).
  const drive = document.getElementById('cust-drive-link');
  if (drive) drive.hidden = res.driversOpen !== true;
  allOrders = res.orders || [];
  renderOrderFilters();
  renderOrders();
}

/* ---------- Summary (Oct 2026 dashboard modernisation) ----------
 * Counted from the order list already on the page - no extra request. "Need
 * you" comes from the order room (room.todo, decided on the server by the
 * same rules the room uses), so it only counts real next steps. */
const TODO_TEXT = {
  submitPayment: 'send your payment details',
  confirmReceipt: 'confirm you received it, or report a problem',
  confirmRefund: 'confirm the refund arrived'
};

function isActiveOrder(o) { return !o.archived && o.status !== 'Fulfilled' && o.status !== 'Cancelled'; }

function renderSummary() {
  const live = allOrders.filter((o) => !o.archived);
  const todo = live.filter((o) => o.room && o.room.todo);
  document.getElementById('cust-kpi-active').textContent = live.filter(isActiveOrder).length;
  document.getElementById('cust-kpi-todo').textContent = todo.length;
  document.getElementById('cust-kpi-done').textContent = live.filter((o) => o.status === 'Fulfilled').length;
  document.getElementById('cust-kpi-carts').textContent = typeof cartStoreSlugs === 'function' ? cartStoreSlugs().length : 0;
  document.getElementById('cust-kpi-todo-sub').textContent = todo.length ? 'Tap to see what to do' : 'Nothing waiting for you';
}

const SUMMARY_FILTERS = { active: 'Active', todo: 'Needs you' };

/** A summary card was tapped: show those orders in the list below. */
function showOrders(key) {
  ordersFilter = SUMMARY_FILTERS[key] || key;
  renderOrderFilters();
  renderOrders();
  document.querySelector('.dash-section--orders').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * "Buy again": the order's items go back into that store's cart on this
 * device, then the cart opens. Prices and stock are checked again by the
 * server at checkout (actionCreateOrder), so an old price is never charged.
 */
function onBuyAgain(e) {
  const btn = e.target.closest('[data-buy-again]');
  if (!btn) return;
  const o = allOrders.find((x) => x.orderId === btn.dataset.buyAgain);
  if (!o || !Array.isArray(o.items) || !o.items.length || typeof Cart === 'undefined') return;
  o.items.forEach((l) => {
    if (!l || !l.variantId) return;
    Cart.addItem(o.storeSlug, { variantId: l.variantId, productId: l.productId, label: l.label, unitPrice: Number(l.unitPrice) || 0, qty: Number(l.qty) || 1 });
  });
  window.location.href = 'cart.html?store=' + encodeURIComponent(o.storeSlug);
}

// Only the statuses this customer actually has, so the row never fills with
// tabs that lead nowhere. Archived is offered once there is something in it,
// or once they have archived something this session.
function renderOrderFilters() {
  const present = [];
  allOrders.forEach((o) => {
    if (o.archived) return;
    if (o.status && present.indexOf(o.status) === -1) present.push(o.status);
  });
  const hasArchived = archivedOrdersLoaded ? allOrders.some((o) => o.archived) : true;
  // A summary card's filter shows as its own tab while it is the one in use.
  const summary = Object.values(SUMMARY_FILTERS).indexOf(ordersFilter) !== -1 ? [ordersFilter] : [];
  renderFilters('orders-filters', ['All'].concat(summary, present, hasArchived ? [ARCHIVED] : []),
    ordersFilter, (v) => {
      ordersFilter = v;
      // Archived rows are not in the default payload, so the first visit to
      // that tab needs one fetch. After that it is in memory like the rest.
      if (v === ARCHIVED && !archivedOrdersLoaded) {
        loadOrders({ includeArchived: true });
        return;
      }
      renderOrderFilters();
      renderOrders();
    });
}

function visibleOrders() {
  if (ordersFilter === ARCHIVED) return allOrders.filter((o) => o.archived);
  const live = allOrders.filter((o) => !o.archived);
  if (ordersFilter === 'Active') return live.filter(isActiveOrder);
  if (ordersFilter === 'Needs you') return live.filter((o) => o.room && o.room.todo);
  return ordersFilter === 'All' ? live : live.filter((o) => o.status === ordersFilter);
}

function renderOrders() {
  renderSummary();
  const statusEl = document.getElementById('orders-status');
  const listEl = document.getElementById('orders-list');
  const rows = visibleOrders();
  if (rows.length === 0) {
    listEl.innerHTML = '';
    statusEl.textContent = allOrders.length === 0
      ? 'No orders yet.'
      : (ordersFilter === ARCHIVED ? 'Nothing removed from your list.' : `No ${ordersFilter.toLowerCase()} orders.`);
    return;
  }
  statusEl.textContent = '';
  listEl.innerHTML = rows.map(orderRow).join('');
}

/**
 * One order, as three aligned lines rather than four ragged ones.
 *
 *   Bong Store                          $86.50
 *   16 Sep 2026 · 1 x Rice 10kg, 2 x Cooking oil 2L
 *   [Pending Payment]                    [Edit]
 *
 * The date is new. It was always in the payload and never shown, which left a
 * shopper unable to tell last week's order from one in August - while the
 * widest text on a finished row was a sentence saying it could not be edited.
 *
 * Everything stays inside .dash-item-main because the inline editor replaces
 * that element's contents wholesale (see openEditor) and expects the form to
 * take the whole row.
 */
function orderRow(o) {
  const id = escapeHtml(o.orderId);
  const meta = [dashDate(o.createdAt), o.itemsSummary].filter(Boolean)
    .map((part) => escapeHtml(part)).join(' · ');
  return `
    <div class="dash-item" data-order-id="${id}">
      <div class="dash-item-main">
        <div class="dash-item-head">
          <strong class="dash-item-title">${escapeHtml(shortStoreName(o.storeName) || o.storeSlug || 'Store')}</strong>
          <strong class="dash-item-amount">${formatMoney(o.total)}</strong>
        </div>
        ${meta ? `<p class="dash-item-meta">${meta}</p>` : ''}
        <div class="dash-item-foot">
          ${statusPill(o.status)}
          ${dashActions(o.archived, o.canEdit, o.canArchive, 'order', id)}
        </div>
        ${orderRoomLink(o)}
        <p class="dash-item-error form-error" id="order-error-${id}" role="alert"></p>
      </div>
    </div>`;
}

/** Link to the order's room (Transactions.gs) - only when rooms are on for that store - and "Buy again". */
function orderRoomLink(o) {
  const again = Array.isArray(o.items) && o.items.length && (o.status === 'Fulfilled' || o.status === 'Cancelled')
    ? `<button type="button" class="btn btn-small dash-buy-again" data-buy-again="${escapeHtml(o.orderId)}">Buy again</button>` : '';
  const review = o.status === 'Fulfilled' ? reviewLinks(o.items, o.storeSlug) : '';
  if (!o.room) return again || review ? `<p class="dash-item-room">${again} ${review}</p>` : '';
  const unread = o.room.unread > 0 ? ` <span class="order-room-badge" aria-label="${o.room.unread} new">${o.room.unread}</span>` : '';
  const todo = o.room.todo ? `<strong>Needs you: ${escapeHtml(TODO_TEXT[o.room.todo] || '')}.</strong> ` : '';
  const stage = o.room.stage || todo ? `<span class="order-room-stage${o.room.dispute ? ' order-room-problem' : ''}">${todo}${escapeHtml(o.room.stage || '')}</span>` : '';
  return `<p class="dash-item-room"><a class="btn btn-small order-room-link" href="order-room.html?order=${encodeURIComponent(o.orderId)}&amp;as=buyer">Order room: payment, messages, receipt${unread}</a> ${again} ${review}${stage}</p>`;
}

/**
 * "16 Sep 2026". Returns '' for a missing or unparseable date rather than
 * "Invalid Date", so a malformed row loses the date and keeps the order.
 */
function dashDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * The status as a pill instead of grey text floating bottom-right, where it
 * wrapped under the price on a phone.
 *
 * Colour is never the only signal - the pill always carries the word, so it
 * reads the same in greyscale, and every tint takes --color-ink for at least
 * 12:1 contrast rather than tinted text on a tinted ground.
 */
function statusPill(status) {
  const text = String(status || '').trim();
  if (!text) return '<span class="dash-status-gap"></span>';
  const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `<span class="dash-status dash-status--${escapeAttr(slug)}">${escapeHtml(text)}</span>`;
}

/* ---------- Bookings ---------- */

async function loadBookings(opts) {
  const statusEl = document.getElementById('bookings-status');
  const listEl = document.getElementById('bookings-list');
  const stop = startLoadingMessage(statusEl);
  const includeArchived = !!(opts && opts.includeArchived);
  const res = await Api.post('listCustomerBookings', {
    token: CustomerAuth.getToken(),
    includeArchived: includeArchived
  });
  stop();
  if (!res.ok) {
    listEl.innerHTML = '';
    showLoadFailedMessage(statusEl);
    return;
  }
  if (includeArchived) archivedBookingsLoaded = true;
  allBookings = res.bookings || [];
  renderBookingFilters();
  renderBookings();
  // From "See your request" or an email: the list above has pushed this section down since the page opened.
  if (location.hash === '#my-bookings' && !opts) document.getElementById('my-bookings').scrollIntoView({ block: 'start' });
}

function renderBookingFilters() {
  const present = [];
  allBookings.forEach((b) => {
    if (b.archived) return;
    if (b.status && present.indexOf(b.status) === -1) present.push(b.status);
  });
  const hasArchived = archivedBookingsLoaded ? allBookings.some((b) => b.archived) : true;
  renderFilters('bookings-filters', ['All'].concat(present, hasArchived ? [ARCHIVED] : []),
    bookingsFilter, (v) => {
      bookingsFilter = v;
      if (v === ARCHIVED && !archivedBookingsLoaded) {
        loadBookings({ includeArchived: true });
        return;
      }
      renderBookingFilters();
      renderBookings();
    });
}

function visibleBookings() {
  if (bookingsFilter === ARCHIVED) return allBookings.filter((b) => b.archived);
  const live = allBookings.filter((b) => !b.archived);
  return bookingsFilter === 'All' ? live : live.filter((b) => b.status === bookingsFilter);
}

function renderBookings() {
  const statusEl = document.getElementById('bookings-status');
  const listEl = document.getElementById('bookings-list');
  const rows = visibleBookings();
  if (rows.length === 0) {
    listEl.innerHTML = '';
    statusEl.textContent = allBookings.length === 0
      ? 'No bookings yet.'
      : (bookingsFilter === ARCHIVED ? 'Nothing removed from your list.' : `No ${bookingsFilter.toLowerCase()} bookings.`);
    return;
  }
  statusEl.textContent = '';
  listEl.innerHTML = rows.map(bookingRow).join('');
}

function bookingRow(b) {
  const id = escapeHtml(b.bookingId);
  const cost = b.total ? formatMoney(b.total) : b.ratePrice ? `${b.rateLabel}, ${formatMoney(b.ratePrice)}` : '';
  const open = b.status === 'Pending' || b.status === 'Confirmed';
  const meta = [escapeHtml(shortStoreName(b.storeName) || b.storeSlug || ''), escapeHtml(bookingWhenText(b)), escapeHtml(cost)]
    .filter(Boolean).join(' · ');
  return `
    <div class="dash-item" data-booking-id="${id}">
      <div class="dash-item-main">
        <div class="dash-item-head">
          <strong class="dash-item-title">${escapeHtml(b.productName || 'Booking')}</strong>
        </div>
        ${meta ? `<p class="dash-item-meta">${meta}</p>` : ''}
        <div class="dash-item-foot">
          ${statusPill(b.status)}
          ${dashActions(b.archived, b.canEdit, b.canArchive, 'booking', id)}
        </div>
        ${open ? `<p class="dash-item-meta">${b.status === 'Pending' ? 'Waiting for the seller to say yes or no. ' : ''}To cancel, <a href="store.html?store=${encodeURIComponent(b.storeSlug)}">message the seller</a>.</p>` : ''}
        <p class="dash-item-error form-error" id="booking-error-${id}" role="alert"></p>
      </div>
    </div>`;
}

/* ---------- Shared bits ---------- */

// Plain buttons in the existing .btn/.btn-small style - no new component, and
// nothing shown that the backend has not said is allowed.
/**
 * Says something only when there is something to do.
 *
 * A row that can be neither edited nor removed used to carry "This order can no
 * longer be edited." - the widest text on the row, a negative, and repeated
 * down the whole list. The status pill beside it already says Paid or
 * Fulfilled, which IS the reason it is locked.
 *
 * Nothing about what may be done changed: the flags still come from the
 * backend, and trying to edit a locked order still fails there with that exact
 * sentence, which is where it is actually useful.
 */
function dashActions(archived, canEdit, canArchive, kind, id) {
  if (archived) {
    return `<p class="dash-item-actions">
      <button type="button" class="btn btn-small" data-restore="${kind}" data-id="${id}">Put back</button>
    </p>`;
  }
  const parts = [];
  if (canEdit) parts.push(`<button type="button" class="btn btn-small" data-edit="${kind}" data-id="${id}">Edit</button>`);
  if (canArchive) parts.push(`<button type="button" class="btn btn-small" data-archive="${kind}" data-id="${id}">Remove</button>`);
  if (parts.length === 0) return '';
  return `<p class="dash-item-actions">${parts.join(' ')}</p>`;
}

function renderFilters(containerId, values, active, onPick) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = values.map((v) => `
    <button type="button" class="dash-filter${v === active ? ' is-active' : ''}"
            data-filter="${escapeHtml(v)}" aria-pressed="${v === active ? 'true' : 'false'}">${escapeHtml(v)}</button>
  `).join('');
  el.onclick = (e) => {
    const btn = e.target.closest('.dash-filter');
    if (btn) onPick(btn.dataset.filter);
  };
}

// One delegated listener for both lists, bound once - the rows are re-rendered
// constantly and per-row listeners would be re-attached on every filter tap.
function wireDashActions() {
  document.addEventListener('click', (e) => {
    const edit = e.target.closest('[data-edit]');
    if (edit) return openEditForm(edit.dataset.edit, edit.dataset.id);
    const archive = e.target.closest('[data-archive]');
    if (archive) return onArchive(archive.dataset.archive, archive.dataset.id, true);
    const restore = e.target.closest('[data-restore]');
    if (restore) return onArchive(restore.dataset.restore, restore.dataset.id, false);
    const cancel = e.target.closest('[data-cancel-edit]');
    if (cancel) return (kindOf(cancel) === 'order' ? renderOrders() : renderBookings());
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-edit-form]');
    if (form) onSaveEdit(e, form);
  });
}

const kindOf = (el) => el.getAttribute('data-cancel-edit');

/**
 * Replaces the row's body with a small inline form. Inline rather than a modal
 * because the Account page has no modal of its own, and adding one for two
 * fields would be a new component where an existing pattern (the profile
 * editor directly above, which also swaps view for form in place) already
 * does the job.
 */
function openEditForm(kind, id) {
  const isOrder = kind === 'order';
  const rec = isOrder
    ? allOrders.find((o) => o.orderId === id)
    : allBookings.find((b) => b.bookingId === id);
  if (!rec) return;

  const row = document.querySelector(isOrder ? `[data-order-id="${CSS.escape(id)}"]` : `[data-booking-id="${CSS.escape(id)}"]`);
  if (!row) return;
  const main = row.querySelector('.dash-item-main');

  const common = `
    <label class="sr-only" for="edit-name-${escapeAttr(id)}">Your name</label>
    <input id="edit-name-${escapeAttr(id)}" name="customerName" class="dash-edit-input" placeholder="Your name" value="${escapeHtml(rec.customerName || '')}" required>
    <label class="sr-only" for="edit-phone-${escapeAttr(id)}">Phone number</label>
    <input id="edit-phone-${escapeAttr(id)}" name="customerPhone" class="dash-edit-input" placeholder="Phone number" inputmode="tel" value="${escapeHtml(rec.customerPhone || '')}" required>`;

  const specific = isOrder
    ? `<label class="sr-only" for="edit-island-${escapeAttr(id)}">Island</label>
       <input id="edit-island-${escapeAttr(id)}" name="island" class="dash-edit-input" placeholder="Island" value="${escapeHtml(rec.island || '')}">
       <label class="sr-only" for="edit-village-${escapeAttr(id)}">Village</label>
       <input id="edit-village-${escapeAttr(id)}" name="village" class="dash-edit-input" placeholder="Village" value="${escapeHtml(rec.village || '')}">`
    : rec.service
    ? `<label class="dash-edit-label" for="edit-start-${escapeAttr(id)}">Day</label>
       <input id="edit-start-${escapeAttr(id)}" name="startDate" class="dash-edit-input" type="date" value="${escapeHtml(rec.startDate || '')}" required>
       <label class="dash-edit-label" for="edit-time-${escapeAttr(id)}">Time (optional)</label>
       <input id="edit-time-${escapeAttr(id)}" name="startTime" class="dash-edit-input" type="time" value="${escapeHtml(rec.startTime || '')}">`
    : `<label class="dash-edit-label" for="edit-start-${escapeAttr(id)}">Pick-up date</label>
       <input id="edit-start-${escapeAttr(id)}" name="startDate" class="dash-edit-input" type="date" value="${escapeHtml(rec.startDate || '')}" required>
       <label class="dash-edit-label" for="edit-end-${escapeAttr(id)}">Return date</label>
       <input id="edit-end-${escapeAttr(id)}" name="endDate" class="dash-edit-input" type="date" value="${escapeHtml(rec.endDate || '')}" required>`;

  main.innerHTML = `
    <form class="dash-edit-form" data-edit-form data-kind="${escapeAttr(kind)}" data-id="${escapeAttr(id)}">
      ${common}
      ${specific}
      <label class="sr-only" for="edit-notes-${id}">Notes</label>
      <textarea id="edit-notes-${id}" name="notes" class="dash-edit-input" placeholder="Notes (optional)">${escapeHtml(rec.notes || '')}</textarea>
      <p class="dash-edit-actions">
        <button type="submit" class="btn btn-primary btn-small">Save</button>
        <button type="button" class="btn btn-small" data-cancel-edit="${kind}">Cancel</button>
      </p>
      <p class="form-error" data-edit-error role="alert"></p>
    </form>`;
  main.querySelector('.dash-edit-input').focus();
}

async function onSaveEdit(e, form) {
  e.preventDefault();
  const kind = form.dataset.kind;
  const id = form.dataset.id;
  const errorEl = form.querySelector('[data-edit-error]');
  const submit = form.querySelector('button[type="submit"]');
  errorEl.textContent = '';

  const key = `${kind}:${id}`;
  if (pending[key]) return;
  pending[key] = true;
  submit.disabled = true;

  const fd = new FormData(form);
  const payload = { token: CustomerAuth.getToken() };
  fd.forEach((v, k) => { payload[k] = String(v).trim(); });

  const isOrder = kind === 'order';
  if (isOrder) payload.orderId = id; else payload.bookingId = id;

  const res = await Api.post(isOrder ? 'updateCustomerOrder' : 'updateCustomerBooking', payload);
  pending[key] = false;
  submit.disabled = false;

  if (!res.ok) {
    // The backend's message is the honest one - it knows the status now, and
    // this page may have been open for a while.
    errorEl.textContent = res.error || 'Could not save your changes.';
    return;
  }

  await showOrderSentPopup('Saved', 900);
  if (isOrder) await loadOrders({ includeArchived: archivedOrdersLoaded });
  else await loadBookings({ includeArchived: archivedBookingsLoaded });
}

async function onArchive(kind, id, archived) {
  const isOrder = kind === 'order';
  if (archived) {
    const what = isOrder ? 'order' : 'booking';
    const yes = confirm(
      `Remove this ${what} from your account history? The transaction stays securely recorded, ` +
      `and the store still sees it - it just leaves your list. You can put it back from the Archived filter.`);
    if (!yes) return;
  }

  const key = `${kind}:${id}`;
  if (pending[key]) return;
  pending[key] = true;

  const payload = { token: CustomerAuth.getToken(), archived: archived };
  if (isOrder) payload.orderId = id; else payload.bookingId = id;
  const res = await Api.post(isOrder ? 'setCustomerOrderArchived' : 'setCustomerBookingArchived', payload);
  pending[key] = false;

  if (!res.ok) {
    const errorEl = document.getElementById(`${isOrder ? 'order' : 'booking'}-error-${id}`);
    if (errorEl) errorEl.textContent = res.error || 'Could not update this record.';
    return;
  }

  await showOrderSentPopup(archived ? 'Removed from your list' : 'Put back', 900);
  if (isOrder) await loadOrders({ includeArchived: archivedOrdersLoaded });
  else await loadBookings({ includeArchived: archivedBookingsLoaded });
}


/**
 * The build this phone is actually running, for when someone reports a problem.
 *
 * Read from the SERVICE WORKER rather than from anything this page knows. An
 * installed app can be running a worker several releases behind the HTML a
 * fresh browser would fetch, and that gap is precisely the situation a person
 * on the phone is in when they call. A number this page hard-coded would report
 * the build we wish they had.
 *
 * Silent when there is no worker - a line reading "unknown" invites a question
 * nobody can answer.
 */
function showAppVersion() {
  const el = document.getElementById('app-version');
  if (!el || typeof MwaketeVersion === 'undefined') return;
  MwaketeVersion.get().then((v) => {
    if (v) el.textContent = 'Mwakete ' + v;
  }).catch(() => {});
}

/* ---- Promotional email consent (Marketing.gs). Off unless ticked here. ---- */

async function loadMarketingOptIn() {
  const wrap = document.getElementById('marketing-optin');
  const box = document.getElementById('marketing-optin-box');
  if (!wrap || !box) return;
  let res;
  try { res = await Api.post('getMarketingPreference', { token: CustomerAuth.getToken() }); } catch (e) { return; }
  if (!res || !res.ok) return;   // older backend or signed out: just leave it hidden
  box.checked = !!res.optIn;
  wrap.hidden = false;
  box.addEventListener('change', async () => {
    const status = document.getElementById('marketing-optin-status');
    const want = box.checked;
    box.disabled = true;
    let r;
    try { r = await Api.post('setMarketingPreference', { token: CustomerAuth.getToken(), optIn: want }); } catch (e) { r = null; }
    box.disabled = false;
    if (r && r.ok) {
      status.textContent = want ? 'Done - we will email you new products and news.' : 'Done - no more promotional emails.';
    } else {
      box.checked = !want;
      status.textContent = 'Could not save that. Please try again.';
    }
  });
}

/* ---- Favourite stores + in-app Notification Centre (Engagement.gs) ---- */

function cesnTimeLabel(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + ' min ago';
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + (hrs === 1 ? ' hour ago' : ' hours ago');
  const days = Math.round(hrs / 24);
  if (days < 7) return days + (days === 1 ? ' day ago' : ' days ago');
  return d.toLocaleDateString();
}

async function loadFavouriteStores() {
  const section = document.getElementById('fav-stores');
  if (!section) return;
  let res;
  try { res = await Api.post('getFavouriteStores', { token: CustomerAuth.getToken() }); } catch (e) { return; }
  if (!res || !res.ok) return;    // older backend / signed out: stay hidden
  section.hidden = false;
  renderFavourites(res.stores || []);
  const list = document.getElementById('fav-list');
  if (list && !list.dataset.wired) {
    list.dataset.wired = '1';
    list.addEventListener('click', onFavouriteClick);
    list.addEventListener('change', onFavouriteNotifyToggle);
  }
}

function renderFavourites(stores) {
  const list = document.getElementById('fav-list');
  const status = document.getElementById('fav-stores-status');
  if (!list) return;
  if (!stores.length) {
    list.innerHTML = '';
    status.textContent = 'You are not following any stores yet. Open a store and tap Follow.';
    return;
  }
  status.textContent = '';
  list.innerHTML = stores.map((s) => {
    const loc = [s.village, s.island].filter(Boolean).map((p) => escapeHtml(p)).join(', ');
    const logo = s.logoUrl
      ? `<img class="fav-logo" src="${escapeHtml(optimizedImageUrl(s.logoUrl, 96))}" alt="" loading="lazy">`
      : '<span class="fav-logo fav-logo--blank" aria-hidden="true"></span>';
    return `<li class="fav-item" data-slug="${escapeHtml(s.storeSlug)}">
      <a class="fav-open" href="store.html?store=${encodeURIComponent(s.storeSlug)}">${logo}<span class="fav-text"><span class="fav-name">${escapeHtml(s.storeName)}</span>${loc ? `<span class="fav-loc">${loc}</span>` : ''}</span></a>
      <div class="fav-controls">
        <label class="fav-notify"><input type="checkbox" class="fav-notify-box"${s.notifyOn ? ' checked' : ''}> <span>Notify me</span></label>
        <button type="button" class="btn btn-outline btn-small fav-unfollow">Unfollow</button>
      </div>
    </li>`;
  }).join('');
}

async function onFavouriteClick(e) {
  const btn = e.target.closest('.fav-unfollow');
  if (!btn) return;
  const li = btn.closest('.fav-item');
  const slug = li && li.dataset.slug;
  if (!slug) return;
  btn.disabled = true;
  let res;
  try { res = await Api.post('unfollowStore', { token: CustomerAuth.getToken(), storeSlug: slug }); } catch (err) { res = null; }
  if (res && res.ok) { li.remove(); if (!document.querySelectorAll('.fav-item').length) renderFavourites([]); }
  else btn.disabled = false;
}

async function onFavouriteNotifyToggle(e) {
  const box = e.target.closest('.fav-notify-box');
  if (!box) return;
  const li = box.closest('.fav-item');
  const slug = li && li.dataset.slug;
  if (!slug) return;
  const want = box.checked;
  box.disabled = true;
  let res;
  try { res = await Api.post('setStoreNotifyPreference', { token: CustomerAuth.getToken(), storeSlug: slug, notifyOn: want }); } catch (err) { res = null; }
  box.disabled = false;
  if (!res || !res.ok) box.checked = !want;
}

async function loadNotifications() {
  const section = document.getElementById('notif-centre');
  if (!section) return;
  let res;
  try { res = await Api.post('getNotifications', { token: CustomerAuth.getToken() }); } catch (e) { return; }
  if (!res || !res.ok) return;    // older backend / signed out: stay hidden
  section.hidden = false;
  renderNotifications(res);
  setupPushButton();
  const markAll = document.getElementById('notif-mark-all');
  if (markAll && !markAll.dataset.wired) { markAll.dataset.wired = '1'; markAll.addEventListener('click', onMarkAllNotifications); }
  const list = document.getElementById('notif-list');
  if (list && !list.dataset.wired) { list.dataset.wired = '1'; list.addEventListener('click', onNotificationClick); }
}

function renderNotifications(res) {
  const list = document.getElementById('notif-list');
  const status = document.getElementById('notif-status');
  const unreadEl = document.getElementById('notif-unread');
  const markAll = document.getElementById('notif-mark-all');
  if (!list) return;
  const items = res.notifications || [];
  const unread = res.unread || 0;
  if (unreadEl) { unreadEl.hidden = unread === 0; unreadEl.textContent = unread ? unread + ' new' : ''; }
  if (markAll) markAll.hidden = unread === 0;
  if (!items.length) { list.innerHTML = ''; status.textContent = 'No notifications yet.'; return; }
  status.textContent = '';
  list.innerHTML = items.map((nf) => {
    const img = nf.imageUrl ? `<img class="notif-img" src="${escapeHtml(optimizedImageUrl(nf.imageUrl, 96))}" alt="" loading="lazy">` : '';
    const inner = `${img}<span class="notif-text"><span class="notif-title">${escapeHtml(nf.title || '')}</span>${nf.body ? `<span class="notif-body">${escapeHtml(nf.body)}</span>` : ''}<span class="notif-time">${escapeHtml(cesnTimeLabel(nf.createdAt))}</span></span>`;
    const cls = 'notif-item' + (nf.read ? '' : ' is-unread');
    return nf.deepLink
      ? `<li class="${cls}" data-id="${escapeHtml(nf.id)}"><a class="notif-link" href="${escapeHtml(nf.deepLink)}">${inner}</a></li>`
      : `<li class="${cls}" data-id="${escapeHtml(nf.id)}">${inner}</li>`;
  }).join('');
}

async function onMarkAllNotifications() {
  let res;
  try { res = await Api.post('markNotificationRead', { token: CustomerAuth.getToken(), all: true }); } catch (e) { res = null; }
  if (res && res.ok) renderNotifications(res);
}

// Clicking a notification marks it read (best-effort); navigation, if any,
// proceeds via the link.
function onNotificationClick(e) {
  const li = e.target.closest('.notif-item');
  if (!li || !li.classList.contains('is-unread')) return;
  const id = li.dataset.id;
  li.classList.remove('is-unread');
  try { Api.post('markNotificationRead', { token: CustomerAuth.getToken(), notificationId: id }); } catch (err) { /* best effort */ }
}

// Web Push opt-in (push-register.js). Dormant unless the owner configured push
// (APP_CONFIG.PUSH_CONFIG) and the browser supports it; otherwise the button
// never shows and no Firebase code loads.
function setupPushButton() {
  const btn = document.getElementById('notif-enable-push');
  const status = document.getElementById('notif-push-status');
  if (!btn || typeof MwaketePush === 'undefined' || !MwaketePush.supported()) return;
  const st = MwaketePush.status();
  if (st === 'granted') { btn.hidden = true; return; }
  if (st === 'denied') { btn.hidden = true; if (status) status.textContent = 'Notifications are blocked in your browser settings.'; return; }
  btn.hidden = false;
  if (btn.dataset.wired) return;
  btn.dataset.wired = '1';
  btn.addEventListener('click', async () => {
    btn.disabled = true; if (status) status.textContent = 'Turning on notifications…';
    let r; try { r = await MwaketePush.enable(); } catch (e) { r = null; }
    btn.disabled = false;
    if (r && r.ok) { btn.hidden = true; if (status) status.textContent = 'Notifications are on for this device.'; }
    else if (r && (r.reason === 'denied' || r.reason === 'default')) { btn.hidden = true; if (status) status.textContent = 'You chose not to allow notifications.'; }
    else { if (status) status.textContent = 'Could not turn on notifications. Please try again.'; }
  });
}
