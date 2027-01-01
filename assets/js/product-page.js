document.addEventListener('DOMContentLoaded', init);
// How many similar products the carousel holds. Twelve is roughly four swipes
// on a phone - past that a shopper is browsing a category, and the chip at the
// top of the page is the better way to do that.
const RELATED_LIMIT = 12;

let storeContact = { phone: '', whatsapp: '', messenger: '' };
let product = null;
let slug = null;

async function init() {
  slug = getQueryParam('store');
  const productId = getQueryParam('product');
  const statusEl = document.getElementById('product-status');

  if (!slug || !productId) {
    statusEl.textContent = 'Product not found.';
    return;
  }
  localStorage.setItem('skiri_active_store', slug); // lets the shared chat window know the store

  const backLink = document.getElementById('back-to-store-link');
  const viewStore = document.getElementById('view-store-link');
  const storeHref = `store.html?store=${encodeURIComponent(slug)}`;
  backLink.href = storeHref;
  viewStore.href = storeHref;

  // Phones/tablets: the same store banner the store page shows. The cover photo
  // and verified badge are not in getProduct, so fill the banner from
  // getStorePublicInfo (same call store-cover.js uses); it runs in parallel and
  // never blocks the product paint. Follow / Like come from StoreEngage.
  if (typeof StoreCover !== 'undefined') {
    StoreCover.setBack(storeHref);
    if (typeof Api !== 'undefined') {
      Api.get('getStorePublicInfo', { storeSlug: slug })
        .then((r) => { if (r && r.ok && r.store) StoreCover.fill(r.store); })
        .catch(() => {});
    }
  }
  if (typeof StoreEngage !== 'undefined') StoreEngage.init(slug);

  // Just this product and its store's details (getProduct, Nov 2026), not the
  // whole store's list. When the answer does not have it - a backend from
  // before getProduct (the site can go live a few minutes before a deploy),
  // or a product just removed - the whole list as before, which decides.
  const has = (r) => r && r.ok && (r.products || []).some((p) => p.productId === productId);
  const request = Api.get('getProduct', { storeSlug: slug, productId })
    .then((r) => (has(r) ? r : Api.get('listProducts', { storeSlug: slug })));
  // The request this page paints from; whenIdle() waits for it (helpers.js).
  window.__criticalReady = request;
  // See store.js - lets the chat window skip a duplicate store lookup.
  window.__storeInfoPromise = request.then(
    (r) => (r && r.ok ? { storeName: r.storeName, logoUrl: r.storeLogoUrl } : null)
  );

  // Seen on this phone before: shown at once from the copy kept then, and
  // refreshed when the backend answers (owner, Nov 2026: "pages feel slow").
  // Prices and stock are checked again by the backend at checkout whatever a
  // page showed.
  const keptKey = 'product:' + slug + ':' + productId;
  const kept = Api.recall(keptKey);
  if (kept && paintProduct(kept, productId, statusEl, true)) {
    request.then((fresh) => {
      if (!fresh || !fresh.ok) return;
      Api.remember(keptKey, slimProductAnswer(fresh, productId));
      // Redrawn only when something shown changed, and never under a shopper
      // who has started choosing (a variety, a quantity, a photo).
      if (JSON.stringify(slimProductAnswer(fresh, productId)) !== JSON.stringify(kept) && !productTouched) {
        paintProduct(fresh, productId, statusEl, false);
      }
    });
    return;
  }

  const stop = startLoadingMessage(statusEl);
  const res = await request;
  stop();
  if (!res.ok) {
    if (isStoreMissing(res)) {
      showStoreNotFound(statusEl);
    } else showLoadFailedMessage(statusEl);
    return;
  }
  if (paintProduct(res, productId, statusEl, true)) Api.remember(keptKey, slimProductAnswer(res, productId));
}

// Set once the shopper starts choosing on the product, so a fresher answer
// arriving later does not redraw it under them.
let productTouched = false;

/** The answer cut down to what this page shows: its product and the store. */
function slimProductAnswer(res, productId) {
  return Object.assign({}, res, { products: (res.products || []).filter((p) => p.productId === productId) });
}

