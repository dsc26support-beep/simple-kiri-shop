document.addEventListener('DOMContentLoaded', init);

const STATUS_OPTIONS = ['Pending Payment', 'Paid', 'Fulfilled', 'Cancelled'];
const ORDERS_PAGE_SIZE = 20;
let ownerOrders = [];
let ordersHasMore = false;

async function init() {
  const owner = await Auth.guardOwnerAuth();
  if (!owner) return;
  document.getElementById('store-name-label').textContent = shortStoreName(owner.storeName);

  document.getElementById('order-list').addEventListener('change', onStatusChange);
  document.getElementById('order-list').addEventListener('click', onSendInvoice);
  document.getElementById('orders-load-more').addEventListener('click', onLoadMore);
  await loadOrders();
}

/**
 * Re-requests "the top N orders" each time, growing N via Load More rather
 * than a true offset cursor - mirrors the pattern already used for the
 * vendor conversation list (owner-messages.js) and the store directory
 * (directory.js). onStatusChange below never calls this on success (it
 * patches the already-loaded array in place), so a normal status edit never
 * loses pages the vendor had already loaded - only the initial load and the
 * Load More/error-retry paths do.
 */
async function loadOrders(opts) {
  const limit = (opts && opts.limit) || ownerOrders.length || ORDERS_PAGE_SIZE;
  const statusEl = document.getElementById('orders-status');
  const stopLoading = startLoadingMessage(statusEl);
  const res = await Api.post('listOwnerOrders', { token: Auth.getToken(), limit });
  stopLoading();
  if (!res.ok) {
    showLoadFailedMessage(statusEl);
    return;
  }
  ownerOrders = res.orders;
  ordersHasMore = !!res.hasMore;
  statusEl.textContent = ownerOrders.length === 0 ? 'No orders yet.' : `${ownerOrders.length} of ${countText(res.total, 'order')} shown.`;
  document.getElementById('orders-load-more').classList.toggle('hidden', !ordersHasMore);
  render();
}

async function onLoadMore() {
  // The Load more button shows the colourful dots while the next page loads.
  const busyDone = setButtonBusy(document.getElementById('orders-load-more'), 'Loading');
  await loadOrders({ limit: ownerOrders.length + ORDERS_PAGE_SIZE });
  busyDone();
}

function statusClass(status) {
  return 'status-' + status.toLowerCase().replace(/\s+/g, '-');
}

/**
 * The order room link (Transactions.gs): o.room is null when rooms are off
 * for this store. An order placed while rooms were on (flow 'v1') is managed
 * in its room, so it gets no status dropdown - the server refuses that change
 * anyway; the dropdown stays for every other order.
 */
function roomLink(o) {
  if (!o.room) return '';
  const href = `../order-room.html?order=${encodeURIComponent(o.orderId)}&as=seller`;
  const unread = o.room.unread > 0 ? ` <span class="order-room-badge" aria-label="${o.room.unread} new">${o.room.unread}</span>` : '';
  const stage = o.room.stage ? `<span class="order-room-stage${o.room.dispute ? ' order-room-problem' : ''}">${escapeHtml(o.room.stage)}</span>` : '';
  return `<p><a class="btn btn-small order-room-link" href="${href}">Open order room${unread}</a>${stage}</p>`;
}

