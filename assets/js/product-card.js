// Shared storefront product-card renderer, used by store.html and product.html.
//
// opts.storeSlug turns the photo and the product name into links to that
// product's own page, which is where the ratings, the review form and the
// shipping note live. store.html passes it; product.html deliberately does not
// - the card there IS the product page, and a card that links to itself is a
// dead tap.
//
// Only the photo and the name are links, never the whole card. The card also
// holds a variant <select>, a quantity <input>, Add to Cart and, on a rental, a
// whole booking form: interactive controls cannot nest inside a link, and a
// stray tap that navigated away mid-booking would throw away what the customer
// had typed.
function renderProductCard(product, opts) {
  const href = opts && opts.storeSlug
    ? `product.html?store=${encodeURIComponent(opts.storeSlug)}&product=${encodeURIComponent(product.productId)}`
    : '';

  // Photo links carry tabindex="-1": they lead to the same place as the name
  // link directly below them, so a second tab stop on every card is noise.
  // Deliberately NOT aria-hidden, which would take the photo's alt text with
  // it. draggable="false" keeps a mouse drag across the gallery from picking
  // the link up instead of swiping the photos.
  const photoLink = (inner) => (href
    ? `<a class="product-card-link" href="${escapeAttr(href)}" tabindex="-1">${inner}</a>`
    : inner);
  const drag = href ? ' draggable="false"' : '';

  const options = product.variants
    .map((v) => `<option value="${v.variantId}" data-price="${v.price}">${escapeHtml(v.label)} — ${formatMoney(v.price)}</option>`)
    .join('');

  // Every photo the product has (helpers.js productOwnPhotos), cover first.
  const photos = productOwnPhotos(product);
  const n = photos.length;
  const media =
    n > 1
      ? `<div class="product-gallery-track">
          ${photos.map((u, i) => photoLink(`<img class="product-image" src="${escapeHtml(optimizedImageUrl(u, IMG_W.card))}"${srcsetAttr(u, IMG_SIZES_CARD)} alt="Photo ${i + 1} of ${escapeHtml(product.name)}" loading="lazy" decoding="async"${drag}>`)).join('')}
        </div>`
      : n === 1
      ? photoLink(`<img class="product-image" src="${escapeHtml(optimizedImageUrl(photos[0], IMG_W.card))}"${srcsetAttr(photos[0], IMG_SIZES_CARD)} alt="${escapeHtml(product.name)}" loading="lazy" decoding="async"${drag}>`)
      : photoLink(`<div class="placeholder-swatch category-${escapeHtml(categoryIdOf(product.category))}" aria-hidden="true">${escapeHtml(initials(product.name))}</div>`);

  const thumbs =
    n > 1
      ? `<div class="product-gallery-thumbs">
          ${photos.map((u, i) => `<button type="button" class="product-gallery-thumb${i === 0 ? ' active' : ''}" data-index="${i}"><img src="${escapeHtml(optimizedImageUrl(u, IMG_W.thumb))}" alt="Photo ${i + 1} of ${escapeHtml(product.name)}" loading="lazy" decoding="async"></button>`).join('')}
        </div>`
      : '';

  const pid = escapeHtml(product.productId);

  // The one link per card that keyboard and screen-reader users actually land
  // on, which is why this one keeps its tab stop while the photo above drops
  // its own.
  const nameHtml = href
    ? `<a class="product-card-link product-name-link" href="${escapeAttr(href)}">${escapeHtml(product.name)}</a>`
    : escapeHtml(product.name);

  // Same label as the browse cards use (formatPriceLabel in helpers.js), so
  // a product's price reads identically whether you meet it while browsing
  // or on the store's own page. Previously the price only existed inside
  // the variant <option> labels, which the grid layout buries.
  const priceText = formatPriceLabel(product.variants);

  if (isBookingListing(product)) {
    const isService = listingTypeOf(product) === 'service';
    const availabilityBadge =
      product.available === false
        ? '<span class="availability-badge availability-badge--unavailable">Booked today</span>'
        : product.available === true
        ? '<span class="availability-badge availability-badge--available">Available</span>'
        : '';
    return `
      <article class="product-card product-card--booking" data-product-id="${pid}">
        ${media}
        ${thumbs}
        <div class="product-card-body">
          <h3 class="product-name">${nameHtml} ${availabilityBadge}</h3>
          <strong class="product-price">${priceText}</strong>
          ${product.description ? `<p class="product-desc">${escapeHtml(product.description)}</p>` : ''}
          ${productDetailsHtml(product)}
          <div class="product-controls">
            <label class="sr-only" for="variety-${pid}">Choose a rate for ${escapeHtml(product.name)}</label>
            <select id="variety-${pid}" class="variety-select">${options}</select>
          </div>
          <div class="booking-dates-row">
            <div class="booking-date-field">
              <label class="booking-date-label" for="start-${pid}">${isService ? 'Day' : 'Pick-up date'}</label>
              <input id="start-${pid}" class="booking-start-input" type="date" aria-label="${isService ? 'Day' : 'Pick-up date'}">
            </div>
            <div class="booking-date-field">
              ${isService
    ? `<label class="booking-date-label" for="time-${pid}">Time (optional)</label>
              <input id="time-${pid}" class="booking-end-input" type="time" aria-label="Time (optional)">`
    : `<label class="booking-date-label" for="end-${pid}">Return date</label>
              <input id="end-${pid}" class="booking-end-input" type="date" aria-label="Return date">`}
            </div>
          </div>
          ${takenText(product) ? `<p class="helper-text booking-taken">${escapeHtml(takenText(product))}</p>` : ''}
          <p class="booking-estimate" id="estimate-${pid}" aria-live="polite"></p>
          <div class="booking-contact-fields">
            <label class="sr-only" for="name-${pid}">Your name</label>
            <input id="name-${pid}" class="booking-name-input" placeholder="Your name">
            <label class="sr-only" for="phone-${pid}">Phone number</label>
            <input id="phone-${pid}" class="booking-phone-input" placeholder="Phone number" inputmode="tel">
            <label class="sr-only" for="notes-${pid}">Notes (optional)</label>
            <textarea id="notes-${pid}" class="booking-notes-input" placeholder="Notes (optional)"></textarea>
          </div>
          <div class="product-actions">
            <button type="button" class="btn btn-primary request-booking-btn" data-product-id="${pid}" data-product-name="${escapeHtml(product.name)}">
              Request Booking
            </button>
          </div>
          <p class="booking-request-status helper-text" id="booking-status-${pid}" role="status"></p>
          <div class="booking-vendor-contact hidden" id="booking-contact-${pid}"></div>
        </div>
      </article>
    `;
  }

  // Single products and products with options (Oct 2026): a manual photo
  // gallery, and for options the picker (product-options-ui.js). Nothing is
  // pre-selected - the hidden variety value stays empty until the shopper has
  // chosen a combination that can be bought.
  if ((product.productType === 'options' || product.productType === 'single') && typeof OptionsUI !== 'undefined') {
    const isOptions = product.productType === 'options';
    const only = !isOptions ? product.variants[0] : null;
    const soldOut = only && only.stockQty != null && only.stockQty <= 0;
    const singleStatus = only
      ? `<p class="option-status" aria-live="polite">${soldOut ? '<span class="option-stock option-stock--out">Sold out</span>'
        : only.stockQty != null && only.stockQty <= 5 ? `<span class="option-stock option-stock--low">Only ${only.stockQty} left</span>` : 'In stock'}${only.sku ? ` · <span class="option-sku">SKU ${escapeHtml(only.sku)}</span>` : ''}</p>`
      : '';
    return `
    <article class="product-card product-card--options" data-product-id="${pid}">
      <div class="pdp-gallery">${OptionsUI.galleryHtml(product, OptionsUI.galleryFor(product, {}))}</div>
      <div class="product-card-body">
        <h3 class="product-name">${nameHtml}</h3>
        <strong class="product-price">${priceText}</strong>
        ${product.description ? `<p class="product-desc">${escapeHtml(product.description)}</p>` : ''}
          ${productDetailsHtml(product)}
        ${isOptions ? OptionsUI.pickerHtml(product) : singleStatus}
        <input type="hidden" id="variety-${pid}" class="variety-select" value="${only && !soldOut ? escapeHtml(only.variantId) : ''}">
        <div class="product-actions">
          <label class="sr-only" for="qty-${pid}">Quantity</label>
          <input id="qty-${pid}" class="qty-input" type="number" min="1" value="1" inputmode="numeric"${only && only.stockQty != null && only.stockQty > 0 ? ` max="${only.stockQty}"` : ''}>
          <button type="button" class="btn btn-primary add-to-cart-btn" data-product-id="${pid}" data-product-name="${escapeHtml(product.name)}"${isOptions || soldOut ? ' disabled' : ''} aria-describedby="${isOptions ? 'option-status-' + pid : ''}">
            Add to Cart
          </button>
        </div>
      </div>
    </article>
  `;
  }

  return `
    <article class="product-card" data-product-id="${pid}">
      ${media}
      ${thumbs}
      <div class="product-card-body">
        <h3 class="product-name">${nameHtml}</h3>
        <strong class="product-price">${priceText}</strong>
        ${product.description ? `<p class="product-desc">${escapeHtml(product.description)}</p>` : ''}
          ${productDetailsHtml(product)}
        <div class="product-controls">
          <label class="sr-only" for="variety-${pid}">Choose an option for ${escapeHtml(product.name)}</label>
          <select id="variety-${pid}" class="variety-select">${options}</select>
        </div>
        <div class="product-actions">
          <label class="sr-only" for="qty-${pid}">Quantity</label>
          <input id="qty-${pid}" class="qty-input" type="number" min="1" value="1" inputmode="numeric">
          <button type="button" class="btn btn-primary add-to-cart-btn" data-product-id="${pid}" data-product-name="${escapeHtml(product.name)}">
            Add to Cart
          </button>
        </div>
      </div>
    </article>
  `;
}

/** The days of a rental that are gone: "Already taken: 5 Feb 2027 to 8 Feb 2027. The return day is free again." */
function takenText(product) {
  const list = (product.taken || []).slice(0, 6).map((r) => `${dayText(r.from)} to ${dayText(r.to)}`);
  return list.length ? `Already taken: ${list.join(', ')}${product.taken.length > 6 ? ' and more' : ''}. The return day is free again.` : '';
}