/**
 * Draws the product and its store from an answer. `first` is the first draw
 * (from the kept copy or the backend); a later redraw with fresher data skips
 * the parts that only ever run once (reviews, similar products, recent views).
 * Returns false when the product is not in the answer.
 */
function paintProduct(res, productId, statusEl, first) {
  product = (res.products || []).find((p) => p.productId === productId);
  if (!product) {
    showNotFound(statusEl, 'Product not found', 'Sorry, this product is no longer available.', 'See what this store has',
      `store.html?store=${encodeURIComponent(getQueryParam('store'))}`);
    // The store link is the one useful thing left on the page, so show the row
    // even though there is nothing to review.
    showMetaRow();
    return false;
  }
  statusEl.textContent = '';

  // Store header
  // Shared with the chat window (storeIsOpen in chat-window.js). Only an
  // explicit false closes, so an older backend still reads as open.
  window.__storeOpen = res.storeOpen !== false;
  // Kept for the post-booking contact buttons below - the response is not in
  // scope by the time a request is sent.
  storeContact = { phone: res.storePhone || '', whatsapp: res.storeWhatsapp || '',
                   messenger: res.storeMessenger || '', pay: res.storePaymentOptions || [] };
  // Floating Messenger button, shown only when the store has a handle.
  wireStoreMessengerFab(res.storeMessenger);

  document.getElementById('store-name-tagline').textContent = shortStoreName(res.storeName) || 'Store';
  if (res.storeLogoUrl) {
    const img = document.getElementById('store-logo-img');
    img.src = optimizedImageUrl(res.storeLogoUrl, IMG_W.logo);
    img.alt = res.storeName;
    img.classList.remove('hidden');
  }
  if (res.storePhone) {
    const ph = document.getElementById('store-phone-line');
    ph.textContent = res.storePhone;
    ph.classList.remove('hidden');
  }
  document.getElementById('store-delivery-icons').innerHTML = renderDeliveryIcons({
    truck: res.storeDeliveryTruck,
    ship: res.storeDeliveryShip,
    airCargo: res.storeDeliveryAirCargo,
    pickPay: res.storeDeliveryPickPay,
    truckCost: res.storeDeliveryTruckCost,
    shipCost: res.storeDeliveryShipCost,
    airCargoCost: res.storeDeliveryAirCargoCost
  });
  const payLine = document.getElementById('store-payment-line');
  payLine.innerHTML = renderPaymentOptions(res.storePaymentOptions);
  payLine.hidden = !payLine.innerHTML;

  // Mirror the phone + delivery into the mobile banner strip: the red header
  // that normally shows them is hidden at <=1023px by body.page-store.
  const spPhone = document.getElementById('sp-store-phone');
  if (spPhone && res.storePhone) { spPhone.textContent = res.storePhone; spPhone.classList.remove('hidden'); }
  const spDelivery = document.getElementById('sp-delivery-icons');
  if (spDelivery) spDelivery.innerHTML = document.getElementById('store-delivery-icons').innerHTML;

  // Product detail (reuses the store-page product card markup)
  renderShippingNote('product-shipping-note', res);
  document.getElementById('product-detail').innerHTML = renderProductCard(product);
  // In the same task as the card itself. Revealed any later and it would be a
  // second shift of its own; revealed any earlier it would sit above an empty
  // box and then be pushed down the height of the whole product card, which
  // measured 0.11 CLS on a phone against 0.026 for the loose link it replaced.
  showMetaRow();
  renderStoreBadges(res.sellerBadges);
  document.title = `${product.name} — Mwakete`;
  const heading = document.getElementById('product-heading');
  if (heading) heading.textContent = product.name;
  if (first) {
    // Recent Views (recent.html). Guarded: a page without recent-views.js loaded
    // simply keeps no history.
    if (typeof recordRecentProduct === 'function') recordRecentProduct(product, slug, res);
    recordMarketingClickFromUrl();
    const detailBox = document.getElementById('product-detail');
    ['input', 'change', 'click'].forEach((ev) => detailBox.addEventListener(ev, () => { productTouched = true; }, true));
  }
  wireActions();
  wireGallery();
  wireBulkPrices();
  wireOptions();
  if (!window.__storeOpen) {
    // Closed is informational only - same as chat, an order placed now just
    // waits for the owner to come back and process it (see actionCreateOrder
    // in Orders.gs), so the buy buttons stay enabled.
    const detail = document.getElementById('product-detail');
    const note = document.createElement('p');
    note.className = 'store-closed-note';
    note.innerHTML = '<span class="store-closed-pill">Closed</span> This store is closed right now. You can still order — they’ll process it when they reopen.';
    detail.insertBefore(note, detail.firstChild);
  }
  if (!first) return true;
  // Deliberately not awaited: reviews are supporting information, and a slow
  // (or absent) Reviews tab must never hold up the product itself.
  loadReviews(product.productId);

  // Deferred on purpose: whenIdle waits for the request this page paints from
  // and then for an idle moment, so a second-hand phone on a slow connection
  // finishes rendering the thing the shopper asked for before spending
  // anything on the thing they did not.
  // Put the shelf up EMPTY first, at its real height. The request behind it
  // takes a second or more on a Kiribati connection, and filling a
  // zero-height section afterwards shoved everything below it down 628px -
  // measured as 0.0388 of the product page's CLS. Reserving first means
  // filling it moves nothing.
  showRelatedSkeleton();
  whenIdle(loadRelated);
  return true;
}

