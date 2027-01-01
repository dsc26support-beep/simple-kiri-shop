document.addEventListener('DOMContentLoaded', init);

const STORE_TYPE_LABEL = { wholesaler: 'Wholesaler / Distributor', distributor: 'Wholesaler / Distributor', retailer: 'Retailer' };

async function init() {
  const owner = await Auth.guardOwnerAuth();
  if (!owner) return;
  Auth.showWholesalePendingNotice(owner);

  document.getElementById('store-name-label').textContent = shortStoreName(owner.storeName);
  document.getElementById('welcome-name').textContent = `, ${owner.storeName}`;
  document.getElementById('dash-greeting').textContent = greeting();
  document.getElementById('storefront-link').href = `../store.html?store=${encodeURIComponent(owner.storeSlug)}`;


  renderStoreToggle(owner.status);
  document.getElementById('store-status-toggle').addEventListener('click', onToggleStoreStatus);

  if (owner.isAdmin) {
    document.getElementById('admin-link-wrap').classList.remove('hidden');
  }

  document.getElementById('dash-period').addEventListener('change', (e) => loadSummary(Number(e.target.value)));
  await loadSummary(7);
  loadEngagement();
}

/**
 * Customer engagement audiences (Engagement.gs). Followers / likers /
 * purchasers / marketing subscribers of THIS store, de-duplicated by customer.
 * Feature-detected: an older backend leaves the panel hidden.
 */
