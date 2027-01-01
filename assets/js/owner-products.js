document.addEventListener('DOMContentLoaded', init);

// The variety block is reused for rentals and services, where "Variety" reads
// wrong - a rental sells a duration, a service sells a named job. These relabel
// the section and each row's first field.
//
// Driven by the LISTING TYPE now, not the category. It used to key off
// 'rentals'/'services' as categories; those became types, and a rental can now
// sit in any category. Kept local to the owner form - it is portal copy, not
// shared logic.
//
// The label is now just the noun. The example moved into the input's
// placeholder: the label sits above EVERY row, so "Label (e.g. 500g, Large)"
// repeated the same parenthetical down the whole form, and on a narrow phone it
// wrapped onto two lines each time (see the seller's screenshot).
function varietyRowLabelText(listingType) {
  if (listingType === 'rental') return 'Duration';
  if (listingType === 'service') return 'Service Name';
  return 'Variety';
}
function varietyRowPlaceholderText(listingType) {
  if (listingType === 'rental') return 'e.g. ½ day, per day, per week';
  if (listingType === 'service') return 'e.g. Car Wash start price';
  return 'e.g. 500g, Large';
}
function varietiesSectionText(listingType) {
  if (listingType === 'rental') return 'Rental Durations & Prices';
  if (listingType === 'service') return 'Services & Prices';
  return 'Varieties & Prices';
}

/**
 * Fills the category picker with the categories that make sense for the chosen
 * listing type, so a seller offering a service is not scrolling past "Building
 * & Hardware".
 *
 * Other is NO LONGER offered. It was the catch-all that meant nothing could be
 * unfileable, and it became the place things went instead of being filed;
 * there are seventeen categories now and every listing type has several. It
 * stays on the browse rail, so anything already sitting in it is still
 * reachable by a shopper.
 *
 * The one exception is a product that is ALREADY in Other. Dropping the option
 * out from under it would leave the picker empty on open and the save blocked
 * by the "choose a category" guard - so someone editing that listing's price
 * would be forced to re-file it first. It is offered back to them, marked, and
 * disappears the moment they pick anything else.
 *
 * Keeps the current selection if it survives the narrowing - changing type
 * should not silently clear a category the seller already picked.
 */
function onListingTypeChange() {
  const type = document.getElementById('product-listing-type').value;
  fillCategoryOptions(type, document.getElementById('product-category').value);
  updateVarietyLabels();
  ProductOptionsEditor.setListingType(type);
}

function fillCategoryOptions(listingType, keepId) {
  const select = document.getElementById('product-category');
  const previous = select.value;
  const list = activeCategories().filter((c) => {
    if (c.id === 'other') return keepId === 'other';
    // Switched off in the category register (admin) - kept only for a listing already in it.
    if (!ListingCheck.isActive(c.id) && c.id !== keepId) return false;
    return !listingType || c.types.indexOf(listingType) !== -1;
  });
  select.innerHTML = '<option value="" disabled' + (previous ? '' : ' selected') + '>Choose a category…</option>' +
    list.map((c) => {
      const label = c.id === 'other' ? c.label + ' (please re-file)' : c.label;
      return `<option value="${escapeHtml(c.id)}">${escapeHtml(label)}</option>`;
    }).join('');
  if (previous && list.some((c) => c.id === previous)) select.value = previous;
}

const PRODUCTS_PAGE_SIZE = 20;
let ownerProducts = [];
let productsHasMore = false;
let productsTotal = 0;
let variantRowSeq = 0;

async function init() {
  const owner = await Auth.guardOwnerAuth();
  if (!owner) return;
  document.getElementById('store-name-label').textContent = shortStoreName(owner.storeName);

  document.getElementById('add-product-btn').addEventListener('click', () => openForm(null));
  document.getElementById('cancel-product-btn').addEventListener('click', onBackToProducts);
  document.getElementById('add-variant-btn').addEventListener('click', () => { clearFieldErrors(); addVariantRow(); });
  document.getElementById('product-listing-type').addEventListener('change', onListingTypeChange);
  document.getElementById('product-form').addEventListener('submit', onSaveProduct);
  document.getElementById('product-form').addEventListener('input', onFieldEdited);
  document.getElementById('product-description').addEventListener('input', updateDescriptionCount);
  document.getElementById('product-form').addEventListener('change', onFieldEdited);
  document.getElementById('owner-product-list').addEventListener('click', onListClick);
  document.getElementById('products-load-more').addEventListener('click', onLoadMore);
  wireListingCheck();
  CategoryAuto.init(() => ownerProducts);
  ProductOptionsEditor.init();
  ProductPhotos.init();
  ProductSteps.init();
  document.getElementById('pf-save-hidden').addEventListener('click', () => onSaveProduct(null, { saveHidden: true }));
  document.getElementById('card-preview').addEventListener('toggle', renderCardPreview);

  await loadProducts();
}

/* ---------- Listing checks (owner-listing-check.js) ---------- */

// One id per Save attempt. Re-sent unchanged when a request got no answer
// (a dropped connection), so the backend can tell a retry from a new save and
// never creates the product twice. Replaced once an answer arrives.
let saveRequestId = '';
function newSaveRequestId() {
  return (window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9_-]/g, '');
}