/**
 * The seller's badges, at detail size with their own explanations.
 *
 * Interactive here because these are NOT inside a link - unlike the badges on a
 * product card, which are read-only for exactly that reason. Rendered in the
 * same task as the card and the meta row, so all three land together and
 * nothing moves afterwards.
 */
function renderStoreBadges(ids) {
  const el = document.getElementById('product-seller-badges');
  if (!el || typeof renderSellerBadges !== 'function') return;
  el.innerHTML = renderSellerBadges(ids, { size: 'detail' });
  wireSellerBadges(el);
}

/* The ratings toggle and the store link. Hidden in the markup, because
   anything visible before the product card renders gets pushed down by the
   full height of that card - a large shift, and a larger one the taller the
   thing being pushed. Shown from the same task that fills the card, so the
   two land together and nothing moves afterwards. */
function showMetaRow() {
  const row = document.getElementById('product-meta-row');
  if (row) row.hidden = false;
}

/**
 * Three placeholder cards - enough to set the row height, which is all that is
 * being reserved. They are built from the same .related-card box as the real
 * thing, so the reservation tracks the card width at every breakpoint instead
 * of being right at one and wrong everywhere else.
 *
 * aria-hidden: it is furniture, not content. A screen reader announcing three
 * empty cards that are about to be replaced is worse than silence.
 */
function showRelatedSkeleton() {
  const section = document.getElementById('related-section');
  const list = document.getElementById('related-list');
  if (!section || !list) return;
  list.innerHTML = Array.from({ length: 3 }, () =>
    '<div class="related-card related-card--skeleton" aria-hidden="true">' +
    '<div class="related-skeleton-image"></div>' +
    '<div class="related-skeleton-line"></div>' +
    '<div class="related-skeleton-line"></div>' +
    '</div>').join('');
  section.hidden = false;
}

/**
 * Similar products, from any store in the same category.
 *
 * ONE extra request per product-page view. That is the cost of the choice to
 * search the whole marketplace rather than only this store - the store's own
 * listings are already in memory (listProducts returns them all) and would
 * have been free. The trade is deliberate: a shopper comparing a $8 dish
 * against the same dish elsewhere is the point of a marketplace.
 *
 * It uses the same cached searchProducts endpoint the search page uses (60s
 * server-side), so a shopper moving between products in one category is served
 * from cache after the first.
 *
 * Fails silently. This is an extra below the fold; a failed request here must
 * not put an error in front of someone reading a product.
 */
