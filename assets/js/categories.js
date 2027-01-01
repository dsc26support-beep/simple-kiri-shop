// Browse AND search: a rail of categories on the left, products on the right,
// swapped in place rather than by navigating.
//
// This page absorbed search.html, which is gone. It has two modes:
//
//   browse  (no ?q=)  a category is selected on the rail; the header box
//                     live-filters what has already been fetched, which is
//                     instant and works on a dead connection.
//   search  (?q=x)    one site-wide query across every category. The rail has
//                     no selection, because the answer is not confined to one.
//
// Submitting the header box enters search mode; tapping a category leaves it.
//
// There is no second level to show. CATEGORIES (helpers.js) is six flat
// entries and products carry a single Category, so the right-hand pane holds
// products rather than subcategories.
//
// No backend work was needed: actionSearchProducts already answers a
// category-only query (an empty q skips its text filter), and it returns the
// whole match set, so paging is client-side - the same PAGE_SIZE/shownCount
// shape search.js uses, rather than a second idiom for the same job.
document.addEventListener('DOMContentLoaded', init);

const CATEGORY_PAGE_SIZE = 12;

let currentCategory = '';
let categoryProducts = [];
let shownCount = CATEGORY_PAGE_SIZE;
// What the shopper typed in the header box. Filters the category already
// fetched rather than asking the backend again - the whole match set is
// already here, so this is instant and works with a dead connection.
let searchTerm = '';
// The site-wide query from ?q=. Distinct from searchTerm, which only filters
// what is already on screen: siteQuery is what the backend was asked.
let siteQuery = '';
// ?type= - product | rental | service. There is no visible control for it: the
// [All|Products|Rentals|Services] chips were removed, and search.html, which
// used to be the only thing reading this, is gone. It still has to work,
// because SMART SEARCH BUILDS THESE LINKS ITSELF - discoveryHref below sends
// "somewhere to stay" to category=property&type=rental so a shopper after a
// room is not shown land for sale. Dropping it would quietly undo that.
let currentType = '';
// Admin-curated featured items, fetched once. Never re-fetched on a rail tap.
let featuredProducts = null;
// The in-flight fetch for the above, so the Featured view can await the same
// request rather than starting a second one.
let featuredRequest = null;
// Results are cached per category for the life of the page, so flicking back
// and forth along the rail doesn't re-hit a backend that takes a second to
// answer on a mobile connection.
const categoryCache = {};

async function init() {
  renderRail();
  document.getElementById('category-more').addEventListener('click', onShowMore);
  homeMoreButton();
  wireBrowseSearch();
  // Deliberately not awaited: the featured strip is editorial garnish and must
  // never hold up the products the shopper came for. The promise is kept so
  // the Featured VIEW - where those items are the whole page, not garnish -
  // can wait for the one request already in flight instead of making a second.
  featuredRequest = loadFeatured();

  currentType = getQueryParam('type') || '';
  const q = (getQueryParam('q') || '').trim();
  if (q) {
    document.getElementById('browse-search-input').value = q;
    await runSiteSearch(q, { replaceUrl: false });
    return;
  }

  const requested = getQueryParam('category');
  // An unknown slug (a stale link, a renamed category) falls back to the first
  // rather than rendering an empty page with nothing selected.
  const known = requested === FEATURED_VIEW.id ||
    activeCategories().some((c) => c.id === requested);
  if (known) {
    await selectCategory(requested, { replaceUrl: false });
    return;
  }

  // Featured is the default landing, with a floor under it.
  //
  // It holds only what an admin has hand-picked, so on a day nobody has
  // curated anything it is empty - and a browse page that opens blank is a
  // browse page a shopper backs out of. So: open on Featured, and if the
  // curated list comes back with nothing, move to the first real category,
  // which always has something in it.
  //
  // The switch happens only in the empty case, and only when the shopper has
  // not already tapped elsewhere while the request was in flight. Featured
  // becomes the real default the moment the sheet has rows, with nothing to
  // change here.
  await selectCategory(FEATURED_VIEW.id, { replaceUrl: false });
  await fallBackIfFeaturedEmpty();
}

/**
 * The floor under the Featured default. Nothing curated yet -> open the first
 * real category instead of a blank pane.
 *
 * Deliberately after selectCategory rather than before it: waiting for the
 * curated list BEFORE painting anything would hold the whole page on a request
 * that is usually answered with an empty array.
 */