function listingInputFromForm() {
  return {
    name: document.getElementById('product-name').value,
    description: document.getElementById('product-description').value,
    categoryId: document.getElementById('product-category').value,
    subcategoryId: document.getElementById('product-subcategory').value,
    listingType: document.getElementById('product-listing-type').value || 'product',
    optionLabels: Array.from(document.querySelectorAll('#variant-rows .variant-label')).map((i) => i.value).concat(ProductOptionsEditor.labels()),
    allowInactive: listingAllowInactive,
    saving: true
  };
}
// The category the product already had, so an edit isn't flagged for a
// category that was switched off after it was filed.
let listingAllowInactive = [];

function wireListingCheck() {
  const recheck = () => ListingCheck.schedule(listingInputFromForm);
  ['product-name', 'product-description'].forEach((id) => document.getElementById(id).addEventListener('input', recheck));
  document.getElementById('variant-rows').addEventListener('input', recheck);
  document.getElementById('product-category').addEventListener('change', () => {
    ListingCheck.fillSubcategories(document.getElementById('product-category').value, '');
    recheck();
  });
  document.getElementById('product-subcategory').addEventListener('change', recheck);
  document.getElementById('product-listing-type').addEventListener('change', recheck);
  document.getElementById('listing-check').addEventListener('click', onListingCheckClick);
  document.getElementById('cr-send').addEventListener('click', onRequestCategory);

  // The live register replaces the built-in starter list when it arrives.
  ListingCheck.load().then(() => {
    document.getElementById('cr-parent').innerHTML = ListingCheck.parentOptionsHtml();
    if (document.getElementById('product-form-section').classList.contains('hidden')) return;
    const cat = document.getElementById('product-category').value;
    fillCategoryOptions(document.getElementById('product-listing-type').value, cat);
    ListingCheck.fillSubcategories(cat, document.getElementById('product-subcategory').value);
  });
  document.getElementById('cr-parent').innerHTML = ListingCheck.parentOptionsHtml();
}

function onListingCheckClick(e) {
  const apply = e.target.closest('[data-apply-category]');
  if (apply) {
    const cat = apply.dataset.applyCategory;
    const sub = apply.dataset.applySub;
    const select = document.getElementById('product-category');
    fillCategoryOptions(document.getElementById('product-listing-type').value, cat);
    if (!Array.from(select.options).some((o) => o.value === cat)) {
      ListingCheck.render({ issues: [{ severity: 'medium', message: 'That category does not take this kind of listing - change "What are you offering?" first.' }], suggestions: [] });
      return;
    }
    select.value = cat;
    ListingCheck.fillSubcategories(cat, sub);
    ListingCheck.render(ListingCheck.check(listingInputFromForm()));
    return;
  }
  if (e.target.closest('#listing-submit-review')) {
    const note = document.getElementById('listing-review-note');
    onSaveProduct(null, { submitForReview: true, sellerNote: note ? note.value.trim() : '' });
  } else if (e.target.closest('#listing-save-anyway')) {
    onSaveProduct(null, { acknowledgeWarnings: true });
  }
}

async function onRequestCategory() {
  const status = document.getElementById('cr-status');
  const btn = document.getElementById('cr-send');
  const payload = {
    token: Auth.getToken(),
    proposedName: document.getElementById('cr-name').value.trim(),
    parentId: document.getElementById('cr-parent').value,
    explanation: document.getElementById('cr-explanation').value.trim(),
    examples: document.getElementById('cr-examples').value.trim(),
    productId: document.getElementById('product-id').value || '',
    requestId: btn.dataset.requestId || (btn.dataset.requestId = newSaveRequestId())
  };
  if (!payload.proposedName || !payload.explanation || !payload.examples) {
    status.textContent = 'Please fill in the name, what would go in it, and an example.';
    return;
  }
  btn.disabled = true;
  status.innerHTML = loadingMessageHtml('Sending');
  const res = await Api.post('requestCategory', payload);
  btn.disabled = false;
  if (!res.ok) {
    status.textContent = res.error || 'Could not send the request.';
    if (!/^Network error/.test(res.error || '')) delete btn.dataset.requestId;
    return;
  }
  delete btn.dataset.requestId;
  status.textContent = res.message || 'Sent. An admin will look at it.';
  ['cr-name', 'cr-explanation', 'cr-examples'].forEach((id) => { document.getElementById(id).value = ''; });
}

const REVIEW_OPEN = ['PENDING', 'IN_REVIEW', 'AWAITING_SELLER', 'CORRECTION_REQUIRED'];

/** One line under a product in the list, when a check or an admin has something to say. */
function reviewLineHtml(p) {
  const r = p.review;
  if (p.status === 'review') {
    const why = r && r.status === 'CORRECTION_REQUIRED' && r.adminMessage
      ? 'An admin asks you to correct it: ' + r.adminMessage
      : 'Waiting for an admin to check it. Not visible to shoppers yet.';
    return `<p class="listing-review-line listing-review-line--held">${escapeHtml(why)}</p>`;
  }
  if (r && r.status === 'REJECTED' && r.adminMessage && p.status === 'hidden') {
    return `<p class="listing-review-line listing-review-line--held">${escapeHtml('Not approved: ' + r.adminMessage + ' Edit and save it to try again.')}</p>`;
  }
  if (r && r.status === 'CORRECTION_REQUIRED' && r.adminMessage) {
    return `<p class="listing-review-line">${escapeHtml('Please correct: ' + r.adminMessage)}</p>`;
  }
  return '';
}

