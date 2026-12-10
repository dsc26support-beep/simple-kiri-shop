document.addEventListener('DOMContentLoaded', init);

let currentProducts = [];
let currentSlug = null;
let currentStorePhone = null;
let currentStoreMessenger = null;
let currentStoreWhatsapp = null;

async function init() {
  currentSlug = getQueryParam('store');
  const statusEl = document.getElementById('products-status');
  const listEl = document.getElementById('product-list');

  if (!currentSlug) {
    statusEl.textContent = 'No store specified. Go back to the store directory.';
    return;
  }

  localStorage.setItem('skiri_active_store', currentSlug);

  const stopLoading = startLoadingMessage(statusEl);
  const request = Api.get('listProducts', { storeSlug: currentSlug });
  // The request this page paints from; whenIdle() waits for it (helpers.js).
  window.__criticalReady = request;
  // Published synchronously, before the await, so the chat window can hand off
  // to this request instead of issuing its own (see loadVendorHeader).
  window.__storeInfoPromise = request.then(
    (r) => (r && r.ok ? { storeName: r.storeName, logoUrl: r.storeLogoUrl } : null)
  );
  const res = await request;
  stopLoading();
  if (!res.ok) {
    showLoadFailedMessage(statusEl);
    return;
  }

  // Publish for the shared chat window (see storeIsOpen in chat-window.js).
  // storeOpen is absent on an older backend; only an explicit false closes.
  window.__storeOpen = res.storeOpen !== false;
  renderStoreClosedState(window.__storeOpen);

  document.title = res.storeName + ' — Mwakete';
  const location = storeLocationLabel(res.storeIsland, res.storeVillage);
  document.getElementById('store-name-tagline').textContent = location ? `${shortStoreName(res.storeName)} | ${location}` : shortStoreName(res.storeName);

  if (res.storeLogoUrl) {
    const logoImg = document.getElementById('store-logo-img');
    logoImg.src = optimizedImageUrl(res.storeLogoUrl, IMG_W.logo);
    logoImg.alt = res.storeName;
    logoImg.classList.remove('hidden');
  }

  renderStoreBadges(res.sellerBadges);

  // Follow / Like / per-store offers (Engagement.gs). Feature-detected: if the
  // backend has no engagement actions yet, the row stays hidden and nothing
  // about the page changes.
  initEngagement(currentSlug);

  currentStorePhone = res.storePhone || null;
  currentStoreMessenger = res.storeMessenger || null;
  currentStoreWhatsapp = res.storeWhatsapp || null;

  const phoneLine = document.getElementById('store-phone-line');
  if (res.storePhone) {
    phoneLine.textContent = res.storePhone;
    phoneLine.classList.remove('hidden');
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

  // The shared product card needs to know whose cart a product goes in.
  // Shown compact here (no place, delivery or badges): the store's own are
  // already at the top of the page, once.
  currentProducts = res.products.map((p) => Object.assign({ storeSlug: currentSlug, storeName: res.storeName }, p));

  if (currentProducts.length === 0) {
    statusEl.textContent = 'This store has no products listed yet.';
  } else {
    statusEl.textContent = '';
    listEl.innerHTML = currentProducts.map((p) => renderBrowseProductCard(p, { compact: true })).join('');
    fitPriceLabels(listEl);
    recordProductViewsOnce(currentProducts.map((p) => p.productId));
  }

  renderStoreProfile(res);

  recordStoreVisitOnce(currentSlug);
  if (typeof recordRecentStore === 'function') recordRecentStore(currentSlug, res);   // Recent Views
  recordMarketingClickFromUrl();
  wireProductEvents();
  wireGalleryScrollSync();
  wireProductsSearch();
  loadSimilarProducts();
  scrollToRequestedProduct();
}

// Filters this store's own already-loaded product list client-side - no
// extra request, since currentProducts is the store's full catalog (unlike
// the paginated cross-store directory on stores.html, a single store's
// products are all loaded up front already).
function filterCurrentProducts(query) {
  const q = query.trim().toLowerCase();
  if (!q) return currentProducts;
  return currentProducts.filter((p) => {
    const haystack = `${p.name} ${p.description || ''} ${p.category || ''}`.toLowerCase();
    return haystack.indexOf(q) !== -1;
  });
}

function renderFilteredProducts(query) {
  const statusEl = document.getElementById('products-status');
  const listEl = document.getElementById('product-list');
  const filtered = filterCurrentProducts(query);

  if (filtered.length === 0) {
    statusEl.textContent = query.trim() ? `No products match "${query.trim()}".` : 'This store has no products listed yet.';
    listEl.innerHTML = '';
    return;
  }

  statusEl.textContent = '';
  listEl.innerHTML = filtered.map((p) => renderBrowseProductCard(p, { compact: true })).join('');
  fitPriceLabels(listEl);
  // Re-render replaces the gallery track elements, and their scroll sync
  // (wireGalleryScrollSync) is per-element, not delegated like the click
  // handler in wireProductEvents - has to be redone after every re-render.
  wireGalleryScrollSync();
}

// Live-filters as the customer types (debounced), same pattern as the store
// directory search on stores.html - Enter/Search button also works.
function wireProductsSearch() {
  const form = document.getElementById('products-search-form');
  const input = document.getElementById('products-search-input');
  let debounceTimer = null;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(debounceTimer);
    renderFilteredProducts(input.value);
  });

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => renderFilteredProducts(input.value), 300);
  });
}