async function fallBackIfFeaturedEmpty() {
  if (featuredProducts === null) await featuredRequest;
  // They tapped a category while we were waiting - their choice wins.
  if (currentCategory !== FEATURED_VIEW.id) return;
  if (featuredProducts && featuredProducts.length) return;
  const id = await fullestCategory();
  if (currentCategory !== FEATURED_VIEW.id) return;
  await selectCategory(id, { replaceUrl: false });
}

/**
 * The category most of the popular products are in (a list the backend keeps
 * ready for the home page). The first one on the rail may well be empty: retailers on
 * South Tarawa cannot list food. Without an answer, the first one it is.
 */
async function fullestCategory() {
  const ids = activeCategories().map((c) => c.id);
  const home = Api.recall('home');
  let products = (home && home.products) || [];
  if (!products.length) {
    const res = await Api.get('listTopProducts', {});
    products = (res && res.ok && res.products) || [];
  }
  const counts = {};
  products.forEach((p) => { if (ids.indexOf(p.category) !== -1) counts[p.category] = (counts[p.category] || 0) + 1; });
  return ids.slice().sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || ids.indexOf(a) - ids.indexOf(b))[0];
}

/**
 * One query across every category - what search.html used to do.
 *
 * Deliberately NOT cached in categoryCache: that map is keyed by category and
 * a query is not a category. A repeated search re-asks the backend, which is
 * right - actionSearchProducts caches for 60s server-side anyway.
 */
async function runSiteSearch(q, opts) {
  siteQuery = q;
  // A query is not confined to one category, so nothing on the rail is the
  // answer. currentCategory is cleared so a later tap on ANY category counts
  // as a change and re-enters browse mode.
  currentCategory = '';
  searchTerm = '';
  shownCount = CATEGORY_PAGE_SIZE;
  markSelected('');

  const pane = document.querySelector('.category-pane');
  if (pane) pane.scrollTop = 0;

  document.getElementById('category-pane-heading').textContent = `Results for "${q}"`;
  document.title = `${q} — Mwakete`;

  if (!opts || opts.replaceUrl !== false) {
    history.replaceState(null, '', `${location.pathname}?q=${encodeURIComponent(q)}`);
  }

  const statusEl = document.getElementById('category-status');
  const listEl = document.getElementById('category-list');
  listEl.innerHTML = '';
  document.getElementById('category-more').hidden = true;
  hideDiscovery();
  const stopLoading = startLoadingMessage(statusEl);

  const res = await Api.get('searchProducts', { q: q, type: currentType });
  stopLoading();

  if (!res || !res.ok) {
    showLoadFailedMessage(statusEl);
    return;
  }
  categoryProducts = res.products || [];
  render();
}

/**
 * Text only, no colour chip.
 *
 * The chip reused .placeholder-swatch for its colour, and that class - defined
 * later in the stylesheet at equal specificity - sets width:100%, so every chip
 * inflated to fill the rail and pushed the labels out across the product grid.
 * Text alone matches the reference, gives the labels the full rail width, and
 * removes the collision rather than working around it.
 */
function renderRail() {
  // activeCategories(), not CATEGORIES: ordered by display_order and excluding
  // anything switched off, so retiring a category is a data change rather than
  // an edit here. This page is "view all", so unlike the homepage strip it
  // deliberately shows every one, Other included.
  // Featured is prepended rather than being a member of CATEGORIES, because
  // that list is the set of ids a row may be FILED under and this one is a view
  // over the curated sheet. See FEATURED_VIEW in helpers.js for why that
  // separation is the whole safety argument.
  const entries = [FEATURED_VIEW].concat(activeCategories());
  document.getElementById('category-rail').innerHTML = entries.map((c) => `
    <button type="button" class="category-rail-item${c.id === FEATURED_VIEW.id ? ' category-rail-item--featured' : ''}" data-category="${escapeHtml(c.id)}" aria-pressed="false">
      <span class="category-rail-label">${escapeHtml(c.label)}</span>
    </button>
  `).join('');

  document.getElementById('category-rail').addEventListener('click', (e) => {
    const btn = e.target.closest('.category-rail-item');
    if (!btn) return;
    selectCategory(btn.dataset.category);
    setRailOpen(false);
  });
  initRailToggle();
}

/* Phones and tablets (owner request, Oct 2026): the category column is hidden
   until the ☰ button at the top left is tapped, then slides in over the
   products. Picking a category, tapping outside, Escape or ☰ again closes
   it. On a computer (1024px and up) CSS keeps the column showing and hides
   the button, so none of this has any effect there. */