/**
 * Re-requests "the top N products" each time, growing N via Load More -
 * same limit-only shape as owner-orders.js/directory.js/owner-messages.js's
 * conversation list, so a save/archive that calls this with no opts (see
 * onArchive/onSaveProduct below) preserves whatever page depth the vendor
 * had already reached instead of resetting to page 1.
 */
async function loadProducts(opts) {
  const limit = (opts && opts.limit) || ownerProducts.length || PRODUCTS_PAGE_SIZE;
  const statusEl = document.getElementById('products-status');
  const stopLoading = startLoadingMessage(statusEl);
  const res = await Api.post('listOwnerProducts', { token: Auth.getToken(), limit });
  stopLoading();
  if (!res.ok) {
    showLoadFailedMessage(statusEl);
    return;
  }
  ownerProducts = res.products;
  // How many photos a product may have (Images.gs productImagesMax).
  if (res.photoMax) ProductPhotos.setMax(res.photoMax);
  // Wholesale prices: only offered when the backend says this store has them.
  ProductOptionsEditor.setWholesale(!!res.bulkPricing);
  productsHasMore = !!res.hasMore;
  productsTotal = res.total;
  statusEl.textContent = ownerProducts.length === 0 ? 'You have no products yet — add your first one above.' : `${ownerProducts.length} of ${countText(res.total, 'product')} shown.`;
  document.getElementById('products-load-more').classList.toggle('hidden', !productsHasMore);
  renderList();
}

async function onLoadMore() {
  // The Load more button shows the colourful dots while the next page loads.
  const busyDone = setButtonBusy(document.getElementById('products-load-more'), 'Loading');
  await loadProducts({ limit: ownerProducts.length + PRODUCTS_PAGE_SIZE });
  busyDone();
}

function renderList() {
  const listEl = document.getElementById('owner-product-list');
  listEl.innerHTML = ownerProducts
    .map((p) => {
      const media = p.imageUrl
        ? `<img src="${escapeHtml(optimizedImageUrl(p.imageUrl, IMG_W.thumb))}" alt="" loading="lazy" decoding="async">`
        : `<div class="placeholder-swatch category-${escapeHtml(categoryIdOf(p.category))}" aria-hidden="true">${escapeHtml(initials(p.name))}</div>`;
      const activeVariants = p.variants.filter((v) => v.status === 'active');
      const priceRange = activeVariants.length
        ? activeVariants.map((v) => formatMoney(v.price)).join(' / ')
        : 'No varieties yet';
      return `
        <div class="owner-product-row" data-product-id="${escapeHtml(p.productId)}">
          ${media}
          <div class="row-info">
            <strong>${escapeHtml(p.name)}</strong>
            <span class="status-badge status-${escapeHtml(p.status)}">${escapeHtml(p.status === 'review' ? 'in review' : p.status)}</span>
            <div class="helper-text">${priceRange}</div>
            ${reviewLineHtml(p)}
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-small" data-action="edit">Edit</button>
            <button type="button" class="btn btn-small" data-action="duplicate">Duplicate</button>
            ${p.status === 'archived'
              ? '<button type="button" class="btn btn-small btn-primary" data-action="unarchive">Unarchive</button>'
              : '<button type="button" class="btn btn-small btn-danger" data-action="archive">Archive</button>'}
          </div>
        </div>
      `;
    })
    .join('');
}

function onListClick(e) {
  const row = e.target.closest('.owner-product-row');
  if (!row) return;
  const productId = row.dataset.productId;
  const product = ownerProducts.find((p) => p.productId === productId);

  if (e.target.closest('[data-action="edit"]')) {
    openForm(product);
  } else if (e.target.closest('[data-action="duplicate"]')) {
    openForm(product, { duplicate: true });
  } else if (e.target.closest('[data-action="archive"]')) {
    onArchive(product, e.target.closest('[data-action="archive"]'));
  } else if (e.target.closest('[data-action="unarchive"]')) {
    onUnarchive(product);
  }
}

async function onArchive(product, btn) {
  if (!confirm(`Archive "${product.name}"? It will no longer be visible to customers.`)) return;
  const busyDone = btn ? setButtonBusy(btn, 'Archiving') : function () {};
  const res = await Api.post('deleteProduct', { token: Auth.getToken(), productId: product.productId });
  busyDone();
  if (!res.ok) {
    alert(res.error || 'Could not archive this product.');
    return;
  }
  await loadProducts();
}

/**
 * Back on sale. Through the form and the normal Save, never a short cut: the listing checks look at it again, and when
 * something is missing or refused, the seller stands in the form with the reason.
 */