// Trending-product cards on the home page link here with ?product=<id> so a
// customer landing on a store with many listings sees the exact item they
// clicked, not just the top of the catalog - then finds "Similar Products"
// naturally below it, same as any other visit to this page.
function scrollToRequestedProduct() {
  const productId = getQueryParam('product');
  if (!productId) return;
  const card = document.querySelector(`.product-card[data-product-id="${CSS.escape(productId)}"]`);
  if (!card) return;
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.add('product-highlight');
  card.addEventListener('animationend', () => card.classList.remove('product-highlight'), { once: true });
}

async function loadSimilarProducts() {
  if (currentProducts.length === 0) return;

  const category = currentProducts[0].category || 'general';
  const res = await Api.get('searchProducts', { category });
  if (!res.ok) return;

  // Same category (via the search call above) is only half the bar - a
  // candidate also needs to share at least one equivalent word with one of
  // this store's own product names (case/1-typo insensitive), so "similar
  // products" actually resembles what's being viewed rather than just
  // sharing a broad category like "general".
  const ownNames = currentProducts.map((p) => p.name);
  const similar = res.products
    .filter((p) => p.storeSlug !== currentSlug)
    // Booking listings have no add-to-cart affordance, which
    // renderBrowseProductCard's grid assumes every card has.
    .filter((p) => !isBookingListing(p))
    .filter((p) => ownNames.some((name) => namesShareEquivalentWord(name, p.name)))
    .slice(0, 10);
  if (similar.length === 0) return;

  document.getElementById('similar-products-list').innerHTML = similar
    .map((p) => renderBrowseProductCard(p, { cardClass: 'similar-product-card' }))
    .join('');
  document.getElementById('similar-section').classList.remove('hidden');
  // Only the similar row (other stores) carries badges and delivery icons;
  // the store's own cards are compact.
  mountBadgeLegend('store-badge-legend', similar);
  // After unhiding: a hidden element has no width to measure against.
  fitPriceLabels(document.getElementById('similar-products-list'));
  recordProductViewsOnce(similar.map((p) => p.productId));
}

// Cart.addItem() is instant (localStorage) - this is a brief cosmetic
// flourish confirming the click registered, not a real wait state.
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