async function loadRelated() {
  if (!product) return;
  const section = document.getElementById('related-section');
  const list = document.getElementById('related-list');
  if (!section || !list) return;

  let res;
  try {
    res = await Api.get('searchProducts', {
      q: '',
      category: categoryIdOf(product.category),
      // A rental and a thing to buy are not alternatives to each other, so a
      // rental page offers rentals.
      type: listingTypeOf(product) || ''
    });
  } catch (e) {
    section.hidden = true;
    list.innerHTML = '';
    return;
  }
  if (!res || !res.ok) {
    section.hidden = true;
    list.innerHTML = '';
    return;
  }

  const items = (res.products || [])
    .filter((p) => p.productId !== product.productId)
    .slice(0, RELATED_LIMIT);
  // Nothing to compare against. The skeleton has to come back down, and that
  // IS a shift - but only for a listing whose category holds nothing else,
  // where the alternative is a permanent shelf of grey boxes.
  if (!items.length) {
    section.hidden = true;
    list.innerHTML = '';
    return;
  }

  list.innerHTML = items
    .map((p) => renderBrowseProductCard(p, { cardClass: 'related-card', showLocation: true }))
    .join('');
  section.hidden = false;
}

function wireActions() {
  const addBtn = document.querySelector('#product-detail .add-to-cart-btn');
  if (addBtn) addBtn.addEventListener('click', () => onAddToCart(addBtn));
  const bookBtn = document.querySelector('#product-detail .request-booking-btn');
  if (bookBtn) wireBooking(bookBtn);
}

// Thumbnail gallery sync (mirrors store.js) - clicking a thumb scrolls the track.
/** Products with options: the picker decides which variant (if any) Add to Cart buys. */
function wireOptions() {
  if (!product || product.productType !== 'options' || typeof OptionsUI === 'undefined') return;
  const root = document.querySelector('#product-detail .product-card');
  const hidden = document.getElementById(`variety-${product.productId}`);
  const addBtn = root.querySelector('.add-to-cart-btn');
  const qty = document.getElementById(`qty-${product.productId}`);
  OptionsUI.wire(product, root, (variant) => {
    hidden.value = variant ? variant.variantId : '';
    renderBulkPrices(variant);
    addBtn.disabled = !variant;
    if (variant && variant.stockQty != null) {
      qty.max = String(variant.stockQty);
      if (Number(qty.value) > variant.stockQty) qty.value = String(variant.stockQty);
    } else {
      qty.removeAttribute('max');
    }
  });
}

/**
 * Wholesale bulk prices and minimum order for the chosen variant (only sent
 * by the backend when the store has them switched on). Built in the same task
 * as the card, so it never pushes the page down later.
 */
function wireBulkPrices() {
  if (!product || !product.variants.some((v) => (v.tiers && v.tiers.length) || v.minQty > 1)) return;
  const panel = document.createElement('div');
  panel.id = 'pdp-bulk';
  panel.className = 'pdp-bulk';
  panel.setAttribute('aria-live', 'polite');
  document.getElementById('product-detail').appendChild(panel);
  const select = document.getElementById(`variety-${product.productId}`);
  const current = () => product.variants.find((v) => select && v.variantId === select.value) || null;
  if (select && product.productType !== 'options') select.addEventListener('change', () => renderBulkPrices(current()));
  renderBulkPrices(product.productType === 'options' ? null : current());
}