async function onUnarchive(product) {
  if (!confirm(`Show "${product.name}" to customers again?`)) return;
  // The save sends the stock back as this page knows it: read it now, or a till's sale since the page opened is undone.
  await loadProducts();
  const fresh = ownerProducts.find((p) => p.productId === product.productId);
  if (!fresh) return;
  openForm(fresh);
  document.getElementById('product-status').value = 'active';
  await onSaveProduct(null);
  const now = ownerProducts.find((p) => p.productId === product.productId);
  const statusEl = document.getElementById('products-status');
  const closed = document.getElementById('product-form-section').classList.contains('hidden');
  if (closed && now && now.status === 'active') statusEl.textContent = `"${product.name}" is visible to customers again.`;
}

/** "Archived" and "In review" are not a seller's choice, but the box must not stand empty when that is what it is. */
function fillStatusOptions(status) {
  const select = document.getElementById('product-status');
  select.querySelectorAll('[data-state]').forEach((o) => o.remove());
  const words = { archived: 'Archived (not visible to customers)', review: 'In review (not visible yet)' }[status];
  if (words) {
    const o = new Option(words, status);
    o.dataset.state = '1';
    select.prepend(o);
  }
  select.value = status;
  if (select.selectedIndex === -1) select.value = 'active';
}

/**
 * opts.duplicate: start a NEW listing pre-filled from `product` - same text,
 * type, category, status and varieties (price and stock included), but no
 * product id and no variant ids, so Save creates rather than edits.
 *
 * Photos are deliberately NOT copied. Replacing or removing a product's photo
 * deletes the old file (Images.gs), so a copy sharing the original's photos
 * would lose them the day the original's are changed.
 */
function openForm(product, opts) {
  const duplicate = !!(product && opts && opts.duplicate);
  const section = document.getElementById('product-form-section');
  const heading = document.getElementById('product-form-heading');
  section.classList.remove('hidden');
  // Its own view: the product list steps aside until "Back to products".
  document.getElementById('products-main').classList.add('is-editing');
  document.getElementById('product-form-error').textContent = '';
  clearFieldErrors();

  document.getElementById('variant-rows').innerHTML = '';

  document.getElementById('duplicate-photo-note').hidden = !duplicate;

  if (product) {
    heading.textContent = duplicate ? `Duplicate: ${product.name}` : `Edit: ${product.name}`;
    document.getElementById('product-id').value = duplicate ? '' : product.productId;
    document.getElementById('product-name').value = duplicate ? `${product.name} (copy)` : product.name;
    document.getElementById('product-description').value = product.description || '';
    // Type first - it decides which categories are offered - then category.
    // listingTypeOf() recovers the type of a listing saved before the field
    // existed, so an old rental opens as a rental rather than as a product.
    const type = listingTypeOf(product);
    const existing = categoryIdOf(product.category);
    document.getElementById('product-listing-type').value = type;
    // A duplicate is a new listing, and new listings never get "Other" - an
    // old product still filed there makes the seller choose a real one.
    listingAllowInactive = duplicate ? [] : [existing, product.subcategoryId || ''];
    fillCategoryOptions(type, duplicate ? '' : existing);
    document.getElementById('product-category').value = existing;
    ListingCheck.fillSubcategories(existing, product.subcategoryId || '');
    // A copy of an archived listing is a new one: shown, unless the seller says otherwise.
    fillStatusOptions(duplicate && !['active', 'hidden'].includes(product.status) ? 'active' : product.status || 'active');
    // The gallery; an older list response without images[] still shows the two photos.
    ProductPhotos.load(product.images || [product.imageUrl && { id: 'main', url: product.imageUrl }, product.imageUrl2 && { id: 'second', url: product.imageUrl2 }].filter(Boolean),
      { duplicate });
    const activeVariants = product.variants.filter((v) => v.status === 'active');
    if (activeVariants.length === 0 || product.productType) addVariantRow();
    else activeVariants.forEach((v) => addVariantRow(duplicate ? Object.assign({}, v, { variantId: '' }) : v));
    ProductOptionsEditor.load(product, { duplicate });
  } else {
    heading.textContent = 'Add Product';
    document.getElementById('product-id').value = '';
    document.getElementById('product-name').value = '';
    document.getElementById('product-description').value = '';
    document.getElementById('product-listing-type').value = '';
    listingAllowInactive = [];
    fillCategoryOptions('', '');   // a new listing never gets Other
    document.getElementById('product-category').value = '';
    ListingCheck.fillSubcategories('', '');
    fillStatusOptions('active');
    ProductPhotos.load([]);
    addVariantRow();
    ProductOptionsEditor.load(null);
  }

  updateVarietyLabels();
  updateDescriptionCount();
  saveRequestId = newSaveRequestId();
  // A new listing gets its category from the name; one that has a category keeps it.
  CategoryAuto.open(!document.getElementById('product-category').value);
  // An existing listing is checked straight away, so a seller opening one an
  // admin flagged sees why without having to type first.
  ListingCheck.forget();
  ListingCheck.render({ issues: [], suggestions: [] });
  if (product) ListingCheck.schedule(listingInputFromForm);
  UnsavedGuard.watch(document.getElementById('product-form'), { skipWhenHidden: true });
  // Sections, details, draft offer (owner-product-steps.js).
  ProductSteps.open(product, { duplicate });
  section.scrollIntoView({ behavior: 'smooth' });
}

