document.addEventListener('DOMContentLoaded', init);

// google-signin.js would otherwise render Google's button on DOMContentLoaded,
// into a block that is still inside the hidden confirmation section - Google
// measures the container at render time, so that can produce a 0-height button.
// showAccountOffer() calls initGoogleSignIn() once the block is on screen.
// Set at script scope, not inside init(), because google-signin.js is a later
// deferred script: both run before DOMContentLoaded, in tag order.
window.GOOGLE_SIGNIN_DEFER = true;

let currentSlug = null;
/* The id of an order that was sent but never answered, kept on the device: the store may well have it. Ordering the same
 * again (also from a fresh page) sends the same id, and the server answers with the first order instead of making a second.
 * The server remembers an id for an hour, so an older one is worth nothing. */
const ORDER_TRY_KEY = 'skiri_order_try';
function orderRequestIdFor(payload) {
  return sendOnceId(ORDER_TRY_KEY, [payload.storeSlug, payload.customerEmail, payload.deliveryMethod, payload.island, payload.village, payload.items]);
}
function forgetOrderTry() {
  sendOnceDone(ORDER_TRY_KEY);
}
let storeInfo = null;

const CHECKOUT_PROFILE_KEY = 'skiri_checkout_profile';
// Villages a truck route physically reaches at the South Tarawa/North Tarawa
// causeway boundary - fuzzy-matched (case/1-typo insensitive). Used both as
// an inclusion list (South Tarawa vendor -> these North Tarawa villages) and
// an exclusion list (North Tarawa vendor -> everywhere on North Tarawa
// EXCEPT these three) - see computeEligibleDeliveryMethods below.
const TRUCK_ELIGIBLE_VILLAGES = ['buota', 'abatao', 'tabiteuea'];

const cartHref = () => `cart.html?store=${encodeURIComponent(currentSlug)}`;
const checkoutHref = () => `checkout.html?store=${encodeURIComponent(currentSlug)}`;

async function init() {
  // ?store= (from the cart) wins over the remembered store: with two stores open in two tabs, the remembered one is
  // whichever was opened last, and the wrong goods were ordered.
  const remembered = localStorage.getItem('skiri_active_store');
  currentSlug = getQueryParam('store') || remembered;
  const errorEl = document.getElementById('checkout-error');
  if (currentSlug && Cart.getCart(currentSlug).length) {
    try { localStorage.setItem('skiri_active_store', currentSlug); } catch (e) { /* storage unavailable - the address still says it */ }
    document.getElementById('back-to-cart-link').href = cartHref();
    document.getElementById('sp-back').href = cartHref();
  }

  if (!currentSlug || Cart.getCart(currentSlug).length === 0) {
    // Signed in, but no store was ever opened in this browser: an account made from the link in the mail app. The cart
    // waits in the browser where it was filled, and the cart page says so.
    window.location.href = !remembered && CustomerAuth.getToken() ? 'cart.html?elsewhere=1' : (currentSlug ? cartHref() : 'cart.html');
    return;
  }
  // Guests are viewers (owner decision, Oct 2026): sign in first, then come
  // straight back here - the cart is kept on this phone meanwhile.
  if (!CustomerAuth.getToken()) {
    window.location.href = CustomerAuth.signInUrl('order', checkoutHref());
    return;
  }

  populateCheckoutIslandSelect();
  wireCheckoutLocationFields();
  document.getElementById('delivery-method-options').addEventListener('change', updateReviewTotal);
  prefillSavedCheckoutProfile();
  useAccountEmail();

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
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not load this store.';
    document.getElementById('place-order-btn').disabled = true;
    // Say the options failed to load - never that the store cannot deliver.
    showDeliveryLoadError();
    return;
  }
  storeInfo = res.store;
  // Invoices.gs: "I need an invoice" only for a store that sends them.
  document.getElementById('checkout-invoice').hidden = !storeInfo.invoicesOffered;
  const pay = paymentText();
  document.getElementById('checkout-pay').textContent = pay;
  document.getElementById('checkout-pay').hidden = !pay;
  // publicOwnerFields exposes isOpen; share it with the chat window.
  window.__storeOpen = storeInfo.isOpen !== false;
  // Phones/tablets: the store's cover on top (store-cover.js); back goes to the cart.
  if (typeof StoreCover !== 'undefined') StoreCover.fill(storeInfo);
  document.getElementById('store-name-tagline').textContent = `Checkout — ${shortStoreName(storeInfo.storeName)}`;

  if (storeInfo.logoUrl) {
    const logoImg = document.getElementById('store-logo-img');
    logoImg.src = optimizedImageUrl(storeInfo.logoUrl, IMG_W.logo);
    logoImg.alt = storeInfo.storeName;
    logoImg.classList.remove('hidden');
  }

  const phoneLine = document.getElementById('store-phone-line');
  if (storeInfo.phone) {
    phoneLine.textContent = storeInfo.phone;
    phoneLine.classList.remove('hidden');
  }

  document.getElementById('store-delivery-icons').innerHTML = renderDeliveryIcons({
    truck: storeInfo.deliveryTruck,
    ship: storeInfo.deliveryShip,
    airCargo: storeInfo.deliveryAirCargo,
    pickPay: storeInfo.deliveryPickPay,
    truckCost: storeInfo.deliveryTruckCost,
    shipCost: storeInfo.deliveryShipCost,
    airCargoCost: storeInfo.deliveryAirCargoCost
  });

  const priceChanges = await Cart.refreshPrices(currentSlug);
  renderOrderReview();
  Cart.showPriceNotice(document.getElementById('order-review'), priceChanges);
  updateDeliveryMethods();

  document.getElementById('checkout-form').addEventListener('submit', onSubmit);
  document.getElementById('customer-email').addEventListener('blur', onEmailBlur);

  // After prefillSavedCheckoutProfile() has run, so a returning shopper whose
  // details were restored from the device is not treated as having edited them.
  UnsavedGuard.watch(document.getElementById('checkout-form'));
}