function render() {
  const listEl = document.getElementById('order-list');
  listEl.innerHTML = ownerOrders
    .map((o) => {
      const options = STATUS_OPTIONS.map(
        (s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`
      ).join('');
      const inRoom = o.room && o.room.flow === 'v1';
      return `
        <article class="order-card" data-order-id="${escapeHtml(o.orderId)}">
          <div class="order-card-header">
            <div>
              <strong>${escapeHtml(o.orderId)}</strong>
              <span class="status-badge ${statusClass(o.status)}">${escapeHtml(o.status)}</span>
            </div>
            ${inRoom ? '' : `<label class="sr-only" for="status-${escapeHtml(o.orderId)}">Update status for order ${escapeHtml(o.orderId)}</label>
            <select id="status-${escapeHtml(o.orderId)}" class="order-status-select" style="width:auto; min-height:36px;">${options}</select>`}
          </div>
          ${roomLink(o)}
          ${docsHtml(o)}
          <dl>
            <dt>Customer</dt><dd>${escapeHtml(o.customerName)}</dd>
            <dt>Phone</dt><dd>${escapeHtml(o.customerPhone)}</dd>
            ${o.deliveryAddress ? `<dt>Address</dt><dd>${escapeHtml(o.deliveryAddress)}</dd>` : ''}
            ${o.deliveryMethod ? `<dt>Delivery</dt><dd>${escapeHtml(DELIVERY_ICON_LABELS[o.deliveryMethod] || o.deliveryMethod)}${o.deliveryCost != null ? ' — ' + (Number(o.deliveryCost) === 0 ? 'Free' : formatMoney(o.deliveryCost)) : ''}</dd>` : ''}
            <dt>Payment</dt><dd>${o.paymentMethod ? escapeHtml(o.paymentMethod) : o.status === 'Pending Payment' ? 'Not paid yet' : 'Not recorded'}</dd>
            <dt>Items</dt><dd>${escapeHtml(o.itemsSummary)}</dd>
            <dt>Total</dt><dd>${formatMoney(o.total)}</dd>
            <dt>Placed</dt><dd>${escapeHtml(whenText(o.createdAt))}</dd>
            ${o.notes ? `<dt>Notes</dt><dd>${escapeHtml(o.notes)}</dd>` : ''}
          </dl>
        </article>
      `;
    })
    .join('');
}

/**
 * Invoices.gs: an invoice is only sent when the buyer ticked "I need an
 * invoice" at checkout, by itself when the order is placed (the button sends it again); the receipt arrives by itself once the order is paid.
 */
function docsHtml(o) {
  const docs = o.documents || [];
  const inv = docs.find((d) => d.kind === 'invoice');
  const link = (d) => `<a class="btn btn-small" href="${escapeAttr(safeUrl(d.link || '../invoice.html?d=' + d.token))}" target="_blank" rel="noopener">${d.kind === 'invoice' ? 'Invoice' : 'Receipt'} ${escapeHtml(d.number)}</a>`;
  const parts = [];
  if (o.invoiceRequested && !inv) parts.push('<span class="order-invoice-flag">Buyer asked for an invoice</span>');
  if (o.invoiceRequested && o.status !== 'Cancelled') parts.push(`<button type="button" class="btn btn-small btn-primary" data-send-invoice="${escapeHtml(o.orderId)}">${inv ? 'Send invoice again' : 'Send invoice'}</button>`);
  docs.forEach((d) => parts.push(link(d)));
  return parts.length ? `<div class="order-docs">${parts.join('')}</div>` : '';
}

async function onSendInvoice(e) {
  const btn = e.target.closest('[data-send-invoice]');
  if (!btn) return;
  const orderId = btn.dataset.sendInvoice;
  const done = setButtonBusy(btn, 'Sending');
  const res = await Api.post('sendInvoice', { token: Auth.getToken(), orderId });
  done();
  if (!res.ok) {
    alert(res.error || 'Could not send the invoice.');
    return;
  }
  const order = ownerOrders.find((o) => o.orderId === orderId);
  if (order) order.documents = (order.documents || []).filter((d) => d.docId !== res.document.docId).concat([res.document]);
  render();
  alert(res.emailed ? `Invoice ${res.document.number} sent to the buyer.` : `Invoice ${res.document.number} is ready, but the buyer has no email - share its link with them.`);
}

async function onStatusChange(e) {
  if (!e.target.classList.contains('order-status-select')) return;
  const card = e.target.closest('.order-card');
  const orderId = card.dataset.orderId;
  const status = e.target.value;

  // The dropdown the seller just changed shows it is saving (1-3s on Apps
  // Script), so the change visibly takes effect instead of sitting silent.
  const sel = e.target;
  sel.disabled = true;
  sel.setAttribute('aria-busy', 'true');
  const dots = document.createElement('span');
  dots.className = 'loading-dots';
  dots.setAttribute('role', 'status');
  dots.setAttribute('aria-label', 'Saving');
  dots.innerHTML = '<span></span><span></span><span></span>';
  sel.insertAdjacentElement('afterend', dots);
  const res = await Api.post('updateOrderStatus', { token: Auth.getToken(), orderId, status });
  dots.remove();
  sel.disabled = false;
  sel.removeAttribute('aria-busy');
  if (!res.ok) {
    alert(res.error || 'Could not update this order.');
    await loadOrders();
    return;
  }
  const order = ownerOrders.find((o) => o.orderId === orderId);
  if (order) order.status = status;
  render();
  // Just paid: the receipt is issued on the server - load it into the card.
  if (status === 'Paid' || status === 'Fulfilled') loadOrders();
}