/** The loaded product that has this barcode, other than the one in the form. */
function productWithCode(code, exceptId) {
  const k = ProductCodes.key(code);
  if (!k) return null;
  return ownerProducts.find((p) => p.productId !== exceptId && (p.variants || []).some((v) => v.status !== 'deleted' && ProductCodes.key(v.sku) === k)) || null;
}
function openOtherButton(other) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-small';
  b.textContent = 'Open ' + (other.name || 'it');
  b.addEventListener('click', () => openProductById(other.productId));
  return b;
}

/** "Open it" from the likely-duplicate note: edit that listing instead. */
function openProductById(productId) {
  const p = ownerProducts.find((x) => x.productId === productId);
  if (!p) {
    document.getElementById('pf-similar').insertAdjacentHTML('beforeend', '<span class="helper-text"> It is further down your product list - use Load More to find it.</span>');
    return;
  }
  if (UnsavedGuard.isDirty() && !confirm('Open the other listing? What you typed here is kept on this device and offered again next time.')) return;
  ProductSteps.saveDraftNow();
  UnsavedGuard.release(document.getElementById('product-form'));
  openForm(p);
}

/** Variety rows back from the copy kept on this device (owner-product-steps.js). */
function restoreVarietyRows(rows) {
  document.getElementById('variant-rows').innerHTML = '';
  rows.forEach((r) => addVariantRow({ variantId: r.variantId || '', label: r.label || '', price: r.price, stockQty: r.stockQty, stockWas: r.stockWas }));
  updateVarietyLabels();
}

/** "Back to products" with something typed asks first, as the menu does. */
function onBackToProducts() {
  if (UnsavedGuard.isDirty()) {
    if (!confirm('Go back without saving? What you typed here is kept on this device and offered again next time.')) return;
    ProductSteps.saveDraftNow();
  }
  closeForm();
}

function closeForm() {
  // Closing the panel is a decision, so stop watching rather than warn about
  // a form the vendor has deliberately put away. (A copy of unsaved work stays
  // on this device and is offered again - owner-product-steps.js.)
  ProductSteps.close();
  UnsavedGuard.release(document.getElementById('product-form'));
  document.getElementById('product-form-section').classList.add('hidden');
  document.getElementById('products-main').classList.remove('is-editing');
  window.scrollTo(0, 0);
}

function addVariantRow(variant) {
  variantRowSeq++;
  const rowId = `variant-row-${variantRowSeq}`;
  const wrapper = document.createElement('div');
  wrapper.className = 'variant-row';
  wrapper.dataset.variantId = variant ? variant.variantId : '';
  // The stock this form was opened with: a sale made meanwhile is kept (Inventory.gs rebaseFormStock).
  if (variant && variant.variantId) wrapper.dataset.stockWas = variant.stockWas !== undefined ? variant.stockWas : variant.stockQty == null ? '' : variant.stockQty;
  // Not shown in this older form, but it must go back with a save, or the server clears it: tills match products by it.
  // A copy gets none: two products with one code would be taken for the same.
  wrapper.dataset.sku = variant && variant.variantId ? variant.sku || '' : '';
  const listingType = document.getElementById('product-listing-type').value;
  const rowLabel = varietyRowLabelText(listingType);
  const rowPlaceholder = varietyRowPlaceholderText(listingType);
  wrapper.innerHTML = `
    <div class="field">
      <label for="${rowId}-label" class="is-required">${escapeHtml(rowLabel)}</label>
      <input id="${rowId}-label" class="variant-label" placeholder="${escapeAttr(rowPlaceholder)}" value="${escapeAttr(variant ? variant.label : '')}" required>
    </div>
    <div class="field">
      <label for="${rowId}-price" class="is-required">Price</label>
      <input id="${rowId}-price" class="variant-price" type="number" min="0.01" step="0.01" value="${variant ? variant.price : ''}" required>
    </div>
    <div class="field">
      <label for="${rowId}-stock">Stock (blank = unlimited)</label>
      <input id="${rowId}-stock" class="variant-stock" type="number" min="0" step="1" placeholder="Unlimited" value="${variant && variant.stockQty !== '' && variant.stockQty != null ? variant.stockQty : ''}">
    </div>
    <button type="button" class="btn btn-small btn-danger remove-variant-btn">Remove</button>
  `;
  wrapper.querySelector('.remove-variant-btn').addEventListener('click', () => wrapper.remove());
  document.getElementById('variant-rows').appendChild(wrapper);
}

// Retitle the section and each already-added variety row for the currently
// selected listing type. Called on type change and after openForm builds the
// rows, so switching to Rental/Service after adding rows keeps every row in
// sync.
//
// The section heading is still written even though it is now visually hidden -
// it is what names this group of fields to a screen reader, and the visible
// "Variety"/"Price" column labels only describe one row each.
function updateVarietyLabels() {
  const listingType = document.getElementById('product-listing-type').value;
  document.getElementById('varieties-label').textContent = varietiesSectionText(listingType);
  const rowLabel = varietyRowLabelText(listingType);
  const rowPlaceholder = varietyRowPlaceholderText(listingType);
  document.querySelectorAll('#variant-rows .variant-row .variant-label').forEach((input) => {
    const label = input.closest('.field').querySelector('label');
    if (label) label.textContent = rowLabel;
    input.placeholder = rowPlaceholder;
  });
}