// A booking request is a one-shot action per card (unlike Add to Cart,
// which can repeat) - success leaves the button permanently disabled with a
// "Requested" label rather than reverting after a timeout.
async function onRequestBooking(btn) {
  // Guests are viewers (owner decision, Oct 2026): booking needs a sign-in,
  // then straight back to this page.
  if (!CustomerAuth.getToken()) {
    window.location.href = CustomerAuth.signInUrl('book');
    return;
  }
  const productId = btn.dataset.productId;
  const product = currentProducts.find((p) => p.productId === productId);
  if (!product) return;

  const statusEl = document.getElementById(`booking-status-${productId}`);
  const select = document.getElementById(`variety-${productId}`);
  const startInput = document.getElementById(`start-${productId}`);
  const endInput = document.getElementById(`end-${productId}`);
  const nameInput = document.getElementById(`name-${productId}`);
  const phoneInput = document.getElementById(`phone-${productId}`);
  const notesInput = document.getElementById(`notes-${productId}`);

  const customerName = nameInput.value.trim();
  const customerPhone = phoneInput.value.trim();
  if (!customerName || !customerPhone) {
    setFormStatus(statusEl, 'Please enter your name and phone number.', 'error');
    return;
  }
  if (!startInput.value || !endInput.value) {
    setFormStatus(statusEl, 'Please choose a start and end date.', 'error');
    return;
  }
  if (startInput.value >= endInput.value) {
    setFormStatus(statusEl, 'End date must be after start date.', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = 'Sending<span class="btn-saving-dots"><span></span><span></span><span></span></span>';
  // Through the helper, not .textContent: clearing the text alone would leave
  // the status-error class behind, and the success message that follows would
  // render red.
  setFormStatus(statusEl, '');

  const res = await Api.post('createBookingRequest', {
    customerSession: CustomerAuth.getToken(),
    storeSlug: currentSlug,
    productId,
    variantId: select.value,
    startDate: startInput.value,
    endDate: endInput.value,
    customerName,
    customerPhone,
    notes: notesInput.value.trim()
  });
  if (!res.ok && res.signInRequired) {
    CustomerAuth.clearSession();
    window.location.href = CustomerAuth.signInUrl('book');
    return;
  }

  if (!res.ok) {
    setFormStatus(statusEl, res.error || 'Could not send this booking request.', 'error');
    btn.disabled = false;
    btn.textContent = 'Request Booking';
    return;
  }

  btn.textContent = 'Requested';
  setFormStatus(statusEl, 'Booking request sent — the vendor will confirm or decline.', 'success');
  renderBookingVendorContact(productId);
}

// Shown once a booking request succeeds, alongside the "vendor will
// confirm or decline" status - waiting on the vendor shouldn't mean the
// customer has no way to reach them in the meantime.
function renderBookingVendorContact(productId) {
  const contactEl = document.getElementById(`booking-contact-${productId}`);
  if (!contactEl) return;

  // All three, whether or not the seller has them: a missing button used to
  // just vanish, which reads as Mwakete being broken rather than as the seller
  // not having WhatsApp. An unavailable one says so when tapped.
  contactEl.innerHTML = sellerContactButtons({
    phone: currentStorePhone,
    whatsapp: currentStoreWhatsapp,
    messenger: currentStoreMessenger
  });
  contactEl.classList.remove('hidden');
  wireContactUnavailable();
}

function wireProductEvents() {
  document.getElementById('product-list').addEventListener('click', (e) => {
    const thumbBtn = e.target.closest('.product-gallery-thumb');
    if (thumbBtn) {
      const card = thumbBtn.closest('.product-card');
      const track = card.querySelector('.product-gallery-track');
      if (track) track.scrollTo({ left: track.clientWidth * Number(thumbBtn.dataset.index), behavior: 'smooth' });
      card.querySelectorAll('.product-gallery-thumb').forEach((b) => b.classList.remove('active'));
      thumbBtn.classList.add('active');
      return;
    }

    const bookingBtn = e.target.closest('.request-booking-btn');
    if (bookingBtn) {
      onRequestBooking(bookingBtn);
      return;
    }

    const btn = e.target.closest('.add-to-cart-btn');
    if (!btn) return;

    const productId = btn.dataset.productId;
    const product = currentProducts.find((p) => p.productId === productId);
    if (!product) return;

    const select = document.getElementById(`variety-${productId}`);
    const qtyInput = document.getElementById(`qty-${productId}`);
    const variant = product.variants.find((v) => v.variantId === select.value);
    if (!variant) return;
    const requestedQty = Math.max(1, parseInt(qtyInput.value, 10) || 1);

    const qty = clampToAvailableStock(currentSlug, variant, requestedQty, product.name);
    if (qty === null) return;

    Cart.addItem(currentSlug, {
      variantId: variant.variantId,
      productId: product.productId,
      label: `${product.name} — ${variant.label}`,
      unitPrice: variant.price,
      qty,
      tiers: variant.tiers,
      minQty: variant.minQty,
      imageUrl: Cart.photoFor(product, variant.variantId)
    });

    showAddingToCartState(btn);
    const feedback = document.getElementById('cart-feedback');
    feedback.textContent = qty < requestedQty
      ? `Only ${qty} left of ${product.name} (${variant.label}) - added ${qty} to your cart.`
      : qty > requestedQty
        ? `Minimum order is ${variant.minQty} - added ${qty} × ${product.name} (${variant.label}) to your cart.`
        : `Added ${qty} × ${product.name} (${variant.label}) to your cart.`;
    setTimeout(() => {
      feedback.textContent = '';
    }, 4000);
  });
}

// Scroll doesn't bubble, so each gallery track needs its own listener rather
// than the single delegated click listener used for the rest of the grid.
// Keeps the thumb dots in sync when the customer swipes the image directly
// instead of tapping a thumb.
function wireGalleryScrollSync() {
  document.querySelectorAll('.product-gallery-track').forEach((track) => {
    track.addEventListener(
      'scroll',
      () => {
        const index = Math.round(track.scrollLeft / track.clientWidth);
        const card = track.closest('.product-card');
        card.querySelectorAll('.product-gallery-thumb').forEach((b, i) => b.classList.toggle('active', i === index));
      },
      { passive: true }
    );
  });
}



/**
 * The seller's badges, at detail size with their own explanations.
 *
 * Interactive because these are not inside a link, unlike the badges on a
 * product card. Filled in the same task as the product grid, so the row and the
 * products land together rather than the row arriving first and pushing them
 * down.
 */
/**
 * Phones and tablets: the profile at the top of the page (owner request, Nov
 * 2026; store.html #store-profile, hidden on a computer by CSS). No message
 * button since 1 Nov - the round chat button does that. Everything
 * here is the seller's own data, so it is set as text, never as HTML; the
 * colour was checked as #rrggbb by the server before it reaches a style.
 */
function renderStoreProfile(res) {
  const box = document.getElementById('store-profile');
  if (!box) return;
  const $p = (id) => document.getElementById(id);
  const name = res.storeName || 'Store';
  const open = res.storeOpen !== false;
  // Cover, logo, open dot, verified tick: shared with cart and checkout (store-cover.js).
  StoreCover.fill({ storeName: name, logoUrl: res.storeLogoUrl, coverUrl: res.storeCoverUrl, color: res.storeColor, isOpen: open, sellerBadges: res.sellerBadges });
  const photos = profilePhotos();

  $p('sp-name').textContent = name;
  const place = storeLocationLabel(res.storeIsland, res.storeVillage);
  // Open is the green dot; closed is said in words too (orders still go through).
  const meta = $p('sp-meta');
  meta.innerHTML = '<span class="sp-closed">Closed - you can still order</span>';
  meta.hidden = open;

  // Only what the seller wrote - no made-up line when they have not.
  const bio = String(res.storeBio || '').trim();
  const bioEl = $p('sp-bio');
  bioEl.textContent = bio;
  bioEl.hidden = !bio;
  const full = $p('sp-bio-full');
  full.textContent = bio;
  full.hidden = !bio;

  $p('sp-place').textContent = place ? '📍 ' + place : '';
  if (res.storePhone) { $p('sp-phone').textContent = '📞 ' + res.storePhone; $p('sp-phone').hidden = false; }
  $p('sp-delivery').innerHTML = document.getElementById('store-delivery-icons').innerHTML;
  const pay = document.getElementById('store-payment-line');
  $p('sp-payment').innerHTML = pay.innerHTML;
  $p('sp-payment').hidden = !pay.innerHTML;
  if (typeof renderSellerBadges === 'function') {
    $p('sp-badges').innerHTML = renderSellerBadges(res.sellerBadges, { size: 'detail' });
    if (typeof wireSellerBadges === 'function') wireSellerBadges($p('sp-badges'));
  }

  // Info: the details panel slides up from the bottom (owner, 2 Nov 2026).
  $p('sp-sheet-title').textContent = name;
  const sheet = $p('sp-sheet');
  const openSheet = () => { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); };
  const closeSheet = () => { if (typeof sheet.close === 'function') sheet.close(); else sheet.removeAttribute('open'); };
  $p('sp-more').addEventListener('click', openSheet);
  // About stays on show; "More..." reveals Products, Photos and Share (owner, 10 Dec 2026).
  const expandBtn = $p('sp-expand');
  expandBtn.addEventListener('click', () => {
    const open = expandBtn.getAttribute('aria-expanded') !== 'true';
    expandBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    $p('sp-expand-label').textContent = open ? 'Less' : 'More...';
    document.querySelectorAll('.sp-extra').forEach((b) => { b.hidden = !open; });
  });
  bioEl.addEventListener('click', openSheet);   // the two-line bio leads to the whole of it
  $p('sp-sheet-close').addEventListener('click', closeSheet);
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });   // the dimmed area outside the panel

  // The store's own seller, signed in on this phone: change the banner and logo here.
  wireOwnerProfileEdits(res);

  $p('sp-share').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}?store=${encodeURIComponent(currentSlug)}`;
    try {
      if (navigator.share) { await navigator.share({ title: name, url }); return; }
      await navigator.clipboard.writeText(url);
      showOrderSentPopup('Link copied', 1600);
    } catch (e) { /* closed the share sheet */ }
  });

  // Back: to where the shopper came from on this site, else the store list.
  $p('sp-back').addEventListener('click', (e) => {
    if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) { e.preventDefault(); history.back(); }
  });

  const tabP = $p('sp-tab-products');
  const tabF = $p('sp-tab-photos');
  // The count sits in a badge on the icon's top-right corner (always shown,
  // even 0); the word under each icon is static in the markup.
  $p('sp-count-products').textContent = currentProducts.length;
  $p('sp-count-photos').textContent = photos.length;
  const show = (photosTab) => {
    tabP.setAttribute('aria-pressed', photosTab ? 'false' : 'true');
    tabF.setAttribute('aria-pressed', photosTab ? 'true' : 'false');
    document.body.classList.toggle('sp-on-photos', photosTab);
    const grid = document.getElementById('store-photos');
    grid.hidden = !photosTab;
    if (photosTab && !grid.childElementCount) {
      grid.innerHTML = photos.length ? photos.map((ph) => `<a href="product.html?store=${encodeURIComponent(currentSlug)}&product=${encodeURIComponent(ph.productId)}"><img src="${escapeAttr(optimizedImageUrl(ph.url, IMG_W.card))}" alt="${escapeAttr(ph.name)}" loading="lazy"></a>`).join('')
        : '<p class="helper-text">No photos yet.</p>';
    }
  };
  tabP.addEventListener('click', () => show(false));
  tabF.addEventListener('click', () => show(true));
}

/**
 * One sign-in (2 Nov 2026): a seller signed in with their Mwakete account but
 * with no store session on this device yet gets one here, so the edit tools
 * appear without another sign-in. Asked at most once a day per account on this
 * device when the account has no store (or another one), so shoppers do not pay
 * for a backend call on every store page. Not after the seller pressed Log out.
 * Answers { token, profile } for THIS store, or null.
 */
async function storeSessionFromAccount() {
  if (typeof CustomerAuth === 'undefined' || !CustomerAuth.getToken()) return null;
  const customer = CustomerAuth.getCustomer() || {};
  const memoKey = 'mwk_store_of:' + (customer.customerId || '');
  try {
    if (localStorage.getItem('mwk_seller_signed_out') === '1') return null;
    const memo = JSON.parse(localStorage.getItem(memoKey) || 'null');
    if (memo && Date.now() - memo.at < 86400000 && memo.slug !== currentSlug) return null;
  } catch (e) { return null; }
  const r = await Api.post('ownerFromCustomer', { customerToken: CustomerAuth.getToken() });
  const slug = r.ok && r.owner ? r.owner.storeSlug : '';
  try { localStorage.setItem(memoKey, JSON.stringify({ slug, at: Date.now() })); } catch (e) { /* private mode */ }
  if (!r.ok || !r.token || slug !== currentSlug) return null;
  try {
    localStorage.setItem('skiri_owner_token', r.token);
    localStorage.setItem('skiri_owner_profile', JSON.stringify(r.owner));
  } catch (e) { return null; }
  return { token: r.token, profile: r.owner };
}

/**
 * The seller of THIS store, signed in on this device (the session owner.html
 * pages use), gets camera buttons on the banner and the logo. The server
 * checks the token and only ever changes the token's own store; this only
 * decides whether to show the buttons.
 */
async function wireOwnerProfileEdits(res) {
  let token = '';
  let profile = null;
  try {
    token = localStorage.getItem('skiri_owner_token') || '';
    profile = JSON.parse(localStorage.getItem('skiri_owner_profile') || 'null');
  } catch (e) { return; }
  if (!token || !profile || profile.storeSlug !== currentSlug) {
    const opened = await storeSessionFromAccount();
    if (!opened) return;
    ({ token, profile } = opened);
  }
  const $p = (id) => document.getElementById(id);
  const status = $p('sp-upload-status');
  $p('sp-cam-cover').hidden = false;
  $p('sp-cam-logo').hidden = false;
  $p('sp-dot').hidden = true;   // the camera takes that corner of the logo
  const remember = (key, url) => {
    try { profile[key] = url; localStorage.setItem('skiri_owner_profile', JSON.stringify(profile)); } catch (e) { /* private mode */ }
  };
  const upload = async (input, action, maxSize, done) => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    status.innerHTML = loadingMessageHtml('Uploading');
    try {
      const { base64, mimeType } = await compressImage(file, maxSize, 0.85);
      const r = await Api.post(action, { token, imageBase64: base64, mimeType });
      if (!r.ok) {
        status.textContent = r.errorKind === 'auth' || /auth|session|log ?in|sign ?in/i.test(r.error || '') ? 'Please log in to your store again, then try once more.' : (r.error || 'Could not upload that photo.');
        return;
      }
      done(r);
      status.textContent = 'Saved - customers see it now.';
      setTimeout(() => { status.textContent = ''; }, 3000);
    } catch (err) {
      status.textContent = 'Could not use that photo. Try another one.';
    }
  };
  $p('sp-cover-input').addEventListener('change', (e) => upload(e.target, 'uploadStoreCover', 1600, (r) => {
    const img = $p('sp-cover-img');
    img.src = optimizedImageUrl(r.coverUrl, 1200);
    img.hidden = false;
    remember('coverUrl', r.coverUrl);
  }));
  $p('sp-logo-input').addEventListener('change', (e) => upload(e.target, 'uploadStoreLogo', 512, (r) => {
    const img = $p('sp-avatar-img');
    img.src = optimizedImageUrl(r.logoUrl, IMG_W.logo);
    img.alt = res.storeName || '';
    img.hidden = false;
    $p('sp-avatar-initials').textContent = '';
    remember('logoUrl', r.logoUrl);
  }));
}

/** Every product photo, cover first per product, each once. */
function profilePhotos() {
  const seen = new Set();
  const out = [];
  currentProducts.forEach((p) => {
    const urls = (p.images && p.images.length ? p.images : [p.imageUrl]).filter(Boolean);
    urls.forEach((u) => { if (!seen.has(u)) { seen.add(u); out.push({ url: u, productId: p.productId, name: p.name }); } });
  });
  return out;
}

function renderStoreBadges(ids) {
  const el = document.getElementById('store-seller-badges');
  if (!el || typeof renderSellerBadges !== 'function') return;
  el.innerHTML = renderSellerBadges(ids, { size: 'detail' });
  wireSellerBadges(el);
}

/**
 * A closed store stays fully orderable - same as chat, an order placed while
 * closed just waits for the owner to come back and process it (see
 * actionCreateOrder in Orders.gs). The banner is purely informational, so a
 * customer isn't left wondering whether a slow reply means nobody saw it.
 */
function renderStoreClosedState(open) {
  const existing = document.getElementById('store-closed-banner');
  if (open) {
    if (existing) existing.remove();
    return;
  }
  if (existing) return;
  const banner = document.createElement('div');
  banner.id = 'store-closed-banner';
  banner.className = 'store-closed-banner';
  banner.setAttribute('role', 'status');
  banner.innerHTML =
    '<span class="store-closed-pill">Closed</span>' +
    '<span>This store is closed right now. You can still order — they’ll process it when they reopen.</span>';
  const anchor = document.getElementById('store-name-tagline');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(banner, anchor.nextSibling);
}

/* ---- Follow / Like / per-store offers (Engagement.gs, CESN Stage 2) ---- */

let engageState = { following: false, liked: false, consent: false, signedIn: false };

function engageToken() {
  return (typeof CustomerAuth !== 'undefined' && CustomerAuth.getToken) ? CustomerAuth.getToken() : null;
}

function gotoSignIn() {
  const next = location.pathname.replace(/^\//, '') + location.search;
  location.href = 'customer-login.html?next=' + encodeURIComponent(next);
}

async function initEngagement(slug) {
  const row = document.getElementById('sp-engage');
  if (!row || !slug || typeof Api === 'undefined') return;
  const token = engageToken();
  let res;
  try { res = await Api.post('getStoreEngagement', token ? { storeSlug: slug, token } : { storeSlug: slug }); } catch (e) { return; }
  if (!res || !res.ok) return;   // older backend: leave the row hidden
  engageState = { following: !!res.following, liked: !!res.liked, consent: !!res.consent, signedIn: !!res.signedIn };
  row.hidden = false;
  renderEngagement(res.followers || 0, res.likes || 0);
  wireEngagement(slug);
}

function renderEngagement(followers, likes) {
  const followBtn = document.getElementById('sp-follow');
  const likeBtn = document.getElementById('sp-like');
  const label = document.getElementById('sp-follow-label');
  const likeCount = document.getElementById('sp-like-count');
  const meta = document.getElementById('sp-follow-count');
  const offers = document.getElementById('sp-offers');
  const offersBox = document.getElementById('sp-offers-box');
  if (followBtn) followBtn.setAttribute('aria-pressed', engageState.following ? 'true' : 'false');
  if (label) label.textContent = engageState.following ? 'Following' : 'Follow';
  if (likeBtn) likeBtn.setAttribute('aria-pressed', engageState.liked ? 'true' : 'false');
  if (likeCount) likeCount.textContent = String(likes);
  if (meta) meta.textContent = followers === 1 ? '1 follower' : followers + ' followers';
  // The per-store offers opt-in only makes sense for a signed-in shopper.
  if (offers) offers.hidden = !engageState.signedIn;
  if (offersBox) offersBox.checked = engageState.consent;
}

function wireEngagement(slug) {
  const followBtn = document.getElementById('sp-follow');
  const likeBtn = document.getElementById('sp-like');
  const offersBox = document.getElementById('sp-offers-box');
  if (followBtn && !followBtn.dataset.wired) {
    followBtn.dataset.wired = '1';
    followBtn.addEventListener('click', () => toggleEngage(slug, 'follow'));
  }
  if (likeBtn && !likeBtn.dataset.wired) {
    likeBtn.dataset.wired = '1';
    likeBtn.addEventListener('click', () => toggleEngage(slug, 'like'));
  }
  if (offersBox && !offersBox.dataset.wired) {
    offersBox.dataset.wired = '1';
    offersBox.addEventListener('change', () => onOffersToggle(slug));
  }
}

async function toggleEngage(slug, kind) {
  const token = engageToken();
  if (!token) { gotoSignIn(); return; }
  const isFollow = kind === 'follow';
  const on = isFollow ? !engageState.following : !engageState.liked;
  const action = isFollow ? (on ? 'followStore' : 'unfollowStore') : (on ? 'likeStore' : 'unlikeStore');
  const btn = document.getElementById(isFollow ? 'sp-follow' : 'sp-like');
  if (btn) btn.disabled = true;
  let res;
  try { res = await Api.post(action, { storeSlug: slug, token }); } catch (e) { res = null; }
  if (btn) btn.disabled = false;
  if (!res || !res.ok) return;
  engageState.following = !!res.following;
  if (typeof res.liked === 'boolean') engageState.liked = res.liked;
  engageState.signedIn = true;
  renderEngagement(res.followers || 0, res.likes || 0);
}

async function onOffersToggle(slug) {
  const token = engageToken();
  const box = document.getElementById('sp-offers-box');
  if (!token) { if (box) box.checked = false; gotoSignIn(); return; }
  const want = box.checked;
  box.disabled = true;
  let res;
  try { res = await Api.post('setStoreMarketingConsent', { storeSlug: slug, token, optIn: want }); } catch (e) { res = null; }
  box.disabled = false;
  if (res && res.ok) engageState.consent = !!res.consent;
  else box.checked = !want;
}
