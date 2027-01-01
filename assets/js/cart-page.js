document.addEventListener('DOMContentLoaded', init);

let currentSlug = null;

async function init() {
  // ?store= wins over the remembered store. Carts are per-store, so arriving
  // from the "Your Carts" list has to be able to say WHICH cart - without this
  // every row opened whichever store happened to be visited last.
  currentSlug = getQueryParam('store') || localStorage.getItem('skiri_active_store');

  if (!currentSlug) {
    render();
    document.getElementById('cart-elsewhere').hidden = getQueryParam('elsewhere') !== '1';
    return;
  }

  // Keep the remembered store in step, so Checkout and the chat window (both
  // of which read skiri_active_store) act on the cart actually being shown.
  try {
    localStorage.setItem('skiri_active_store', currentSlug);
  } catch (e) {
    // storage unavailable - the query param still carries this page
  }

  // The checkout is told whose cart this is: the remembered store may be another one by then (a second tab).
  document.getElementById('checkout-btn').href = `checkout.html?store=${encodeURIComponent(currentSlug)}`;
  document.getElementById('back-to-store-link').href = `store.html?store=${encodeURIComponent(currentSlug)}`;
  // Phones/tablets: the cover's back arrow goes one step back - to the store.
  if (typeof StoreCover !== 'undefined') StoreCover.setBack(`store.html?store=${encodeURIComponent(currentSlug)}`);

  const hideOverlay = showLoadingOverlay();
  const request = Api.get('getStorePublicInfo', { storeSlug: currentSlug });
  // The request this page paints from; whenIdle() waits for it (helpers.js).
  window.__criticalReady = request;
  // See store.js - without this the chat window repeats this exact call.
  window.__storeInfoPromise = request.then(
    (r) => (r && r.ok && r.store ? { storeName: r.store.storeName, logoUrl: r.store.logoUrl } : null)
  );
  const res = await request;
  hideOverlay();
  if (res.ok) {
    // Shared with the chat window (storeIsOpen in chat-window.js). Without
    // this the cart page was the one place a closed store still showed
    // "Online" in the chat header - store.js, product-page.js and checkout.js
    // all published it, cart-page.js didn't. Only an explicit false closes, so
    // an older backend still reads as open.
    window.__storeOpen = res.store.isOpen !== false;
    if (typeof StoreCover !== 'undefined') StoreCover.fill(res.store);

    document.getElementById('store-name-tagline').textContent = `Your cart — ${shortStoreName(res.store.storeName)}`;
    if (res.store.logoUrl) {
      const logoImg = document.getElementById('store-logo-img');
      logoImg.src = optimizedImageUrl(res.store.logoUrl, IMG_W.logo);
      logoImg.alt = res.store.storeName;
      logoImg.classList.remove('hidden');
    }
    if (res.store.phone) {
      const phoneLine = document.getElementById('store-phone-line');
      phoneLine.textContent = res.store.phone;
      phoneLine.classList.remove('hidden');
    }
    document.getElementById('store-delivery-icons').innerHTML = renderDeliveryIcons({
      truck: res.store.deliveryTruck,
      ship: res.store.deliveryShip,
      airCargo: res.store.deliveryAirCargo,
      pickPay: res.store.deliveryPickPay,
      truckCost: res.store.deliveryTruckCost,
      shipCost: res.store.deliveryShipCost,
      airCargoCost: res.store.deliveryAirCargoCost
    });
  }

  document.getElementById('cart-items').addEventListener('click', onCartClick);
  document.getElementById('cart-items').addEventListener('input', onCartInput);
  document.getElementById('cart-items').addEventListener('change', onCartChange);
  document.getElementById('checkout-btn').addEventListener('click', onCheckout);

  const priceChanges = await Cart.refreshPrices(currentSlug);
  render();
  Cart.showPriceNotice(document.getElementById('cart-items'), priceChanges);
}

function render() {
  const emptyEl = document.getElementById('cart-empty');
  const contentEl = document.getElementById('cart-content');
  const itemsEl = document.getElementById('cart-items');
  const liveEl = document.getElementById('cart-live');

  const cart = currentSlug ? Cart.getCart(currentSlug) : [];

  if (cart.length === 0) {
    emptyEl.classList.remove('hidden');
    contentEl.classList.add('hidden');
    liveEl.textContent = 'Your cart is empty.';
    return;
  }

  emptyEl.classList.add('hidden');
  contentEl.classList.remove('hidden');
  document.getElementById('cart-stop').textContent = '';

  itemsEl.innerHTML = cart
    .map(
      (line) => `
      <div class="cart-line${hasBulk(line) ? ' cart-line--bulk' : ''}" data-variant-id="${escapeHtml(line.variantId)}">
        ${Cart.thumbHtml(line)}
        <div class="cart-line-info">
          <strong>${escapeHtml(line.label)}</strong><br>
          <span class="helper-text cart-line-price">${linePriceHtml(line)}</span>
        </div>
        <label class="sr-only" for="qty-${escapeHtml(line.variantId)}">Quantity for ${escapeHtml(line.label)}</label>
        <input id="qty-${escapeHtml(line.variantId)}" class="cart-line-qty" type="number" min="${Cart.minQtyOf(line)}" value="${line.qty}" inputmode="numeric">
        <strong class="cart-line-total">${formatMoney(Cart.lineTotal(line))}</strong>
        <button type="button" class="btn btn-danger btn-small" data-action="remove">Remove</button>
        ${hasBulk(line) ? `<p class="helper-text cart-line-bulk">${escapeHtml(lineBulkNotes(line))}</p>` : ''}
        <p class="form-error cart-line-problem">${escapeHtml(Cart.problemOf(line).text)}</p>
      </div>
    `
    )
    .join('');

  document.getElementById('cart-total').textContent = formatMoney(Cart.getTotal(currentSlug));
  liveEl.textContent = itemCountText();
  // Items added before carts kept pictures get theirs from the store, once.
  Cart.fillPhotos(currentSlug).then((changed) => { if (changed) render(); });
}