function setSaveProductBusy(saveBtn, label) {
  saveBtn.disabled = true;
  saveBtn.innerHTML = `${label}<span class="btn-saving-dots"><span></span><span></span><span></span></span>`;
}

function setSaveProductIdle(saveBtn) {
  saveBtn.disabled = false;
  saveBtn.textContent = 'Save Product';
}

// Must match capLength(..., 2000/150) in Products.gs, which counts the same
// trimmed .length this form sends.
const DESCRIPTION_MAX = 2000;
const DESCRIPTION_WARN_AT = 1800;
const NAME_MAX = 150;

function updateDescriptionCount() {
  const n = document.getElementById('product-description').value.trim().length;
  const out = document.getElementById('description-count');
  out.hidden = n < DESCRIPTION_WARN_AT;
  out.classList.toggle('is-over', n > DESCRIPTION_MAX);
  out.textContent = n > DESCRIPTION_MAX
    ? `${(n - DESCRIPTION_MAX).toLocaleString()} characters over the ${DESCRIPTION_MAX.toLocaleString()} limit - shorten it to save.`
    : `${(DESCRIPTION_MAX - n).toLocaleString()} characters left`;
}

let fieldErrorSeq = 0;

function clearFieldErrors() {
  const form = document.getElementById('product-form');
  form.querySelectorAll('.field-error').forEach((el) => el.remove());
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => {
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
  });
}

/**
 * The message goes directly under the field it is about, and focus moves there,
 * instead of into the one alert at the bottom of a long form - on a phone that
 * alert was a screen away from whatever needed fixing. Only one at a time, the
 * topmost problem, so fixing them goes in reading order.
 */
function showFieldError(control, message, existingMsg) {
  clearFieldErrors();
  // Step by step: open the section the field is in first.
  ProductSteps.reveal(control);
  // existingMsg: a message already on screen that says it (the description
  // counter), so the error points at that rather than repeating it in red.
  let msg = existingMsg;
  if (!msg) {
    msg = document.createElement('p');
    msg.className = 'field-error';
    msg.id = `field-error-${++fieldErrorSeq}`;
    msg.textContent = message;
    // In a variety row each field is a narrow flex column; across the whole row
    // the message reads as one line, and the outline still marks which input.
    const row = control.closest('.variant-row');
    if (row) row.appendChild(msg);
    else control.insertAdjacentElement('afterend', msg);
  }
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(control.tagName)) {
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', msg.id);
  }
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function onFieldEdited(e) {
  if (e.target.getAttribute && e.target.getAttribute('aria-invalid') === 'true') clearFieldErrors();
}

/**
 * Top to bottom, so the first error is also the first thing on the page. The
 * form is novalidate: native bubbles looked different on every phone and
 * vanished on scroll, and could only ever cover "empty", not "price of 0".
 * Returns false (with the error shown) or the variants to send.
 */
function validateProductForm() {
  return validateBasics() && validatePricing();
}

/** Step 1 (and the first half of Save): name, description, type, category. */
function validateBasics() {
  const name = document.getElementById('product-name');
  if (!name.value.trim()) {
    showFieldError(name, 'Please enter a name for this listing.');
    return false;
  }
  if (name.value.trim().length > NAME_MAX) {
    showFieldError(name, `Keep the name to ${NAME_MAX} characters or fewer.`);
    return false;
  }
  const description = document.getElementById('product-description');
  if (description.value.trim().length > DESCRIPTION_MAX) {
    showFieldError(description, null, document.getElementById('description-count'));
    return false;
  }
  const type = document.getElementById('product-listing-type');
  if (!type.value) {
    showFieldError(type, 'Please choose what you are offering.');
    return false;
  }
  // A legacy product with no stored category opens on the empty placeholder,
  // so an edit can reach this with a blank value too.
  const category = document.getElementById('product-category');
  if (!category.value) {
    showFieldError(category, 'Please choose a category.');
    return false;
  }
  return true;
}