async function loadEngagement() {
  const panel = document.getElementById('dash-engagement');
  if (!panel) return;
  let res;
  try { res = await Api.post('getStoreEngagementAudiences', { token: Auth.getToken() }); } catch (e) { return; }
  if (!res || !res.ok) return;
  panel.hidden = false;
  const c = res.counts || {};
  const facts = document.getElementById('dash-engagement-counts');
  const pair = (label, n) => `<div class="dash-fact"><dt>${label}</dt><dd>${Number(n || 0)}</dd></div>`;
  facts.innerHTML = pair('Followers', c.followers) + pair('Likes', c.likers) + pair('Purchasers', c.purchasers) + pair('Marketing subscribers', c.subscribers);
  const list = document.getElementById('dash-engagement-list');
  const status = document.getElementById('dash-engagement-status');
  const people = res.audience || [];
  if (!people.length) { list.innerHTML = ''; status.textContent = 'No followers or likes yet. Share your store link to grow your audience.'; return; }
  status.textContent = (res.total || people.length) + ' customer' + ((res.total || people.length) === 1 ? '' : 's') + ' engaged with your store.';
  const chip = (on, label) => on ? `<span class="engage-chip engage-chip--${label.toLowerCase()}">${label}</span>` : '';
  list.innerHTML = people.map((p) => `<li class="engage-row">
    <span class="engage-name">${escapeHtml(p.name || 'Shopper')}</span>
    <span class="engage-chips">${chip(p.follower, 'Follower')}${chip(p.liker, 'Liker')}${chip(p.purchaser, 'Buyer')}${chip(p.subscriber, 'Subscriber')}</span>
  </li>`).join('');
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/**
 * One request for the whole page (Dashboards.gs getSellerDashboard), computed
 * on the server from ALL of this store's orders and stock - the old page asked
 * for three lists and counted only the first 100 orders. The Messages badge
 * still comes from owner-nav.js (getUnreadCount).
 */
async function loadSummary(days) {
  const statusEl = document.getElementById('dash-status');
  const stopLoading = startLoadingMessage(statusEl);
  // This store's last summary, kept on this device, is shown at once and then
  // replaced by the fresh one. Keyed by store; dropped at log-out (auth.js).
  const owner = (typeof Auth !== 'undefined' && Auth.getOwner && Auth.getOwner()) || {};
  const keptKey = 'seller:' + (owner.storeSlug || 'me') + ':' + days;
  const kept = Api.recall(keptKey);
  if (kept) {
    stopLoading();
    statusEl.textContent = 'Updating…';
    paintSummary(kept);
  }
  const res = await Api.post('getSellerDashboard', { token: Auth.getToken(), days });
  stopLoading();
  if (kept && res.ok && res.kpis) {
    statusEl.textContent = '';
    if (Api.remember(keptKey, res)) paintSummary(res);
    return;
  }
  if (kept && !(res.ok && res.kpis)) {
    statusEl.textContent = 'Showing your last summary - could not refresh. Check your connection.';
    return;
  }
  // An answer without figures (an old backend, a proxy page) is a failure too.
  if (!res.ok || !res.kpis) {
    statusEl.innerHTML = 'Your store summary could not be loaded. <button type="button" class="btn btn-small" id="dash-retry">Try again</button>';
    document.getElementById('dash-retry').addEventListener('click', () => loadSummary(days));
    document.getElementById('recent-orders').innerHTML = '';
    document.getElementById('dash-alerts').innerHTML = '';
    return;
  }
  statusEl.textContent = '';
  Api.remember(keptKey, res);
  paintSummary(res);
}

function paintSummary(res) {
  renderKpis(res.kpis, res.period);
  renderChart(res.series);
  renderRecent(res.recentOrders);
  renderAlerts(res);
  renderWholesale(res.storeType, res.wholesale);
  renderStoreCheck(res.storeCheck);
}

function renderKpis(k, period) {
  document.getElementById('kpi-orders-today').textContent = k.ordersToday;
  document.getElementById('kpi-orders-sub').textContent = DashUI.change(k.ordersToday, k.ordersYesterday, false);
  document.getElementById('kpi-sales-today').textContent = formatMoney(k.salesToday);
  document.getElementById('kpi-sales-sub').textContent = DashUI.change(k.salesToday, k.salesYesterday, true);
  document.getElementById('kpi-low-stock').textContent = k.lowStock + k.outOfStock;
  const stockSub = document.getElementById('kpi-stock-sub');
  stockSub.textContent = k.outOfStock ? `${k.outOfStock} out of stock - action needed` : k.lowStock ? 'Running low - reorder soon' : 'Stock looks healthy';
  stockSub.classList.toggle('is-warning', k.lowStock + k.outOfStock > 0);
  document.getElementById('kpi-needs-action').textContent = k.needsAction;
  const actionSub = document.getElementById('kpi-action-sub');
  actionSub.textContent = [k.pendingPayment ? `${k.pendingPayment} awaiting payment` : '', k.openProblems ? countText(k.openProblems, 'problem report') : '']
    .filter(Boolean).join(' · ') || 'All caught up';
  actionSub.classList.toggle('is-warning', k.needsAction > 0);

  // Red counts on the store menu / bottom bar (the Quick actions box that
  // carried them was removed, owner request Nov 2026).
  setShellCount('orders', k.pendingPayment + k.openProblems);
  setShellCount('bookings', k.bookingsPending);
  document.getElementById('sales-total').textContent = `${formatMoney(k.periodSales)} confirmed in the last ${period} days. ${countText(k.periodOrders, 'order')} came in. An order counts as a sale once you confirm the payment.`;
}

function renderChart(series) {
  DashUI.salesChart(document.getElementById('sales-chart'), document.querySelector('#sales-table tbody'), series);
}

function renderRecent(list) {
  const el = document.getElementById('recent-orders');
  if (!list.length) { el.innerHTML = '<p class="dash-empty">No orders yet. When a customer orders, it appears here.</p>'; return; }
  const link = (o) => (o.room ? `../order-room.html?order=${encodeURIComponent(o.orderId)}&as=seller` : 'orders.html');
  el.innerHTML = `<table class="dash-table">
    <thead><tr><th scope="col">Order</th><th scope="col">Customer</th><th scope="col">Total</th><th scope="col">Status</th></tr></thead>
    <tbody>${list.map((o) => `<tr>
      <td data-label="Order"><a href="${link(o)}">${escapeHtml(o.orderId)}</a><span class="dash-table-sub">${escapeHtml(whenText(o.createdAt, true))}</span></td>
      <td data-label="Customer">${escapeHtml(o.customerName)}<span class="dash-table-sub">${escapeHtml(o.itemsSummary || '')}</span></td>
      <td data-label="Total">${formatMoney(o.total)}</td>
      <td data-label="Status">${DashUI.statusPill(o.status)}${o.problem ? ' <span class="status-badge status-problem">Problem reported</span>' : ''}${o.stage && !o.problem ? `<span class="dash-table-sub">${escapeHtml(o.stage)}</span>` : ''}</td>
    </tr>`).join('')}</tbody></table>`;
}

function renderAlerts(res) {
  const k = res.kpis;
  const items = [];
  // A new store first of all needs something to sell: said at the top. Then the call that keeps it.
  document.getElementById('dash-start').hidden = !(k.activeProducts === 0 && !k.heldProducts);
  const check = res.storeCheck || {};
  if (check.status === 'unchecked' && check.daysLeft != null) items.push(['warning', check.daysLeft > 0
    ? `Call Mwakete within ${check.daysLeft} day${check.daysLeft === 1 ? '' : 's'}, or your store is removed`
    : 'Call Mwakete now, or your store is removed', 'tel:73052765']);
  (res.problems || []).forEach((p) => items.push(['danger', `Problem reported on order ${p.orderId}: ${p.category}`, `../order-room.html?order=${encodeURIComponent(p.orderId)}&as=seller`]));
  (res.lowStock || []).forEach((s) => items.push([s.health === 'out' ? 'danger' : 'warning',
    `${s.health === 'out' ? 'Out of stock' : 'Low stock'}: ${s.name}${s.label ? ' - ' + s.label : ''} (${s.available} left)`, 'inventory.html']));
  if (k.pendingPayment) items.push(['info', `${countText(k.pendingPayment, 'order')} waiting for you to confirm payment`, 'orders.html']);
  if (k.bookingsPending) items.push(['info', `${countText(k.bookingsPending, 'booking request')} to answer`, 'bookings.html']);
  if (k.reviewWaiting) items.push(['warning', `${countText(k.reviewWaiting, 'listing')} to change before shoppers can see ${k.reviewWaiting === 1 ? 'it' : 'them'}`, 'products.html']);
  if (k.heldProducts) items.push(['info', `${countText(k.heldProducts, 'listing')} being checked by Mwakete`, 'products.html']);
  if (k.roomUnread) items.push(['info', `${countText(k.roomUnread, 'new update')} in your order rooms`, 'orders.html']);
  const tone = { danger: 'Urgent', warning: 'Attention', info: 'To do' };
  document.getElementById('dash-alerts').innerHTML = items.length
    ? items.map(([t, text, href]) => `<li class="dash-alert is-${t}"><span class="dash-alert-tag">${tone[t]}</span> <a href="${href}">${escapeHtml(text)}</a></li>`).join('')
    : '<li class="dash-empty">Nothing needs your attention right now.</li>';
}

// Owner decision, Oct 2026: a store Mwakete has not phoned, emailed and
// visited is shown "Not yet checked" and listed after checked stores. The
// seller sees which checks are done and what comes next.
function renderStoreCheck(c) {
  const box = document.getElementById('dash-check');
  if (!box || !c) return;
  box.hidden = false;
  const text = document.getElementById('dash-check-text');
  const steps = document.getElementById('dash-check-steps');
  const rating = c.rating == null ? 'no reviews yet' : `${Number(c.rating).toFixed(1)}★ over ${c.reviews} review(s)`;
  if (c.status === 'verified') {
    text.textContent = 'Verified by Mwakete. Your store is listed among the first in search and on the home page.';
    steps.innerHTML = '';
    return;
  }
  if (c.status === 'new') {
    text.textContent = `Checked by Mwakete (New). Your store is listed above stores not yet checked. It becomes Verified at ${c.minRating}★ over ${c.minReviews}+ reviews - now ${rating}.`;
    steps.innerHTML = '';
    return;
  }
  let deadline;
  if (c.daysLeft == null) {
    deadline = 'You have 21 days to call, after which it will be deleted and you will have to create a new one later.';
  } else if (c.daysLeft <= 0) {
    deadline = 'Your 21 days are up - call Mwakete now to keep your store, or it will be removed.';
  } else {
    deadline = `You have about ${c.daysLeft} day${c.daysLeft === 1 ? '' : 's'} left to call, after which it will be deleted and you will have to create a new one later.`;
  }
  text.textContent = `Please call Mwakete to confirm your business is real and you have actual products. Until then shoppers see "Not yet checked" and your store is listed after checked stores. ${deadline}`;
  // Phone / Email / Messenger are tap-to-contact links (purple until Mwakete
  // marks that check done, then green). Shop visit is status only - a visit can
  // be a Messenger video call, so only an admin turns it green.
  const rows = [
    { k: 'call', label: 'Phone call', icon: PHONE_ICON_SVG, href: 'tel:73052765' },
    { k: 'email', label: 'Email', icon: MAIL_ICON_SVG, href: 'mailto:admin@mwakete.com' },
    { k: 'messenger', label: 'Messenger', icon: MESSENGER_ICON_SVG, href: 'https://m.me/moote.nakau', ext: true },
    { k: 'visit', label: 'Shop visit', icon: STOREFRONT_ICON_SVG }
  ];
  steps.innerHTML = rows.map((r) => {
    const ico = `<span class="dash-check-ico" aria-hidden="true">${r.icon}</span>`;
    if (c[r.k]) {
      return `<li class="dash-check-step is-done"><span class="dash-check-link">${ico}<span>${r.label}</span></span> <span class="dash-check-mark">✓ done</span></li>`;
    }
    if (r.href) {
      const attrs = r.ext ? ' target="_blank" rel="noopener"' : '';
      return `<li class="dash-check-step"><a class="dash-check-link" href="${r.href}"${attrs}>${ico}<span>${r.label}</span></a></li>`;
    }
    return `<li class="dash-check-step"><span class="dash-check-link">${ico}<span>${r.label}</span></span></li>`;
  }).join('');
}

function renderWholesale(type, w) {
  const typeEl = document.getElementById('dash-store-type');
  typeEl.hidden = false;
  typeEl.textContent = STORE_TYPE_LABEL[type] || 'Retailer';
  const box = document.getElementById('dash-wholesale');
  if (!w) { box.hidden = true; return; }
  box.hidden = false;
  document.getElementById('wholesale-heading').textContent = 'Wholesale / distribution';
  document.getElementById('dash-wholesale-facts').innerHTML = `
    <div><dt>Verification</dt><dd>${w.verified ? 'Verified by Mwakete' : 'Waiting for Mwakete’s verification call'}</dd></div>
    <div><dt>Units on hand</dt><dd>${w.unitsOnHand} (tracked stock)</dd></div>
    <div><dt>Locations</dt><dd>${w.locations} - <a href="inventory.html">manage stock by location</a></dd></div>`;
}

// Open/Closed store toggle. OPEN = 'active' (visible to customers),
// CLOSED = 'standby' (hidden from customers, but the seller stays logged in
// and keeps full access - deliberately NOT 'closed', which locks the account
// out; that hard delete lives in Settings). Reuses the existing setStoreStatus
// endpoint - no backend change. Anything other than standby/closed is treated
// as open, so an older session profile without a status still reads correctly.
function renderStoreToggle(status) {
  const toggle = document.getElementById('store-status-toggle');
  if (!toggle) return;
  const open = status !== 'standby' && status !== 'closed';
  toggle.setAttribute('aria-checked', open ? 'true' : 'false');
  toggle.classList.toggle('is-open', open);
  document.getElementById('store-status-open-label').classList.toggle('active', open);
  document.getElementById('store-status-closed-label').classList.toggle('active', !open);
  document.getElementById('store-status-toggle-hint').textContent = open
    ? 'Your store is OPEN — visible to customers.'
    : 'Your store is CLOSED — hidden from customers. You stay logged in.';
}

async function onToggleStoreStatus() {
  const toggle = document.getElementById('store-status-toggle');
  const hint = document.getElementById('store-status-toggle-hint');
  const owner = Auth.getOwner();
  const next = owner.status === 'standby' ? 'active' : 'standby';

  toggle.disabled = true;
  const res = await Api.post('setStoreStatus', { token: Auth.getToken(), status: next });
  toggle.disabled = false;

  if (!res.ok) {
    hint.textContent = res.error || 'Could not update store status. Please try again.';
    return;
  }
  owner.status = next;
  Auth.saveSession(Auth.getToken(), owner);
  renderStoreToggle(next);
}

// A red count on the store menu and bottom bar (owner-nav.js), remembered for
// this tab so the other seller pages show it too without another request.
function setShellCount(name, count) {
  try { sessionStorage.setItem('skiri_seller_count_' + name, String(count || 0)); } catch (e) { /* private mode */ }
  if (typeof SellerShell !== 'undefined') SellerShell.setBadge(name, count);
}