/** "This store takes IB, Cash." - or '' when the seller has not said. */
function paymentText() {
  const list = (storeInfo && storeInfo.paymentOptions) || [];
  return list.length ? `How to pay: this store takes ${list.join(', ')}. The store tells you which account or number to use.` : '';
}

/* ---------- Saved checkout profile (same device, next time) ---------- */

function loadSavedCheckoutProfile() {
  try {
    return JSON.parse(localStorage.getItem(CHECKOUT_PROFILE_KEY)) || null;
  } catch (e) {
    return null;
  }
}

function saveCheckoutProfile(profile) {
  try {
    localStorage.setItem(CHECKOUT_PROFILE_KEY, JSON.stringify(profile));
  } catch (e) {
    // storage full/unavailable - not worth failing checkout over
  }
}

function prefillSavedCheckoutProfile() {
  const saved = loadSavedCheckoutProfile();
  if (!saved) return;

  document.getElementById('customer-name').value = saved.customerName || '';
  document.getElementById('customer-phone').value = saved.customerPhone || '';
  document.getElementById('customer-email').value = saved.customerEmail || '';

  if (saved.island) {
    document.getElementById('checkout-island').value = saved.island;
    populateCheckoutVillageSelect(saved.island, saved.village || '');
  }
}

// The order goes under the signed-in account's email (the server uses it
// whatever is sent), so the box shows that address and can't be changed here.
function useAccountEmail() {
  const customer = CustomerAuth.getCustomer();
  const input = document.getElementById('customer-email');
  if (!customer || !customer.email || !input) return;
  input.value = customer.email;
  input.readOnly = true;
  if (!customer.name) return;
  const name = document.getElementById('customer-name');
  if (name && !name.value) name.value = customer.name;
}

/* ---------- Island / village selects (mirrors owner-settings.js) ---------- */

function populateCheckoutIslandSelect() {
  const select = document.getElementById('checkout-island');
  select.innerHTML = ['<option value="">Select an island…</option>']
    .concat(Object.keys(KIRIBATI_ISLANDS).map((island) => `<option value="${escapeHtml(island)}">${escapeHtml(island)}</option>`))
    .join('');
}