/** Step 3 (and the second half of Save): prices and stock. Returns false or what to send. */
function validatePricing() {
  const type = document.getElementById('product-listing-type');
  // Single products and products with options are checked by their editor.
  if (ProductOptionsEditor.mode !== 'list') {
    const p = ProductOptionsEditor.payload();
    if (p.error) {
      const control = p.focus ? document.getElementById(p.focus) : null;
      if (control) showFieldError(control, p.error);
      else document.getElementById('product-form-error').textContent = p.error;
      return false;
    }
    return { editor: p };
  }

  const rows = Array.from(document.querySelectorAll('#variant-rows .variant-row'));
  if (rows.length === 0) {
    showFieldError(document.getElementById('add-variant-btn'), 'Add at least one variety (e.g. a size or pack) with a price.');
    return false;
  }
  // Name the field the way the form now names it - "fill in a label" points
  // at a word that is no longer on screen.
  const noun = varietyRowLabelText(type.value).toLowerCase();
  const variants = [];
  for (const row of rows) {
    const labelInput = row.querySelector('.variant-label');
    const priceInput = row.querySelector('.variant-price');
    const stockInput = row.querySelector('.variant-stock');
    const label = labelInput.value.trim();
    const price = parseFloat(priceInput.value);
    const stockRaw = stockInput.value.trim();
    if (!label) {
      showFieldError(labelInput, `Please fill in a ${noun}.`);
      return false;
    }
    if (isNaN(price) || price <= 0) {
      showFieldError(priceInput, 'Enter a price greater than zero.');
      return false;
    }
    if (stockRaw !== '' && !/^\d+$/.test(stockRaw)) {
      showFieldError(stockInput, 'Leave blank for unlimited, or enter a whole number (0 or more).');
      return false;
    }
    variants.push({
      variantId: row.dataset.variantId || undefined,
      label,
      price,
      stockQty: stockRaw === '' ? '' : parseInt(stockRaw, 10),
      stockWas: row.dataset.stockWas,
      sku: row.dataset.sku || undefined
    });
  }
  return variants;
}

/** For the listing-quality meter: is there a price yet (no error shown)? */
function pricingLooksSet() {
  if (ProductOptionsEditor.mode === 'single') return Number(document.getElementById('single-price').value) > 0;
  if (ProductOptionsEditor.mode === 'options') return !ProductOptionsEditor.payload().error;
  return Array.from(document.querySelectorAll('#variant-rows .variant-price')).some((i) => Number(i.value) > 0);
}

/** For the review: the price, or the range of prices, as shoppers will read it. */
function pricingSummary() {
  let prices = [];
  if (ProductOptionsEditor.mode === 'single') prices = [Number(document.getElementById('single-price').value)];
  else if (ProductOptionsEditor.mode === 'options') {
    const p = ProductOptionsEditor.payload();
    prices = p.error ? [] : p.variants.filter((v) => v.active).map((v) => Number(v.price));
  } else prices = Array.from(document.querySelectorAll('#variant-rows .variant-price')).map((i) => Number(i.value));
  prices = prices.filter((x) => x > 0);
  if (!prices.length) return 'Not set yet';
  const lo = Math.min.apply(null, prices), hi = Math.max.apply(null, prices);
  return lo === hi ? formatMoney(lo) : formatMoney(lo) + ' - ' + formatMoney(hi);
}