function renderBulkPrices(variant) {
  const panel = document.getElementById('pdp-bulk');
  if (!panel) return;
  const qty = document.getElementById(`qty-${product.productId}`);
  const min = variant && variant.minQty > 1 ? variant.minQty : 1;
  if (qty) {
    qty.min = String(min);
    if ((parseInt(qty.value, 10) || 1) < min) qty.value = String(min);
  }
  const tiers = variant && Array.isArray(variant.tiers) ? variant.tiers : [];
  if (!variant || (!tiers.length && min <= 1)) {
    panel.hidden = true;
    panel.innerHTML = '';
    return;
  }
  panel.hidden = false;
  const rows = [{ from: 1, to: tiers.length ? tiers[0].minQty - 1 : null, price: variant.price }]
    .concat(tiers.map((t, i) => ({ from: t.minQty, to: tiers[i + 1] ? tiers[i + 1].minQty - 1 : null, price: t.price })))
    .filter((r) => r.to === null || r.to >= min)
    .map((r) => Object.assign(r, { from: Math.max(r.from, min) }));
  panel.innerHTML = `
    <h2 class="pdp-bulk-title">Bulk prices</h2>
    ${tiers.length ? `<table class="pdp-bulk-table">
      <thead><tr><th scope="col">Quantity</th><th scope="col">Price each</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.to === null ? `${r.from}+` : r.from === r.to ? `${r.from}` : `${r.from}–${r.to}`}</td><td>${escapeHtml(formatMoney(r.price))}</td></tr>`).join('')}</tbody>
    </table>` : ''}
    ${min > 1 ? `<p class="pdp-bulk-min">Minimum order: <strong>${min}</strong></p>` : ''}
    <p class="helper-text">The price is worked out from how many you order, in your cart and at checkout.</p>`;
}

function wireGallery() {
  document.querySelectorAll('#product-detail .product-gallery-thumb').forEach((thumb) => {
    thumb.addEventListener('click', () => {
      const track = document.querySelector('#product-detail .product-gallery-track');
      if (!track) return;
      const index = Number(thumb.dataset.index) || 0;
      track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
    });
  });
}

// Compact single-product version of store.js's add-to-cart handler.
function onAddToCart(btn) {
  const select = document.getElementById(`variety-${product.productId}`);
  const qtyInput = document.getElementById(`qty-${product.productId}`);
  const variant = product.variants.find((v) => v.variantId === select.value);
  if (!variant) return;   // options not all chosen, or not buyable - the button is disabled then
  const requestedQty = Math.max(1, parseInt(qtyInput.value, 10) || 1);

  const qty = clampToAvailableStock(slug, variant, requestedQty, product.name);
  if (qty === null) return;
  if (qty < requestedQty) window.alert(`Only ${qty} left of ${product.name} (${variant.label}) - added ${qty} to your cart.`);
  else if (qty > requestedQty) window.alert(`The minimum order for ${product.name} (${variant.label}) is ${variant.minQty} - added ${qty} to your cart.`);

  Cart.addItem(slug, {
    variantId: variant.variantId,
    productId: product.productId,
    // A single product has nothing to choose, so its line is just its name.
    label: product.productType === 'single' ? product.name : `${product.name} — ${variant.label}`,
    unitPrice: variant.price,
    qty,
    tiers: variant.tiers,
    minQty: variant.minQty,
    imageUrl: Cart.photoFor(product, variant.variantId)
  });
  showAddingToCartState(btn);
  if (typeof updateBottomNavCartBadge === 'function') updateBottomNavCartBadge();
}

function showAddingToCartState(btn) {
  btn.disabled = true;
  btn.classList.add('btn-adding');
  btn.innerHTML = 'Adding<span class="btn-saving-dots"><span></span><span></span><span></span></span>';
  setTimeout(() => {
    btn.disabled = false;
    btn.classList.remove('btn-adding');
    btn.textContent = 'Add to Cart';
  }, 900);
}

/* ---------- Rentals and services: ask for a booking ---------- */

const BOOKING_DRAFT_KEY = 'skiri_booking_draft';
const BOOKING_TRY_KEY = 'skiri_booking_try';
const bookingField = (name) => document.getElementById(`${name}-${product.productId}`);
const isServiceProduct = () => listingTypeOf(product) === 'service';

function bookingValues() {
  const v = {};
  ['variety', 'start', 'end', 'time', 'name', 'phone', 'notes'].forEach((n) => { const el = bookingField(n); v[n] = el ? el.value.trim() : ''; });
  return v;
}

/**
 * What this booking costs, in one line, before it is sent. The same sum as bookingTotal in Bookings.gs: only plain rates
 * ("Per day", "Per week") are counted, everything else is for the seller to say.
 */
function bookingEstimateText(v) {
  const rate = product.variants.find((x) => x.variantId === v.variety);
  if (!rate || !v.start || (!isServiceProduct() && !v.end)) return '';
  const price = formatMoney(rate.price);
  const ask = `Rate: ${rate.label}, ${price}. The seller tells you the total.`;
  if (isServiceProduct()) return ask;
  const days = Math.round((Date.parse(v.end) - Date.parse(v.start)) / 86400000);
  if (!(days > 0)) return '';
  const n = `${days} day${days === 1 ? '' : 's'}`;
  const label = String(rate.label).toLowerCase();
  if (/[\d\u00bd]|half|hour|person|month/.test(label)) return `${n}. ${ask}`;
  if (/\b(week|weeks|weekly)\b/.test(label)) {
    const weeks = days / 7;
    return days % 7 === 0 ? `${weeks} week${weeks === 1 ? '' : 's'} \u00d7 ${price} = ${formatMoney(weeks * rate.price)}`
      : `This rate is for whole weeks and you chose ${n}. Choose another rate or other days, or ask the seller for the price.`;
  }
  return /\b(day|days|daily|night|nights)\b/.test(label) ? `${n} \u00d7 ${price} = ${formatMoney(days * rate.price)}` : `${n}. ${ask}`;
}

function wireBooking(btn) {
  btn.addEventListener('click', () => onRequestBooking(btn));
  // What was typed before the sign-in, else the name and phone this device or account already knows.
  let draft = {};
  try {
    const d = JSON.parse(localStorage.getItem(BOOKING_DRAFT_KEY));
    if (d && d.productId === product.productId && Date.now() - d.at < 86400000) draft = d.values || {};
  } catch (e) { /* no draft */ }
  let known = {};
  try { known = JSON.parse(localStorage.getItem('skiri_checkout_profile')) || {}; } catch (e) { /* never ordered here */ }
  const me = (typeof CustomerAuth !== 'undefined' && CustomerAuth.getCustomer()) || {};
  const fill = Object.assign({}, draft, { name: draft.name || me.name || known.customerName || '', phone: draft.phone || me.phone || known.customerPhone || '' });
  Object.keys(fill).forEach((n) => {
    const el = bookingField(n);
    if (!el || !fill[n] || (el.value && n !== 'variety')) return;
    if (n !== 'variety' || product.variants.some((x) => x.variantId === fill[n])) el.value = fill[n];
  });
  const now = new Date();
  bookingField('start').min = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  const show = () => { bookingField('estimate').textContent = bookingEstimateText(bookingValues()); };
  ['variety', 'start', 'end'].forEach((n) => { const el = bookingField(n); if (el) el.addEventListener('change', show); });
  show();
}

function signInToBook() {
  try { localStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify({ productId: product.productId, at: Date.now(), values: bookingValues() })); } catch (e) { /* typed again, as before */ }
  window.location.href = CustomerAuth.signInUrl('book');
}

async function onRequestBooking(btn) {
  // Guests are viewers (owner decision, Oct 2026): booking needs a sign-in,
  // then straight back to this page, with what was typed.
  if (!CustomerAuth.getToken()) return signInToBook();
  const pid = product.productId;
  const service = isServiceProduct();
  const v = bookingValues();
  const statusEl = document.getElementById(`booking-status-${pid}`);
  const wrong = !v.name || !v.phone ? 'Please enter your name and phone number.'
    : !isCustomerPhoneValid(v.phone) ? 'Local phone numbers must start with 730 or 630. For an overseas number, include your country code (e.g. +64\u2026).'
    : service && !v.start ? 'Please choose a day.'
    : !service && (!v.start || !v.end) ? 'Please choose a pick-up and return date.'
    : !service && v.start >= v.end ? 'Return date must be after pick-up date.'
    : !service && (product.taken || []).some((r) => v.start < r.to && r.from < v.end) ? 'Those dates are already booked. Please choose different dates.' : '';
  if (wrong) return setFormStatus(statusEl, wrong, 'error');

  const busyDone = setButtonBusy(btn, 'Sending');
  setFormStatus(statusEl, '');

  const asked = { storeSlug: slug, productId: pid, variantId: v.variety, startDate: v.start, endDate: service ? v.start : v.end, startTime: v.time };
  const res = await Api.post('createBookingRequest', Object.assign({
    customerSession: CustomerAuth.getToken(), customerName: v.name, customerPhone: v.phone, notes: v.notes,
    // The same request sent again (no answer came back) stays one request.
    requestId: sendOnceId(BOOKING_TRY_KEY, asked)
  }, asked));
  if (res.ok || !/^Network error/.test(res.error || '')) sendOnceDone(BOOKING_TRY_KEY);
  if (!res.ok && res.signInRequired) {
    CustomerAuth.clearSession();
    return signInToBook();
  }

  if (!res.ok) {
    setFormStatus(statusEl, res.error || 'Could not send this booking request.', 'error');
    busyDone();
    return;
  }
  busyDone({ keep: true });
  btn.disabled = true;
  btn.textContent = 'Requested';
  sendOnceDone(BOOKING_DRAFT_KEY);
  setFormStatus(statusEl, 'Booking request sent. It is not confirmed yet: the seller says yes or no' + (res.emailedBuyer ? ', and we email you.' : '.'), 'success');

  // This page rendered no way to reach the seller at all after a request - the
  // store page had the contact block and this one, which is where most rental
  // requests actually come from, silently did not.
  const contactEl = document.getElementById(`booking-contact-${pid}`);
  if (contactEl) {
    contactEl.insertAdjacentHTML('beforebegin', `<p class="helper-text booking-next">${storeContact.pay.length ? `How to pay, once confirmed: this seller takes ${escapeHtml(storeContact.pay.join(', '))}. ` : ''}To cancel, message the seller.
      <a href="customer-dashboard.html#my-bookings">See your request</a></p>`);
    contactEl.innerHTML = sellerContactButtons({
      phone: storeContact.phone,
      whatsapp: storeContact.whatsapp,
      messenger: storeContact.messenger
    });
    contactEl.classList.remove('hidden');
    wireContactUnavailable();
  }
}

/* ---------- Ratings & reviews ---------- */

// Loaded after the product itself so a slow or missing Reviews tab can never
// delay or block the thing the customer actually came for.
async function loadReviews(productId) {
  const section = document.getElementById('reviews-section');
  // Came from "Review ..." in an order: open, not folded.
  if (location.hash === '#reviews-section') { section.open = true; setTimeout(() => section.scrollIntoView({ block: 'start' }), 300); }
  const statusEl = document.getElementById('reviews-status');
  section.hidden = false;

  const stop = startLoadingMessage(statusEl);
  const res = await Api.get('listProductReviews', { productId });
  stop();

  if (!res.ok) {
    showLoadFailedMessage(statusEl);
    return;
  }
  statusEl.textContent = '';
  renderReviewSummary(res);
  renderReviewList(res.reviews || []);
  renderReviewForm(productId, res.reviews || []);
}

/**
 * The line on the closed toggle.
 *
 * The section is shut when the page loads, so this is the only thing most
 * shoppers ever see of the reviews - it has to carry the score, or a product
 * with twelve happy customers looks identical to one with none.
 */
function renderReviewToggleScore(data) {
  const el = document.getElementById('reviews-toggle-score');
  if (!el) return;
  const count = Number(data.count) || 0;
  if (count === 0) {
    el.textContent = 'No reviews yet';
    return;
  }
  const avg = Number(data.average);
  el.textContent = `★ ${avg.toFixed(1)} · ${count} review${count === 1 ? '' : 's'}`;
}

function renderReviewSummary(data) {
  renderReviewToggleScore(data);
  const el = document.getElementById('reviews-summary');
  const count = Number(data.count) || 0;
  if (count === 0) {
    // The toggle already says "No reviews yet", so this line does not repeat it.
    // Still explicitly words rather than zero stars, which reads as a bad score.
    el.innerHTML = '<p class="helper-text">Be the first to review this product.</p>';
    return;
  }

  const avg = Number(data.average);
  const dist = data.distribution || [0, 0, 0, 0, 0];
  const rows = [5, 4, 3, 2, 1]
    .map((star) => {
      const n = Number(dist[star - 1]) || 0;
      const pct = count ? Math.round((n / count) * 100) : 0;
      return `<div class="rating-bar-row">
          <span class="rating-bar-label"><span class="rating-bar-star-num">${star}</span><span class="rating-bar-star">★</span></span>
          <span class="rating-bar"><span class="rating-bar-fill" style="width:${pct}%"></span></span>
          <span class="rating-bar-count">${n}</span>
        </div>`;
    })
    .join('');

  el.innerHTML = `
    <div class="reviews-average">
      <strong class="reviews-average-value">${avg.toFixed(1)}</strong>
      ${renderStars(avg, count)}
      <span class="helper-text">${count} review${count === 1 ? '' : 's'}</span>
    </div>
    <div class="rating-bars">${rows}</div>`;
}

function renderReviewList(reviews) {
  const el = document.getElementById('reviews-list');
  el.innerHTML = reviews
    .map(
      (r) => `
      <article class="review-item">
        <div class="review-head">
          ${renderStars(r.rating, 1).replace(/<span class="rating-count">.*?<\/span>/, '')}
          <span class="review-author">${escapeHtml(r.customerName || 'Customer')}</span>
          ${r.verifiedPurchase ? '<span class="review-verified">✓ Verified purchase</span>' : ''}
        </div>
        ${r.comment ? `<p class="review-comment">${escapeHtml(r.comment)}</p>` : ''}
        <p class="review-date helper-text">${escapeHtml(formatReviewDate(r.createdAt))}</p>
      </article>`
    )
    .join('');
}

function formatReviewDate(iso) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString();
}

// Only a signed-in customer can review, and only once. Everyone else is told
// why rather than being shown a form that will be rejected on submit.
function renderReviewForm(productId, reviews) {
  const slot = document.getElementById('review-form-slot');
  const signedIn = typeof CustomerAuth !== 'undefined' && CustomerAuth.getToken();

  if (!signedIn) {
    slot.innerHTML =
      '<p class="helper-text review-signin-prompt">' +
      '<a href="customer-login.html">Sign in or create an account</a> to leave a review.</p>';
    return;
  }

  const profile = CustomerAuth.getProfile && CustomerAuth.getProfile();
  const mine = profile && reviews.some((r) => r.customerName === profile.name);
  if (mine) {
    slot.innerHTML = '<p class="helper-text">You have already reviewed this product.</p>';
    return;
  }

  slot.innerHTML = `
    <form class="review-form" id="review-form">
      <fieldset class="review-stars-field">
        <legend>Your rating</legend>
        ${[1, 2, 3, 4, 5]
          .map(
            (n) => `<label class="review-star-choice">
              <input type="radio" name="reviewRating" value="${n}" required>
              <span>${n}★</span>
            </label>`
          )
          .join('')}
      </fieldset>
      <div class="field">
        <label for="review-comment">Your review <span class="helper-text">(optional)</span></label>
        <textarea id="review-comment" rows="3" maxlength="1000"></textarea>
      </div>
      <p class="form-error hidden" id="review-error"></p>
      <button type="submit" class="btn btn-primary" id="review-submit">Submit review</button>
    </form>`;

  document.getElementById('review-form').addEventListener('submit', (e) => onSubmitReview(e, productId));
}

async function onSubmitReview(e, productId) {
  e.preventDefault();
  const errorEl = document.getElementById('review-error');
  const btn = document.getElementById('review-submit');
  const checked = document.querySelector('input[name="reviewRating"]:checked');

  errorEl.classList.add('hidden');
  if (!checked) {
    errorEl.textContent = 'Please choose a rating.';
    errorEl.classList.remove('hidden');
    return;
  }

  const busyDone = setButtonBusy(btn, 'Submitting');

  const res = await Api.post('submitReview', {
    token: CustomerAuth.getToken(),
    productId,
    rating: Number(checked.value),
    comment: document.getElementById('review-comment').value.trim()
  });

  busyDone();

  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not submit your review.';
    errorEl.classList.remove('hidden');
    return;
  }
  await loadReviews(productId);
}