const RAIL_DRAWER_QUERY = '(max-width: 1023px)';

function setRailOpen(open) {
  const btn = document.getElementById('browse-menu-btn');
  const scrim = document.getElementById('browse-scrim');
  if (!btn || !window.matchMedia(RAIL_DRAWER_QUERY).matches) return;
  const was = document.body.classList.contains('browse-rail-open');
  if (was === open) return;
  document.body.classList.toggle('browse-rail-open', open);
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-label', open ? 'Hide categories' : 'Show categories');
  scrim.hidden = !open;
  if (open) {
    const sel = document.querySelector('.category-rail-item.is-selected') || document.querySelector('.category-rail-item');
    if (sel) sel.focus({ preventScroll: true });
  } else if (document.activeElement && document.activeElement.closest('#category-rail')) {
    btn.focus({ preventScroll: true });
  }
}

function initRailToggle() {
  const btn = document.getElementById('browse-menu-btn');
  if (!btn) return;
  btn.addEventListener('click', () => setRailOpen(!document.body.classList.contains('browse-rail-open')));
  document.getElementById('browse-scrim').addEventListener('click', () => setRailOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setRailOpen(false); });
  // Growing past tablet width with the drawer open: the column is simply part
  // of the page again, so forget the open state.
  window.matchMedia(RAIL_DRAWER_QUERY).addEventListener('change', (e) => {
    if (!e.matches) {
      document.body.classList.remove('browse-rail-open');
      btn.setAttribute('aria-expanded', 'false');
      document.getElementById('browse-scrim').hidden = true;
    }
  });
}