// flags (from the listing-check panel): submitForReview + sellerNote, or
// acknowledgeWarnings - only ever sent after the backend refused a plain Save.
// saveHidden: the "Save hidden (draft)" button - saved, not shown to shoppers.
async function onSaveProduct(e, flags) {
  if (e) e.preventDefault();

  flags = flags || {};
  const errorEl = document.getElementById('product-form-error');
  errorEl.textContent = '';

  const checked = validateProductForm();
  if (!checked) return;
  const editor = Array.isArray(checked) ? null : checked.editor;
  const variants = editor ? editor.variants : checked;

  const productId = document.getElementById('product-id').value || undefined;
  const payload = {
    token: Auth.getToken(),
    productId,
    name: document.getElementById('product-name').value.trim(),
    description: document.getElementById('product-description').value.trim(),
    category: document.getElementById('product-category').value,
    subcategoryId: document.getElementById('product-subcategory').value,
    listingType: document.getElementById('product-listing-type').value,
    status: flags.saveHidden ? 'hidden' : document.getElementById('product-status').value,
    variants,
    // Category details (owner-product-steps.js / ProductDetails.gs).
    details: ProductSteps.details(),
    checkCodes: true, // a barcode that another product has is refused (Inventory.gs prepareCodes)
    requestId: saveRequestId
  };
  if (flags.saveHidden) document.getElementById('product-status').value = 'hidden';
  if (flags.submitForReview) {
    payload.submitForReview = true;
    payload.sellerNote = flags.sellerNote || '';
  }
  if (flags.acknowledgeWarnings) payload.acknowledgeWarnings = true;
  if (editor) {
    payload.productType = editor.productType;
    if (editor.options) payload.options = editor.options;
  } else if (payload.listingType === 'product' && document.querySelector('input[name="productType"][value="list"]:checked')) {
    payload.productType = 'list';
  }
  // Creating or switching off combinations of an existing product is said
  // out loud first - nothing is deleted, but the seller should know.
  if (editor && productId && !flags.confirmedPlan) {
    const summary = ProductOptionsEditor.changeSummary(payload);
    if (summary && !confirm('Saving will change the combinations:\n\n' + summary + '\n\nContinue?')) return;
  }

  // No photo fields: photos go up after the product is saved (below), and
  // the server ignores any it is sent here.

  const saveBtn = document.getElementById('save-product-btn');
  setSaveProductBusy(saveBtn, productId ? 'Saving' : 'Adding');

  const action = productId ? 'updateProduct' : 'createProduct';
  const res = await Api.post(action, payload);
  // An answer came back: the next Save is a new request. Only a request that
  // never got one (no connection) is retried under the same id.
  if (res.ok || !/^Network error/.test(res.error || '')) saveRequestId = newSaveRequestId();

  if (!res.ok) {
    if (res.validation) {
      // The listing checks said no (or warned). Explain, suggest, and offer
      // the next step; nothing was saved.
      errorEl.textContent = res.needsCorrection ? res.error : 'Not saved yet - see the note above the Save button.';
      ListingCheck.remember(listingInputFromForm());
      ListingCheck.render(res.validation, { canSubmitForReview: !!res.canSubmitForReview, canSaveAnyway: !!res.canSaveAnyway });
      ProductSteps.reveal(document.getElementById('listing-check'));
      document.getElementById('listing-check').scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else {
      errorEl.textContent = res.error || 'Could not save this product.';
      if (res.codeTaken) errorEl.append(' ', openOtherButton(res.codeTaken));
    }
    setSaveProductIdle(saveBtn);
    return;
  }
  ListingCheck.forget();
  ListingCheck.render({ issues: [], suggestions: [] });

  // Set as soon as the product itself exists, win or lose on the photo below -
  // a retry (clicking Save Product again without reopening the form) must go
  // through updateProduct against this id, never createProduct a second time.
  document.getElementById('product-id').value = res.productId;
  ProductOptionsEditor.stockSaved();
  document.querySelectorAll('#variant-rows .variant-row').forEach((r) => { if (r.dataset.stockWas !== undefined) r.dataset.stockWas = r.querySelector('.variant-stock').value; });

  // Photos chosen for combinations that didn't exist yet go up now.
  if (editor) {
    setSaveProductBusy(saveBtn, 'Uploading photos');
    const failed = await ProductOptionsEditor.uploadPending(res);
    if (failed.length) {
      errorEl.textContent = 'Product saved, but some photos did not upload: ' + failed.join('; ') + '. Open the photos again to retry.';
      setSaveProductIdle(saveBtn);
      return;
    }
  }

  // A brand-new product lands past the END of append order (a new Sheet row
  // is always appended, never inserted at the front), at position
  // productsTotal (0-indexed) - the total BEFORE this save. Growing the
  // limit by just ownerProducts.length+1 (how much is currently ON SCREEN)
  // would only work if the vendor had already loaded everything; if they're
  // still on page 1, that undercounts and would silently show a different
  // *existing* product instead of the new one. productsTotal+1 is always
  // enough regardless of how much was loaded. An edit doesn't change the
  // total, so it reuses the plain "reload what's currently visible" path
  // (loadProducts() with no opts).
  const reloadOpts = productId ? undefined : { limit: productsTotal + 1 };

  // The photo gallery: replacements, removals, order, new photos.
  if (ProductPhotos.hasPending()) {
    setSaveProductBusy(saveBtn, 'Uploading photos');
    const problems = await ProductPhotos.apply(res.productId, (text) => setSaveProductBusy(saveBtn, text));
    if (problems.length) {
      // Left open on purpose: the product is saved, the photos marked
      // "didn't upload" are still on screen, and Save Product tries them again.
      errorEl.textContent = `Product saved, but ${problems.length === 1 ? 'a photo' : problems.length + ' photos'} did not upload: ${problems.join('; ')}. Click Save Product to try again.`;
      setSaveProductIdle(saveBtn);
      await loadProducts(reloadOpts);
      return;
    }
  }

  setSaveProductIdle(saveBtn);
  UnsavedGuard.markSaved(document.getElementById('product-form'));
  ProductSteps.saved(res.productId, !productId);
  closeForm();
  await loadProducts(reloadOpts);
  // Said after the list reload, which rewrites this same line.
  const statusEl = document.getElementById('products-status');
  if (res.held) {
    statusEl.textContent = 'Saved and sent for review. It stays hidden from shoppers until an admin checks it.';
  } else if (res.stockNotes || (res.notes && res.notes.length)) {
    statusEl.textContent = 'Saved. ' + (res.stockNotes || []).concat((res.notes || []).map((n) => n.message)).join(' ');
  }
}

/** The shopper's card for what is in the form now (nothing is saved). */
function renderCardPreview() {
  const details = document.getElementById('card-preview');
  if (!details.open) return;
  const slot = document.getElementById('card-preview-slot');
  const photos = ProductPhotos.previewUrls();
  const base = {
    productId: 'preview', storeSlug: 'preview', storeName: document.getElementById('store-name-label').textContent,
    name: document.getElementById('product-name').value.trim() || 'Product name',
    category: document.getElementById('product-category').value || 'other', listingType: document.getElementById('product-listing-type').value || 'product',
    imageUrl: photos[0] || '', imageUrl2: photos[1] || '', images: photos,
    variants: Array.from(document.querySelectorAll('#variant-rows .variant-row')).map((row, i) => ({ variantId: 'p' + i,
      label: row.querySelector('.variant-label').value, price: Number(row.querySelector('.variant-price').value) || 0, stockQty: null }))
  };
  slot.innerHTML = '<div class="card-preview-grid">' + renderBrowseProductCard(ProductOptionsEditor.previewProduct(base), { compact: false }) + '</div>' +
    '<p class="helper-text">Preview only - the link and cart button don\u2019t work here.</p>';
}