function populateCheckoutVillageSelect(island, selectedVillage) {
  const villageSelect = document.getElementById('checkout-village');
  const otherField = document.getElementById('checkout-village-other-field');
  const otherInput = document.getElementById('checkout-village-other');
  const villages = KIRIBATI_ISLANDS[island] || [];

  villageSelect.innerHTML = ['<option value="">Select a village…</option>']
    .concat(villages.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`))
    .concat([`<option value="${escapeHtml(KIRIBATI_OTHER_VILLAGE)}">${escapeHtml(KIRIBATI_OTHER_VILLAGE)}</option>`])
    .join('');

  if (selectedVillage && villages.indexOf(selectedVillage) !== -1) {
    villageSelect.value = selectedVillage;
    otherField.classList.add('hidden');
    otherInput.value = '';
  } else if (selectedVillage) {
    villageSelect.value = KIRIBATI_OTHER_VILLAGE;
    otherField.classList.remove('hidden');
    otherInput.value = selectedVillage;
  } else {
    villageSelect.value = '';
    otherField.classList.add('hidden');
    otherInput.value = '';
  }
}

function wireCheckoutLocationFields() {
  document.getElementById('checkout-island').addEventListener('change', (e) => {
    populateCheckoutVillageSelect(e.target.value, '');
    updateDeliveryMethods();
  });

  document.getElementById('checkout-village').addEventListener('change', (e) => {
    const otherField = document.getElementById('checkout-village-other-field');
    if (e.target.value === KIRIBATI_OTHER_VILLAGE) {
      otherField.classList.remove('hidden');
    } else {
      otherField.classList.add('hidden');
      document.getElementById('checkout-village-other').value = '';
    }
    updateDeliveryMethods();
  });

  document.getElementById('checkout-village-other').addEventListener('input', updateDeliveryMethods);
}

function getCustomerIsland() {
  return document.getElementById('checkout-island').value;
}

function getCustomerVillage() {
  const villageSelect = document.getElementById('checkout-village');
  if (villageSelect.value === KIRIBATI_OTHER_VILLAGE) {
    return document.getElementById('checkout-village-other').value.trim();
  }
  return villageSelect.value;
}

/* ---------- Delivery method eligibility ---------- */

function customerVillageMatchesTruckList(customerVillage) {
  const tokens = tokenizeProductName(customerVillage);
  return tokens.some((t) => TRUCK_ELIGIBLE_VILLAGES.some((target) => wordsAreEquivalent(t, target)));
}

/**
 * Client-side mirror of the server's computeEligibleDeliveryMethods in
 * Orders.gs - this is only for UI (showing/hiding options); the server
 * re-derives the same rules and is the actual source of truth, since this
 * endpoint is public and unauthenticated.
 *
 * Eligibility is organized around the VENDOR's own island:
 *  - South Tarawa vendor: truck to South Tarawa + the 3 listed North Tarawa
 *    villages; ship blocked to South Tarawa only; air blocked to South/North
 *    Tarawa only.
 *  - North Tarawa vendor: truck to North Tarawa EXCEPT the 3 listed
 *    villages; ship ("boat") to South Tarawa only, as the one exception that
 *    lets them reach off-island at all; air never available.
 *  - Any other (outer island) vendor: truck only to their own same island;
 *    ship and air only to South Tarawa.
 *
 * Pick & Pay (in-person pickup, always free) is eligible for any customer
 * location whenever the vendor has it enabled - it doesn't involve a
 * delivery route, so none of the island/village logic above applies to it.
 */
/**
 * THE ONE QUESTION ABOUT ROUTES: may off-island freight (ship or air cargo)
 * move from the seller's island to the customer's?
 *
 * Truck is not asked here - it is a same-island question, plus the one
 * causeway exception, and each branch below decides it for itself.
 *
 * THE LINE ISLANDS CORRIDOR. Tabuaeran and Teraina have no freight route of
 * their own: everything moves through Kiritimati. So they connect to
 * Kiritimati and to nothing else, in either direction - including Tarawa,
 * which they could reach until this rule existed. Offering a direct Tarawa
 * route would be a promise the boats do not keep, and an order that strands
 * somewhere is worse than an order never taken.
 *
 * Two consequences worth naming, because neither was written down and both
 * fall out of "Kiritimati only":
 *   - Tabuaeran <-> Teraina is NO. They are both corridor islands; neither is
 *     Kiritimati.
 *   - A Tarawa store can no longer reach Tabuaeran or Teraina, and they
 *     cannot reach it. That is a route removed, not just one not added.
 *
 * Everything outside the corridor is unchanged: South Tarawa reaches every
 * other island, and every other island reaches South Tarawa and nowhere else.
 */
function isLineOuterIsland(island) {
  return island === 'Tabuaeran' || island === 'Teraina';
}

function offIslandRouteExists(storeIsland, customerIsland) {
  if (storeIsland === customerIsland) return false;
  if (isLineOuterIsland(storeIsland)) return customerIsland === 'Kiritimati';
  if (isLineOuterIsland(customerIsland)) return storeIsland === 'Kiritimati';
  if (storeIsland === 'South Tarawa') return true;
  return customerIsland === 'South Tarawa';
}

const SHIP_MIN = 500; // the same amount as in Orders.gs
/** Said when only the size of the order keeps ship away: the store sends by ship, and there is a route. */
function shipFromText() {
  if (!storeInfo || !storeInfo.deliveryShip) return '';
  const subtotal = Cart.getTotal(currentSlug);
  if (subtotal >= SHIP_MIN || !getCustomerIsland() || !offIslandRouteExists(storeInfo.island || '', getCustomerIsland())) return '';
  return `This store also sends by ship, for orders from ${formatMoney(SHIP_MIN)}. Yours is ${formatMoney(subtotal)}.`;
}

function computeEligibleDeliveryMethods(subtotal) {
  if (!storeInfo) return [];
  const customerIsland = getCustomerIsland();
  const customerVillage = getCustomerVillage();
  const storeIsland = storeInfo.island || '';
  const eligible = [];
  const shipOk = storeInfo.deliveryShip && subtotal >= SHIP_MIN;
  // Whatever this page decides, Orders.gs decides again from the same rules
  // before an order is written - this copy exists so a shopper is not offered
  // something that will be refused, not to be the thing that authorises it.
  const routeExists = offIslandRouteExists(storeIsland, customerIsland);

  if (storeIsland === 'South Tarawa') {
    if (storeInfo.deliveryTruck) {
      if (customerIsland === 'South Tarawa') eligible.push('truck');
      else if (customerIsland === 'North Tarawa' && customerVillageMatchesTruckList(customerVillage)) eligible.push('truck');
    }
    if (shipOk && routeExists) eligible.push('ship');
    if (storeInfo.deliveryAirCargo && routeExists && customerIsland !== 'North Tarawa') eligible.push('airCargo');
  } else if (storeIsland === 'North Tarawa') {
    if (storeInfo.deliveryTruck && customerIsland === 'North Tarawa' && !customerVillageMatchesTruckList(customerVillage)) eligible.push('truck');
    if (shipOk && routeExists) eligible.push('ship');
    // Air Cargo is never offered by a North Tarawa vendor.
  } else {
    if (storeInfo.deliveryTruck && customerIsland === storeIsland) eligible.push('truck');
    if (shipOk && routeExists) eligible.push('ship');
    if (storeInfo.deliveryAirCargo && routeExists) eligible.push('airCargo');
  }

  if (storeInfo.deliveryPickPay) eligible.push('pickPay');

  return eligible;
}

function updateDeliveryMethods() {
  if (!storeInfo) return;
  const subtotal = Cart.getTotal(currentSlug);
  renderDeliveryMethodOptions(computeEligibleDeliveryMethods(subtotal));
}

// storeInfo's cost fields are named deliveryTruckCost/deliveryShipCost/
// deliveryAirCargoCost (see publicOwnerFields in Auth.gs) - not
// "<method>Cost". pickPay has no cost field at all since it's always free.
function deliveryCostOf(m) {
  if (m === 'pickPay') return 0;
  return storeInfo['delivery' + m[0].toUpperCase() + m.slice(1) + 'Cost'];
}

// A paid method whose fee the vendor has never filled in. publicOwnerFields
// maps a blank cost cell to null and a real zero to 0, so null is
// unambiguously "not set" - it must never be presented or charged as Free,
// which is what happened before. Pick & Pay is the one method free by design.
function isNegotiatedDelivery(m) {
  return m !== 'pickPay' && deliveryCostOf(m) == null;
}

// Reuse the store chat that is already on this page rather than adding a
// second contact path.
function openStoreChat() {
  var fab = document.getElementById('chat-fab');
  if (fab) fab.click();
}

function hideDeliveryAlert() {
  const el = document.getElementById('delivery-alert');
  el.className = 'delivery-alert hidden';
  el.innerHTML = '';
}

// "We know the options, and none reach you." Always offers a way out so the
// customer is never stuck: change the destination above, or open the chat.
function showDeliveryUnavailable() {
  const el = document.getElementById('delivery-alert');
  el.className = 'delivery-alert delivery-alert--unavailable';
  el.innerHTML =
    (shipFromText()
      ? `<p class="delivery-alert-text">${escapeHtml(shipFromText().replace('also sends', 'sends to your island'))} Add more to your cart, or contact the store.</p>`
      : '<p class="delivery-alert-text">This store can\'t deliver to your island/village with an available method. ' +
        'Double-check your selection above, or contact the store directly.</p>') +
    '<button type="button" class="btn btn-small delivery-alert-btn" id="delivery-contact-store">Contact Store</button>';
  document.getElementById('delivery-contact-store').addEventListener('click', openStoreChat);
}

// Distinct from the above on purpose: here the store's delivery configuration
// never loaded, so we do NOT know what is available. Saying "this store can't
// deliver" would be a guess presented as fact, so this is a neutral error with
// a retry instead.
function showDeliveryLoadError() {
  const el = document.getElementById('delivery-alert');
  el.className = 'delivery-alert delivery-alert--failed';
  el.innerHTML =
    '<p class="delivery-alert-text">We could not load this store\'s delivery options just now. ' +
    'This does not mean the store cannot deliver to you.</p>' +
    '<button type="button" class="btn btn-small delivery-alert-btn" id="delivery-retry">Try again</button>';
  document.getElementById('delivery-retry').addEventListener('click', () => window.location.reload());
}

function renderDeliveryMethodOptions(eligible) {
  const container = document.getElementById('delivery-method-options');
  const helpEl = document.getElementById('delivery-method-help');
  const placeOrderBtn = document.getElementById('place-order-btn');

  const previouslyChecked = container.querySelector('input[name="deliveryMethod"]:checked');
  const previousValue = previouslyChecked ? previouslyChecked.value : null;

  if (eligible.length === 0) {
    container.innerHTML = '';
    if (document.getElementById('checkout-island').value) {
      helpEl.textContent = '';
      showDeliveryUnavailable();
    } else {
      helpEl.textContent = 'Choose your island and village first — available delivery methods depend on where you and the store are.';
      hideDeliveryAlert();
    }
    placeOrderBtn.disabled = true;
    updateReviewTotal();
    return;
  }

  hideDeliveryAlert();
  helpEl.textContent = shipFromText();
  placeOrderBtn.disabled = false;

  // Default the selection to Pick & Pay when it's available (it's free and
  // needs no delivery arrangement) - otherwise the first eligible method.
  // A previously-chosen method always wins on re-render.
  // Keep the customer's choice only while it is still eligible - changing
  // island used to leave a stale value selected (or nothing checked at all)
  // while Place Order stayed enabled.
  const keepPrevious = previousValue && eligible.indexOf(previousValue) !== -1;
  const defaultMethod = keepPrevious ? previousValue : (eligible.indexOf('pickPay') !== -1 ? 'pickPay' : eligible[0]);

  container.innerHTML = eligible
    .map((m) => {
      const cost = deliveryCostOf(m);
      // null = fee never set -> negotiated; 0 = genuinely free.
      const priceText = cost == null ? ' — To Be Negotiated' : cost === 0 ? ' — Free' : ` — ${formatMoney(cost)}`;
      const checked = m === defaultMethod;
      return `
        <label class="delivery-method-option">
          <input type="radio" name="deliveryMethod" value="${m}" ${checked ? 'checked' : ''}>
          ${DELIVERY_ICON_SVG[m]}
          <span>${escapeHtml(DELIVERY_ICON_LABELS[m])}${priceText}</span>
        </label>
      `;
    })
    .join('');

  updateReviewTotal();
}

// The phone is needed only when something is delivered (owner decision, Oct
// 2026): Pick up & pay is collected in person, so there it is optional. The
// server applies the same rule (Orders.gs).
function phoneRequiredFor(method) {
  return method !== 'pickPay';
}

function updatePhoneRequirement() {
  const selected = document.querySelector('input[name="deliveryMethod"]:checked');
  const required = phoneRequiredFor(selected ? selected.value : '');
  const input = document.getElementById('customer-phone');
  if (!input) return;
  input.required = required;
  document.getElementById('phone-optional').hidden = required;
  document.getElementById('phone-why').textContent = required
    ? 'Needed for delivery, so the seller or driver can reach you.'
    : 'Optional for Pick up & pay - you collect it in person. Add it if the seller may need to call you.';
}

function updateReviewTotal() {
  updatePhoneRequirement();
  const subtotal = Cart.getTotal(currentSlug);
  const selected = document.querySelector('input[name="deliveryMethod"]:checked');
  const cost = selected && storeInfo ? deliveryCostOf(selected.value) : null;
  const negotiated = !!(selected && storeInfo && isNegotiatedDelivery(selected.value));
  // An unknown fee is not zero. It stays out of the total rather than silently
  // adding $0 and presenting the result as a final price.
  const deliveryCost = negotiated || cost == null ? 0 : cost;

  document.getElementById('review-subtotal').textContent = formatMoney(subtotal);

  const deliveryRow = document.getElementById('delivery-review-row');
  if (selected) {
    deliveryRow.classList.remove('hidden');
    document.getElementById('delivery-review-label').textContent = 'Delivery';
    document.getElementById('review-delivery-cost').textContent = negotiated
      ? 'To Be Negotiated'
      : deliveryCost === 0 ? 'Free' : formatMoney(deliveryCost);
  } else {
    deliveryRow.classList.add('hidden');
  }

  const noteEl = document.getElementById('delivery-negotiated-note');
  if (negotiated) {
    noteEl.textContent = 'Shipping fee and delivery date to be negotiated. Chat with store for more details.';
    noteEl.classList.remove('hidden');
  } else {
    noteEl.textContent = '';
    noteEl.classList.add('hidden');
  }

  document.getElementById('review-total').textContent = formatMoney(subtotal + deliveryCost);
}

// Fire-and-forget: if the customer has typed a plausible email but hasn't
// placed the order yet, record it so an abandoned-cart reminder can follow
// up later if they never come back to finish checking out. Never blocks or
// shows errors - this must stay invisible to a customer who's just filling
// in a form.
function onEmailBlur(e) {
  const email = e.target.value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return;

  const cart = Cart.getCart(currentSlug);
  Api.post('saveAbandonedCart', {
    storeSlug: currentSlug,
    email,
    items: cart.map((line) => ({ productId: line.productId, variantId: line.variantId, qty: line.qty }))
  }).catch(() => {});
}

function renderOrderReview() {
  const cart = Cart.getCart(currentSlug);
  document.getElementById('order-review').innerHTML = cart
    .map(
      (line) => `
      <div class="cart-line">
        ${Cart.thumbHtml(line, 'cart-thumb--small')}
        <div class="cart-line-info">${line.qty} × ${escapeHtml(line.label)}</div>
        <strong>${formatMoney(Cart.lineTotal(line))}</strong>
      </div>
    `
    )
    .join('');
  Cart.fillPhotos(currentSlug).then((changed) => { if (changed) renderOrderReview(); });
  document.getElementById('review-subtotal').textContent = formatMoney(Cart.getTotal(currentSlug));
  document.getElementById('delivery-review-row').classList.add('hidden');
  document.getElementById('review-total').textContent = formatMoney(Cart.getTotal(currentSlug));
}

async function onSubmit(e) {
  e.preventDefault();
  const errorEl = document.getElementById('checkout-error');
  errorEl.textContent = '';

  const form = e.target;
  const customerName = form.customerName.value.trim();
  const customerPhone = form.customerPhone.value.trim();
  const customerEmail = form.customerEmail.value.trim();
  const island = getCustomerIsland();
  const village = getCustomerVillage();
  const deliveryMethodInput = document.querySelector('input[name="deliveryMethod"]:checked');

  if (!customerName) {
    errorEl.textContent = 'Please enter your name.';
    return;
  }
  if (!customerPhone && phoneRequiredFor(deliveryMethodInput ? deliveryMethodInput.value : '')) {
    errorEl.textContent = 'Please enter your phone number - it is needed for delivery, so the seller or driver can reach you.';
    document.getElementById('customer-phone').focus();
    return;
  }
  if (customerPhone && !isCustomerPhoneValid(customerPhone)) {
    errorEl.textContent = 'Local phone numbers must start with 730 or 630. For an overseas number, include your country code (e.g. +64…).';
    return;
  }
  // Email used to be optional. It is required now because it is the ONLY thing
  // that ties this order to a person: an order row carries no account id, and
  // the customer dashboard finds someone's orders by matching CustomerEmail
  // (Customers.gs, buildCustomerOrders). Without it the order cannot be looked
  // up later by the shopper, and the seller has no written record to reply to.
  //
  // Checked here rather than left to the `required` attribute, because the form
  // is novalidate - every other rule on this page is enforced in this function
  // and a second, browser-level path would report errors somewhere else.
  //
  // Deliberately NOT enforced in the backend: a phone still holding an older
  // cached build would have its orders rejected outright, which is a worse
  // outcome than an order with no email.
  if (!customerEmail) {
    errorEl.textContent = 'Please enter your email — it is how you can see this order later, and how the store reaches you.';
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    errorEl.textContent = 'That email address does not look right. Please check it.';
    return;
  }
  if (!island || !village) {
    errorEl.textContent = 'Please select your island and village.';
    return;
  }
  if (!deliveryMethodInput) {
    errorEl.textContent = 'Please choose a delivery method.';
    return;
  }

  saveCheckoutProfile({ customerName, customerPhone, customerEmail, island, village });

  const cart = Cart.getCart(currentSlug);
  const payload = {
    storeSlug: currentSlug,
    customerSession: CustomerAuth.getToken(),
    customerName,
    customerPhone,
    customerEmail,
    island,
    village,
    deliveryAddress: `${village}, ${island}`,
    deliveryMethod: deliveryMethodInput.value,
    notes: form.notes.value.trim(),
    wantInvoice: !document.getElementById('checkout-invoice').hidden && document.getElementById('want-invoice').checked,
    items: cart.map((line) => ({ variantId: line.variantId, qty: line.qty }))
  };
  // Same id for a retry of this order (no answer came back), so the server
  // never places it twice; a new one once it has answered.
  payload.requestId = orderRequestIdFor(payload);

  const submitBtn = document.getElementById('place-order-btn');
  submitBtn.disabled = true;
  submitBtn.setAttribute('aria-busy', 'true');
  // The pressed button shows the colourful jumping dots too, matching the
  // rest of the site (the full-screen overlay also shows them).
  submitBtn.innerHTML = 'Placing order<span class="btn-saving-dots"><span></span><span></span><span></span></span>';
  const hideOverlay = showLoadingOverlay();

  const res = await Api.post('createOrder', payload);
  if (res.ok || !/^Network error/.test(res.error || '')) forgetOrderTry();

  hideOverlay();
  submitBtn.disabled = false;
  submitBtn.removeAttribute('aria-busy');
  submitBtn.textContent = 'Place Order';

  // Signed out or expired meanwhile: sign in again rather than offering the
  // send-it-yourself fallback below, which would get round the sign-in.
  if (!res.ok && res.signInRequired) {
    CustomerAuth.clearSession();
    window.location.href = CustomerAuth.signInUrl('order', checkoutHref());
    return;
  }
  if (!res.ok) {
    // The send-it-yourself fallback is only right when the order never reached
    // the store: a dead connection, or a backend still being updated. Any other
    // failure (out of stock, below the minimum, delivery method no longer
    // available...) is the store telling us what to fix, so keep the form on
    // screen and show the reason - the fallback hides it, and the shopper would
    // be told the system is unreachable and send an order that cannot be filled.
    if (/^Network error/.test(res.error || '') || res.outdated) {
      errorEl.textContent = `${res.error || 'Something went wrong.'} You can also send your order directly using the buttons below once you confirm your details.`;
      showFallbackConfirmation(payload, cart);
      return;
    }
    errorEl.textContent = res.error || 'Something went wrong. Please try again.';
    errorEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }

  // The order is placed - what is on screen is no longer unsaved work, and the
  // page is about to show the confirmation.
  UnsavedGuard.markSaved(document.getElementById('checkout-form'));
  Cart.clearCart(currentSlug);

  // The server emails the seller as part of createOrder and reports back
  // whether it went out. When it did, show a brief confirmation popup so the
  // customer knows the seller was notified, then reveal the Order Received
  // page. If the email couldn't be sent, fall straight through to the page
  // (the "Call Seller Now!" button is there for them either way).
  if (res.emailedSeller) {
    await showOrderSentPopup('The seller has been emailed about your order.', 2600);
  }

  showConfirmation(res, payload);
}

function buildSummaryText(orderRef, payload, cart, total, deliveryCost) {
  const lines = cart.map((l) => `- ${l.qty} x ${l.label} = ${formatMoney(Cart.lineTotal(l))}`).join('\n');
  const deliveryLabel = payload.deliveryMethod ? DELIVERY_ICON_LABELS[payload.deliveryMethod] : '';
  const subtotal = cart.reduce((sum, l) => sum + Cart.lineTotal(l), 0);
  const deliveryCostLine = deliveryCost != null ? `Delivery Cost: ${deliveryCost === 0 ? 'Free' : formatMoney(deliveryCost)}\n` : '';

  return `${storeInfo.storeName} - New Order
${orderRef ? 'Order Ref: ' + orderRef : '(order not yet confirmed with the store server — please send this message directly)'}

Customer: ${payload.customerName}
Phone: ${payload.customerPhone || '(not given - Pick up & pay)'}
${payload.deliveryAddress ? 'Address: ' + payload.deliveryAddress + '\n' : ''}${deliveryLabel ? 'Delivery Method: ' + deliveryLabel + '\n' : ''}${payload.notes ? 'Notes: ' + payload.notes + '\n' : ''}
Items:
${lines}

Subtotal: ${formatMoney(subtotal)}
${deliveryCostLine}Total: ${formatMoney(total)}

Hi, I'd like to place this order. Could you please reply and let me know how you'd like me to arrange payment?

Ko rabwa!
`;
}

// Order received: the cover's back arrow goes to the store (keep shopping),
// not to a cart that has just been sent.
function pointBackToStore() {
  if (typeof StoreCover !== 'undefined') StoreCover.setBack(`store.html?store=${encodeURIComponent(currentSlug)}`);
}

function showConfirmation(orderResult, payload) {
  pointBackToStore();
  document.getElementById('checkout-section').classList.add('hidden');
  const confirmSection = document.getElementById('confirmation-section');
  confirmSection.classList.remove('hidden');

  confirmationIs(true);
  document.getElementById('confirmation-intro').textContent =
    `Thank you, ${payload.customerName}! Your order reference is ${orderResult.orderId}.` + (orderResult.emailedBuyer ? ' We emailed you a copy.' : '');
  // Where the buyer pays, writes to the seller and confirms receipt: the order's own room, or the account without rooms.
  const link = document.getElementById('confirmation-order-link');
  link.href = orderResult.orderRoom ? `order-room.html?order=${encodeURIComponent(orderResult.orderId)}&as=buyer` : 'customer-dashboard.html';

  const summaryText = buildSummaryText(orderResult.orderId, payload, orderResult.items.map((i) => ({ label: i.label, unitPrice: i.unitPrice, qty: i.qty })), orderResult.total, orderResult.deliveryCost);
  document.getElementById('order-summary-text').value = summaryText;

  renderOrderContact();
  showAccountOffer(payload);
}

/**
 * Under everything else on the confirmation screen: would you like an account?
 *
 * Deliberately not a step, a modal or a condition. The order is already placed
 * and carries no account id - the customer dashboard finds a shopper's orders by
 * matching CustomerEmail (Customers.gs, buildCustomerOrders) - so an account
 * created in a minute, or next month, picks this order up either way. Nothing is
 * lost by ignoring this, which is exactly why it can sit quietly at the bottom
 * rather than above "CALL SELLER NOW", the one thing on this page that actually
 * gets the order filled.
 *
 * Not shown to someone already signed in: they have an account, and this order
 * is in it.
 *
 * Not shown on the fallback path either (see showFallbackConfirmation) - that
 * order never reached the backend, so there is no Orders row for an account to
 * find, and offering to "keep this order" would be a promise we can't keep.
 */
function showAccountOffer(payload) {
  const box = document.getElementById('post-order-account');
  if (!box) return;
  if (typeof CustomerAuth === 'undefined' || CustomerAuth.getToken()) return;

  // Carry the email they just typed so the sign-up form is one field shorter,
  // and - more importantly - so it matches the address on the order. A typo'd
  // second attempt is an account that never sees this order.
  const email = (payload && payload.customerEmail) || '';
  const link = document.getElementById('post-order-email-link');
  if (link) {
    link.href = 'customer-login.html?tab=signup'
      + (email ? '&email=' + encodeURIComponent(email) : '');
  }

  window.onCustomerSignedIn = onPostOrderSignIn;
  box.hidden = false;
  // Now that the block is laid out, Google's button can be sized correctly.
  if (typeof initGoogleSignIn === 'function') initGoogleSignIn();
}

/**
 * Signed in with Google from the confirmation screen. Stay put: this page is
 * the only place the order summary and the seller's number exist, and the
 * customer has not called them yet.
 */
function onPostOrderSignIn(customer) {
  const wrap = document.getElementById('google-signin-wrap');
  const link = document.getElementById('post-order-email-link');
  const done = document.getElementById('post-order-done');
  if (wrap) wrap.hidden = true;
  if (link) link.hidden = true;
  if (!done) return;
  const name = customer && customer.name ? customer.name : '';
  done.textContent = (name ? name + ', your' : 'Your') + ' account is ready \u2014 this order is saved in My Account.';
  done.hidden = false;
}

/**
 * Call / WhatsApp / Messenger under the order confirmation.
 *
 * The page told the customer to "CALL SELLER NOW" and then offered only a Call
 * button - so a customer whose seller is easiest to reach on WhatsApp had to
 * copy the number out by hand. All three are shown, and an unavailable one says
 * so rather than being hidden.
 */
function renderOrderContact() {
  const el = document.getElementById('order-contact');
  if (!el) return;
  el.innerHTML = sellerContactButtons({
    phone: storeInfo ? storeInfo.phone : '',
    whatsapp: storeInfo ? storeInfo.whatsapp : '',
    messenger: storeInfo ? storeInfo.messenger : ''
  });
  wireContactUnavailable();
}

/** One screen, two very different messages: the store has the order, or it may not. Never say "received" for the second. */
function confirmationIs(received) {
  const pay = received ? paymentText() : '';
  document.getElementById('confirmation-heading').textContent = received ? 'Order Received' : 'Your order is not confirmed yet';
  document.getElementById('confirmation-cta-why').textContent = received ? 'to inform them about your order.' : 'or send them the summary below, if trying again does not help.';
  document.getElementById('confirmation-cta').hidden = false;
  document.getElementById('confirmation-pay').textContent = pay;
  document.getElementById('confirmation-pay').hidden = !pay;
  document.getElementById('confirmation-follow').hidden = !received;
  const again = document.getElementById('order-try-again');
  again.hidden = received;
  // The form is still filled in, and the same order keeps its id (orderRequestIdFor), so this can never order twice.
  again.onclick = () => {
    document.getElementById('confirmation-section').classList.add('hidden');
    document.getElementById('checkout-section').classList.remove('hidden');
    document.getElementById('checkout-form').requestSubmit();
  };
}

function showFallbackConfirmation(payload, cart) {
  const fallbackCost = payload.deliveryMethod && storeInfo ? deliveryCostOf(payload.deliveryMethod) : null;
  const deliveryCost = fallbackCost != null ? fallbackCost : 0;
  const total = Cart.getTotal(currentSlug) + deliveryCost;
  const summaryText = buildSummaryText(null, payload, cart, total, fallbackCost);
  // Reuse the confirmation section as a manual fallback if the API call failed.
  // No auto-redirect here - there's no server-confirmed order yet, so the
  // customer should review and send it themselves rather than being pushed
  // into an email prematurely.
  pointBackToStore();
  document.getElementById('checkout-section').classList.add('hidden');
  document.getElementById('confirmation-section').classList.remove('hidden');
  confirmationIs(false);
  document.getElementById('confirmation-intro').textContent = `We couldn't reach the store's order system, ${payload.customerName}, so we do not know if the store has your order. `
    + 'Your cart is kept. Check your connection and tap Try again: the store never gets the same order twice.';
  // This path matters MORE than the happy one: the order never reached the
  // backend, so reaching the seller by hand is the only thing that completes it.
  renderOrderContact();
  document.getElementById('order-summary-text').value = summaryText;
}