function markSelected(categoryId) {
  document.querySelectorAll('.category-rail-item').forEach((btn) => {
    const on = btn.dataset.category === categoryId;
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

async function selectCategory(categoryId, opts) {
  if (categoryId === currentCategory) return;
  // Leaving search mode. The box is cleared too: leaving the query sitting in
  // it next to a category's products would say the results were filtered by it.
  if (siteQuery) {
    siteQuery = '';
    hideDiscovery();
    const input = document.getElementById('browse-search-input');
    if (input) input.value = '';
  }
  currentCategory = categoryId;
  shownCount = CATEGORY_PAGE_SIZE;
  markSelected(categoryId);

  // A new category is a new list, so start it at item one. Without this, a
  // shopper scrolled halfway down Food and tapping Fishing lands in the middle
  // of a list whose start they never saw. The pane is its own scroller now
  // (body.browse-locked in styles.css), so this is the element that moves -
  // window.scrollTo would do nothing, the document does not scroll here.
  const pane = document.querySelector('.category-pane');
  if (pane) pane.scrollTop = 0;

  const meta = categoryId === FEATURED_VIEW.id ? FEATURED_VIEW : categoryById(categoryId);
  document.getElementById('category-pane-heading').textContent = meta ? meta.label : 'Browse';
  document.title = `${meta ? meta.label : 'Browse'} — Mwakete`;

  // Keep the URL honest so a refresh, a back button or a shared link all land
  // on the category the shopper is actually looking at. replaceState, not
  // pushState: the rail is a filter, not a place, and stacking history entries
  // would make Back walk through every category they tried.
  if (!opts || opts.replaceUrl !== false) {
    // type rides along: a shopper who arrived on rentals stays on rentals while
    // moving along the rail.
    const params = new URLSearchParams();
    params.set('category', categoryId);
    if (currentType) params.set('type', currentType);
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
  }

  if (categoryId === FEATURED_VIEW.id) {
    await showFeaturedView();
    return;
  }

  if (categoryCache[categoryId]) {
    categoryProducts = categoryCache[categoryId];
    render();
    return;
  }

  const statusEl = document.getElementById('category-status');
  const listEl = document.getElementById('category-list');
  listEl.innerHTML = '';
  document.getElementById('category-more').hidden = true;
  const stopLoading = startLoadingMessage(statusEl);

  // This category as this phone last saw it (Api.recall), shown at once; the
  // fresh list replaces it only if something changed.
  const keptKey = 'cat:' + categoryId + ':' + (currentType || '');
  const kept = Api.recall(keptKey);
  if (kept) {
    stopLoading();
    categoryProducts = kept;
    render();
  }

  const request = Api.get('searchProducts', { category: categoryId, type: currentType });
  // The request this page paints from; whenIdle() waits for it (helpers.js).
  window.__criticalReady = request;
  const res = await request;
  stopLoading();

  // A slow tap on another category while this was in flight wins - drop the
  // stale response rather than painting it over what the shopper asked for.
  if (currentCategory !== categoryId) return;

  if (!res.ok) {
    if (!kept) showLoadFailedMessage(statusEl);
    return;
  }

  const fresh = res.products || [];
  categoryCache[categoryId] = fresh;
  if (Api.remember(keptKey, fresh) || !kept) {
    categoryProducts = fresh;
    render();
  }
}

/**
 * The header box filters the category already on screen.
 *
 * No backend call: selectCategory has fetched the whole match set for this
 * category, so filtering is instant and keeps working on a connection too slow
 * to answer another request. Typing never leaves the page, so the rail keeps
 * its meaning - a shopper is always inside exactly one category.
 */
function wireBrowseSearch() {
  const form = document.getElementById('browse-search-form');
  const input = document.getElementById('browse-search-input');
  if (!form || !input) return;
  // Submitting searches the WHOLE marketplace - this box replaced the one on
  // search.html, so it has to be able to leave the current category. It never
  // reloads the page; the results swap in like a rail tap does.
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    runSiteSearch(q);
  });

  input.addEventListener('input', () => {
    // Live filtering applies to what is already on screen. In search mode that
    // would narrow the results of a query with a second, invisible query -
    // two filters in one box - so typing there only arms the submit.
    if (siteQuery) return;
    searchTerm = input.value.trim().toLowerCase();
    shownCount = CATEGORY_PAGE_SIZE;
    render();
  });
}

/** Name and description, the two fields a shopper is actually typing at. */
function matchesSearch(p) {
  if (!searchTerm) return true;
  return `${p.name || ''} ${p.description || ''}`.toLowerCase().includes(searchTerm);
}

function render() {
  const statusEl = document.getElementById('category-status');
  const listEl = document.getElementById('category-list');
  const moreEl = document.getElementById('category-more');

  const matches = categoryProducts.filter(matchesSearch);
  renderFeatured();

  if (matches.length === 0) {
    listEl.innerHTML = '';
    moreEl.hidden = true;
    // Three empty states now, not two. A site-wide search that found nothing
    // is the one worth working on - it is where smart search reads the phrase
    // and offers a category instead of a dead end.
    if (siteQuery) {
      statusEl.textContent = `No exact match for "${siteQuery}".`;
      runDiscovery();
      return;
    }
    if (currentCategory === FEATURED_VIEW.id) {
      statusEl.textContent = searchTerm
        ? `Nothing featured matches "${searchTerm}".`
        : 'Nothing featured right now — pick a category to start browsing.';
      return;
    }
    statusEl.textContent = searchTerm
      ? `Nothing in this category matches "${searchTerm}".`
      : 'Nothing in this category yet — try another, or search for what you need.';
    return;
  }

  // Results are showing, so nothing about discovery applies.
  hideDiscovery();

  const page = matches.slice(0, Math.max(CATEGORY_PAGE_SIZE, shownCount));
  const noun = `product${matches.length === 1 ? '' : 's'}`;
  statusEl.textContent = page.length < matches.length
    ? `Showing ${page.length} of ${matches.length} ${noun}.`
    : `${matches.length} ${noun}.`;

  listEl.innerHTML = page.map(renderCategoryTile).join('');
  moreEl.hidden = page.length >= matches.length;
  recordProductViewsOnce(page.map((p) => p.productId));
}

/**
 * The whole pane, when the shopper taps Featured at the top of the rail.
 *
 * No backend call of its own. loadFeatured() is already in flight from init(),
 * so this waits on that one request rather than asking for the same rows a
 * second time - the page is on a connection that takes a second to answer.
 *
 * The strip is hidden here: it exists to show a category's featured items
 * ABOVE that category's products, and above a list of featured items it would
 * be the same rows printed twice.
 */
async function showFeaturedView() {
  const statusEl = document.getElementById('category-status');
  const listEl = document.getElementById('category-list');
  listEl.innerHTML = '';
  document.getElementById('category-more').hidden = true;

  if (featuredProducts === null) {
    const stopLoading = startLoadingMessage(statusEl);
    // whenIdle() waits on this, the same as a category's own request does.
    window.__criticalReady = featuredRequest;
    await featuredRequest;
    stopLoading();
    // A slow tap onto a real category while this was in flight wins.
    if (currentCategory !== FEATURED_VIEW.id) return;
  }

  categoryProducts = featuredProducts || [];
  render();
}

/**
 * Featured items, from the admin-curated Featured sheet.
 *
 * Read-only here and admin-only there: addFeatured/removeFeatured are gated by
 * isOwnerAdmin, so a seller cannot place themselves at the top of a category.
 * Best-effort - a failure leaves the strip hidden and the page unchanged.
 */
async function loadFeatured() {
  const res = await Api.get('getTips', {});
  featuredProducts = (res && res.ok && Array.isArray(res.products)) ? res.products : [];
  renderFeatured();
  return featuredProducts;
}

function renderFeatured() {
  const strip = document.getElementById('featured-strip');
  const listEl = document.getElementById('featured-list');
  if (!strip || !listEl) return;
  // Inside the Featured view the main list IS the featured items, so a strip
  // above it would print the same rows twice.
  if (currentCategory === FEATURED_VIEW.id) {
    strip.hidden = true;
    listEl.innerHTML = '';
    return;
  }
  if (featuredProducts === null) return;

  // categoryIdOf, not a raw compare: getTips emits the SHEET's Category value
  // untouched (Admin.gs buildTips), so a legacy 'pantry' would never match
  // 'food' and the item would silently never appear. Every other read path maps
  // this on the way through; this one has to do it here.
  const mine = featuredProducts
    .filter((p) => categoryIdOf(p.category) === currentCategory)
    .filter(matchesSearch);

  strip.hidden = mine.length === 0;
  listEl.innerHTML = mine.map(renderCategoryTile).join('');
  mountBadgeLegend('results-badge-legend', mine);
}

/**
 * A browse tile: photo and name, nothing else.
 *
 * Deliberately NOT renderBrowseProductCard, which also carries the price
 * range, star rating, store name, phone number and delivery icons. That is the
 * right card for search results, where the shopper is comparing; here it made
 * the page unreadable. Price, store and delivery are all one tap away on the
 * product page.
 *
 * Same link target as every other product card, so the tap does what a shopper
 * expects from anywhere else on the site.
 */
function renderCategoryTile(product) {
  const media = product.imageUrl
    ? `<img class="category-tile-image" src="${escapeHtml(optimizedImageUrl(product.imageUrl, IMG_W.card))}"${srcsetAttr(product.imageUrl, IMG_SIZES_TILE)} alt="" loading="lazy" decoding="async">`
    : `<div class="placeholder-swatch category-${escapeHtml(categoryIdOf(product.category))}" aria-hidden="true">${escapeHtml(initials(product.name))}</div>`;

  return `
    <a class="category-tile" data-product-id="${escapeHtml(product.productId)}"
       href="product.html?store=${encodeURIComponent(product.storeSlug)}&product=${encodeURIComponent(product.productId)}">
      ${media}
      <span class="category-tile-name">${escapeHtml(product.name)}</span>
    </a>
  `;
}

function onShowMore() {
  shownCount += CATEGORY_PAGE_SIZE;
  render();
}

/**
 * Puts the ONE "More..." button where it belongs for the current viewport.
 *
 * The same element either way - moved, never duplicated - so its click
 * handler, its hidden state and everything render() does to it carry across
 * untouched. A second copy in the nav would be a second thing to keep in sync
 * with how much of the category is already shown.
 *
 * The bottom nav is display:none above 700px (styles.css), so on a desktop
 * the button has to stay in the page or it would be invisible and the paging
 * unreachable. matchMedia re-homes it when the window is resized or a phone is
 * rotated across that boundary.
 */
function homeMoreButton() {
  const btn = document.getElementById('category-more');
  const inPage = document.querySelector('.load-more-row');
  if (!btn || !inPage) return;

  const mq = window.matchMedia('(max-width: 700px)');
  const place = () => {
    const slot = document.getElementById('bottom-nav-more-slot');
    const target = mq.matches && slot ? slot : inPage;
    if (btn.parentElement !== target) target.appendChild(btn);
  };

  place();
  // bottom-nav.js builds the slot on DOMContentLoaded too, and script order
  // is not a guarantee worth relying on - try again once the frame settles.
  requestAnimationFrame(place);
  if (mq.addEventListener) mq.addEventListener('change', place);
  else if (mq.addListener) mq.addListener(place);
}

/* ---------- smart search discovery ----------
 *
 * Moved here from search.html, which this page replaced. Runs ONLY when a
 * site-wide query returned nothing, so a search that works never consults the
 * intent dictionary and costs nothing.
 *
 * ONE extra backend request, and only when a category is identified confidently
 * enough to fill the pane with it. Everything else is answered from data
 * already in the browser.
 */

// The phrase the current discovery pass was built for, so a re-render cannot
// re-issue the fetch.
let discoveryFor = null;

function hideDiscovery() {
  const el = document.getElementById('search-discovery');
  if (!el) return;
  el.hidden = true;
  el.innerHTML = '';
  discoveryFor = null;
}

/**
 * What this search actually did, in one object - the phrase, whether anything
 * was found, what it was read as and how sure we were. It drives the UI below
 * and is deliberately the shape an analytics call would want.
 */
function searchOutcome() {
  const intent = typeof detectSearchIntent === 'function'
    ? detectSearchIntent(siteQuery)
    : { confidence: 'empty', matches: [], cheap: false };
  return {
    query: siteQuery,
    resultCount: categoryProducts.length,
    confidence: intent.confidence,
    cheap: intent.cheap,
    // Only categories that really exist reach the screen. The dictionary is
    // written against CATEGORIES, but a stale service-worker copy of one file
    // and not the other would otherwise render a chip that leads nowhere.
    matches: intent.matches.filter((m) => categoryById(m.category))
  };
}

function discoveryHref(match) {
  const params = new URLSearchParams();
  params.set('category', match.category);
  if (match.listingType) params.set('type', match.listingType);
  return 'categories.html?' + params.toString();
}

function renderDiscoveryChips(matches) {
  // With one suggestion the lead line has already named the category, so a
  // chip repeating that name is a word said twice. Make it the action instead.
  const lone = matches.length === 1;
  const items = matches
    .map((m) => {
      const meta = categoryById(m.category);
      if (!meta) return '';
      const text = lone ? `See all ${meta.label}` : meta.label;
      return `<a class="chip-strip-item" href="${escapeAttr(discoveryHref(m))}">${escapeHtml(text)}</a>`;
    })
    .filter(Boolean)
    .join('');
  return `<nav class="chip-strip search-discovery-chips" aria-label="Suggested categories">${items}</nav>`;
}

async function runDiscovery() {
  const el = document.getElementById('search-discovery');
  if (!el || typeof detectSearchIntent !== 'function') return;
  if (discoveryFor === siteQuery) return;
  discoveryFor = siteQuery;

  const outcome = searchOutcome();
  const matches = outcome.matches;
  const statusEl = document.getElementById('category-status');

  if (!matches.length) {
    // Nothing readable in the phrase. Two different messages, because "help"
    // and "xyzabc123" are different problems: one shopper has not said what
    // they want, the other said something we do not stock.
    el.innerHTML =
      `<p class="search-discovery-lead">${outcome.confidence === 'empty'
        ? 'What are you looking for?'
        : 'Try a product name, a category, a store, or a service.'}</p>` +
      renderDiscoveryChips(popularCategories().map((c) => ({ category: c.id, listingType: '' })));
    el.hidden = false;
    statusEl.innerHTML = `<strong>No exact match for "${escapeHtml(siteQuery)}".</strong>`;
    return;
  }

  const first = categoryById(matches[0].category);
  el.innerHTML =
    `<p class="search-discovery-lead">${outcome.confidence === 'high'
      ? `Looking for ${escapeHtml(first.label)}?`
      : 'You may be looking for'}</p>` +
    renderDiscoveryChips(matches);
  el.hidden = false;
  statusEl.innerHTML = `<strong>No exact match for "${escapeHtml(siteQuery)}".</strong>`;

  await showDiscoveryProducts(matches[0], first.label);
}

async function showDiscoveryProducts(match, label) {
  const listEl = document.getElementById('category-list');
  const el = document.getElementById('search-discovery');
  // No q: the phrase is what failed. Ask for the category instead.
  const res = await Api.get('searchProducts', { q: '', category: match.category, type: match.listingType || '' });
  // A second search may have started while this was in flight.
  if (discoveryFor !== siteQuery) return;
  if (!res || !res.ok || !(res.products || []).length) return;

  const page = (res.products || []).slice(0, CATEGORY_PAGE_SIZE);
  el.insertAdjacentHTML('beforeend',
    `<h2 class="section-title-sm">Popular in ${escapeHtml(label)}</h2>`);
  // renderCategoryTile, like every other result on this page. The fuller card
  // was the right one on search.html's full-width grid, but this pane is
  // narrower - the rail takes its share - and mixing the two would make the
  // suggested products look like a different kind of thing from the ones above.
  listEl.innerHTML = page.map(renderCategoryTile).join('');
  recordProductViewsOnce(page.map((p) => p.productId));
}