// "$16.50 each - Bulk price" (wholesale stores). A line without bulk prices
// reads exactly as before.
function linePriceHtml(line) {
  const unit = Cart.unitPriceOf(line);
  let html = `${formatMoney(unit)} each`;
  if (unit < Number(line.unitPrice)) html += ` <span class="cart-bulk-tag">Bulk price</span> <s class="cart-normal-price">${formatMoney(line.unitPrice)}</s>`;
  return html;
}

function hasBulk(line) {
  return (Array.isArray(line.tiers) && line.tiers.length > 0) || Cart.minQtyOf(line) > 1;
}

// The next cheaper step and the minimum, on their own full-width row so a
// narrow phone doesn't squeeze them into the item's column.
function lineBulkNotes(line) {
  const parts = [];
  const next = Cart.nextTierOf(line);
  if (next) parts.push(`Buy ${Number(next.minQty)}+ for ${formatMoney(next.price)} each`);
  if (Cart.minQtyOf(line) > 1) parts.push(`Minimum order ${Cart.minQtyOf(line)}`);
  return parts.join(' · ');
}

// Better here than after the whole form has been filled in.
function onCheckout(e) {
  const bad = Cart.getCart(currentSlug).filter((line) => Cart.problemOf(line).stop);
  document.getElementById('cart-stop').textContent = bad.length
    ? `First change ${bad.map((line) => line.label).join(', ')}: see the red line${bad.length === 1 ? '' : 's'} above.` : '';
  if (bad.length) e.preventDefault();
}

function onCartClick(e) {
  const btn = e.target.closest('[data-action="remove"]');
  if (!btn) return;
  const variantId = btn.closest('.cart-line').dataset.variantId;
  Cart.removeItem(currentSlug, variantId);
  render();
}

// Fires on every keystroke - keeps the price in sync live as the customer
// types, without ever tearing down/rebuilding the input they're actively
// typing in (which would kick focus out after each digit). A transient
// empty/zero value while mid-edit (e.g. select-all then retype) is just
// skipped here rather than treated as "remove this line" - that's only
// committed on blur/Enter, in onCartChange below.
function onCartInput(e) {
  if (!e.target.classList.contains('cart-line-qty')) return;
  const qty = parseInt(e.target.value, 10);
  if (!(qty >= 1)) return;

  const line = e.target.closest('.cart-line');
  const variantId = line.dataset.variantId;
  // Below a minimum order mid-typing ("1" on the way to "12"): wait for the
  // commit, which raises it to the minimum.
  const current = Cart.getCart(currentSlug).find((l) => l.variantId === variantId);
  if (current && qty < Cart.minQtyOf(current)) return;
  const updatedCart = Cart.updateQty(currentSlug, variantId, qty);
  const updatedLine = updatedCart.find((l) => l.variantId === variantId);
  if (!updatedLine) return;

  line.querySelector('.cart-line-total').textContent = formatMoney(Cart.lineTotal(updatedLine));
  line.querySelector('.cart-line-price').innerHTML = linePriceHtml(updatedLine);
  const notes = line.querySelector('.cart-line-bulk');
  if (notes) notes.textContent = lineBulkNotes(updatedLine);
  line.querySelector('.cart-line-problem').textContent = Cart.problemOf(updatedLine).text;
  document.getElementById('cart-stop').textContent = '';
  document.getElementById('cart-total').textContent = formatMoney(Cart.getTotal(currentSlug));
  document.getElementById('cart-live').textContent = itemCountText();
}

// Fires on blur/Enter - the commit point. Handles the qty-dropped-to-0 case
// (removes the line) with a full re-render, since by now the customer is
// done editing and losing focus on this particular input doesn't matter.
function onCartChange(e) {
  if (!e.target.classList.contains('cart-line-qty')) return;
  const variantId = e.target.closest('.cart-line').dataset.variantId;
  const qty = Math.max(0, parseInt(e.target.value, 10) || 0);
  Cart.updateQty(currentSlug, variantId, qty);
  render();
}

function itemCountText() {
  const n = Cart.getItemCount(currentSlug);
  return `${n} item${n === 1 ? '' : 's'} in your cart.`;
}
