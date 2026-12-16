/**
 * Store directory, product/variant CRUD, and owner profile management.
 * Variants are diffed against a full `variants[]` array sent from the
 * dashboard's "Save Product" action - update rows by VariantId, insert
 * new ones, soft-delete rows that were dropped from the array.
 */

function getOwnerBySlug(slug) {
  return sheetToObjects(getSheet('Owners')).filter(function (o) { return o.StoreSlug === slug; })[0] || null;
}

/**
 * Booking-ness now lives entirely in Category, replacing the earlier
 * separate ListingType field - one fewer thing for a vendor to set
 * correctly, and "Rentals"/"Services" already describe the business, so a
 * second field asking the same question again was redundant. A listing in
 * either category gets the date-range request flow (Bookings.gs) instead
 * of cart/checkout; every other category is a normal goods listing.
 */
// LEGACY. These two strings were the old way of saying "this is booked by
// date" - they are still the values on rows saved before ListingType existed,
// which is why listingTypeOfRow() reads them. Do NOT use this to decide how a
// listing behaves: the mapped category of a legacy rental is now 'other', so
// this returns false for exactly the listings it used to catch. Use
// isBookingRow (sheet row) or listingTypeOf (client shape) instead.
var BOOKING_CATEGORIES = ['rentals', 'services'];

/* ---------- Categories and listing types ----------
 *
 * MUST STAY IN SYNC with assets/js/helpers.js - the ids, the legacy map and the
 * derivation rule all appear on both sides, the same way BOOKING_CATEGORIES
 * already did. A test asserts the two lists match rather than trusting a
 * comment to be obeyed.
 *
 * A category says WHAT a thing is; a listing type says HOW you get it. Before
 * this, the category WAS the type - 'rentals'/'services' meant date-request,
 * anything else meant cart. Live rows still hold those values, so nothing here
 * rewrites them: they are mapped on READ. A row is only written with new values
 * when a seller saves it.
 */
var LISTING_TYPE_IDS = ['product', 'rental', 'service'];

// 'featured' is deliberately NOT here. It is a browse-rail view over the
// admin-curated Featured sheet, never a value a row may hold - and because an
// unknown id falls through to 'other' below, a row that somehow carries it
// shows under Other rather than at the top of the rail.
var CATEGORY_IDS = ['food', 'fashion', 'electronics', 'home', 'building', 'vehicles',
  'fishing', 'agriculture', 'handicrafts', 'property', 'services', 'education', 'events',
  'solar', 'hire', 'rental', 'other'];

var LEGACY_CATEGORY_MAP = {
  pantry: 'food',
  clothing: 'fashion',
  household: 'home',
  electronics: 'electronics',
  services: 'services',
  // A rental's old category recorded only that it was rented, never what it
  // was - so it cannot be filed confidently, and goes to 'other' for review.
  rentals: 'other',
  general: 'other',
  '': 'other'
};

function categoryIdOf(rawCategory) {
  var raw = String(rawCategory == null ? '' : rawCategory).trim();
  if (CATEGORY_IDS.indexOf(raw) !== -1) return raw;
  return Object.prototype.hasOwnProperty.call(LEGACY_CATEGORY_MAP, raw) ? LEGACY_CATEGORY_MAP[raw] : 'other';
}

/**
 * The listing type of a Products row (sheet-shaped, capitalised fields).
 * An explicit ListingType wins; only a row predating the column falls back to
 * reading the type out of its legacy category.
 */
function listingTypeOfRow(p) {
  var explicit = String(p.ListingType || '').trim();
  if (LISTING_TYPE_IDS.indexOf(explicit) !== -1) return explicit;
  var legacy = String(p.Category == null ? '' : p.Category).trim();
  if (legacy === 'rentals') return 'rental';
  if (legacy === 'services') return 'service';
  return 'product';
}

function isBookingRow(p) {
  return listingTypeOfRow(p) !== 'product';
}

/**
 * Same rule as listingTypeOfRow, for an object that has already been mapped to
 * the client shape (lowercase `listingType` / `category`). Both exist because
 * this file passes rows around in both shapes and silently reading the wrong
 * one would mis-type every listing.
 */
function listingTypeOf(p) {
  if (!p) return 'product';
  var explicit = String(p.listingType || '').trim();
  if (LISTING_TYPE_IDS.indexOf(explicit) !== -1) return explicit;
  var legacy = String(p.category == null ? '' : p.category).trim();
  if (legacy === 'rentals') return 'rental';
  if (legacy === 'services') return 'service';
  return 'product';
}

/* ---------- Options and variant photos: read helpers (ProductVariants.gs writes them) ---------- */

function parseJsonSafe(raw, fallback) {
  if (raw === '' || raw === null || raw === undefined) return fallback;
  try { var v = JSON.parse(raw); return v === null ? fallback : v; } catch (e) { return fallback; }
}

function productOptionsOf(p) {
  var opts = parseJsonSafe(p && p.OptionsJson, []);
  return Array.isArray(opts) ? opts : [];
}

function variantValuesOf(v) {
  var vals = parseJsonSafe(v && v.OptionValuesJson, {});
  return vals && typeof vals === 'object' && !Array.isArray(vals) ? vals : {};
}

function variantImagesOf(v) {
  var imgs = parseJsonSafe(v && v.ImagesJson, []);
  return Array.isArray(imgs) ? imgs.filter(function (i) { return i && i.url; }) : [];
}

function productTypeOfRow(p) {
  var t = String((p && p.ProductType) || '');
  return t === 'single' || t === 'options' ? t : '';
}

/** Extra variant fields: option values and photo URLs (never storage file ids). */
function publicVariantExtras(out, v) {
  var vals = variantValuesOf(v);
  if (Object.keys(vals).length) out.values = vals;
  var imgs = variantImagesOf(v);
  if (imgs.length) out.images = imgs.map(function (i) { return i.url; });
  if (v.SKU) out.sku = String(v.SKU);
  return out;
}

function deliveryCostOf(rawCost) {
  return rawCost === '' || rawCost == null ? null : Number(rawCost);
}

/**
 * Shared shape for a variant on every customer-facing listing (trending,
 * search, store/product page) - stockQty is null when untracked (unlimited)
 * so the frontend can tell "no limit" apart from "zero left" without
 * re-deriving it from a blank string on every page.
 */
function publicVariantFields(v, owner) {
  var out = publicVariantExtras({
    variantId: v.VariantId,
    label: v.Label,
    price: Number(v.Price),
    // What a shopper can still buy: physical minus units held by open orders
    // (Inventory.gs availableOf). null = not tracked.
    stockQty: availableOf(v)
  }, v);
  // Bulk prices and minimum order: only sent when they are what the order
  // will actually charge (bulkPricingOn) - never a price the shopper won't get.
  if (owner && bulkPricingOn(owner)) {
    var tiers = priceTiersOf(v);
    if (tiers.length) out.tiers = tiers;
    var minQty = minOrderQtyOf(v);
    if (minQty > 1) out.minQty = minQty;
  }
  return out;
}

/**
 * Normalizes a variant's stock input to either '' (not tracked - unlimited)
 * or a non-negative integer. Anything blank, non-numeric, negative or
 * fractional collapses to '' rather than being written as-is, since a bad
 * value here would otherwise either block every order against that variant
 * (if read as 0 by mistake) or silently disable tracking (if left as NaN).
 */
function stockQtyOf(rawStock) {
  if (rawStock === '' || rawStock === undefined || rawStock === null) return '';
  var n = Number(rawStock);
  if (isNaN(n) || n < 0) return '';
  return Math.floor(n);
}

/**
 * Payment options a store accepts (owner decision, Oct 2026): ticked from a
 * fixed list, plus one short option the seller names themselves. Only the
 * NAMES are ever public - "We accept IB, MPaisa, Teremo" - never an account
 * number; the seller gives those to a buyer in the order room or a message.
 * Stored on Owners as PaymentMethods ('ib,mpaisa') and PaymentOther.
 */
var PAYMENT_OPTIONS = { ib: 'IB', mpaisa: 'MPaisa', teremo: 'Teremo', cash: 'Cash' };
var PAYMENT_OTHER_MAX = 30;

function paymentOptionsOf(owner) {
  var ids = paymentMethodIds(String(owner.PaymentMethods || '').split(','));
  var other = String(owner.PaymentOther || '').trim();
  return { ids: ids, other: other, labels: ids.map(function (x) { return PAYMENT_OPTIONS[x]; }).concat(other ? [other] : []) };
}

/** Known options only, once each, always in the list's own order (IB, MPaisa, Teremo, Cash). */
function paymentMethodIds(list) {
  var picked = list.map(function (x) { return String(x).trim(); });
  return Object.keys(PAYMENT_OPTIONS).filter(function (k) { return picked.indexOf(k) !== -1; });
}

/** The seller's own option: short plain words, never an account number. Returns an error message or ''. */
function paymentOtherError(v) {
  var s = String(v || '').trim();
  if (s.length > PAYMENT_OTHER_MAX) return 'Keep your own payment option to ' + PAYMENT_OTHER_MAX + ' characters.';
  if (/[<>]/.test(s)) return 'Your own payment option can only be plain words.';
  if (/\d[\d\s-]{4,}\d/.test(s)) return 'Leave account numbers out - they are never shown publicly. Give them to buyers in the order room.';
  return '';
}

function deliveryFlagsOf(owner) {
  return {
    deliveryTruck: String(owner.DeliveryTruck) === 'true',
    deliveryShip: String(owner.DeliveryShip) === 'true',
    deliveryAirCargo: String(owner.DeliveryAirCargo) === 'true',
    deliveryPickPay: String(owner.DeliveryPickPay) === 'true',
    deliveryTruckCost: deliveryCostOf(owner.DeliveryTruckCost),
    deliveryShipCost: deliveryCostOf(owner.DeliveryShipCost),
    deliveryAirCargoCost: deliveryCostOf(owner.DeliveryAirCargoCost)
  };
}

/**
 * Paginated the same way actionGetVendorConversations already is (Chat.gs):
 * the cache holds the full, unsliced list so one cached value serves every
 * page size a caller asks for, and slicing happens after the cache read.
 * At 10k+ vendors this is the directory the storefront's landing page
 * renders, so an unbounded response/DOM render there was the largest
 * unpaginated list in the app - see docs/production-readiness-report.md
 * Finding 10.
 */
/* ---------- cache keys ------------------------------------------------------
 *
 * NAMED ONCE, because spelling them out at each call site is how they drift.
 *
 * Adding sellerBadges to these payloads meant bumping every key, and the bump
 * left six invalidateCache() calls across three files still naming the old
 * ones. Nothing would have failed loudly: a vendor edits a product, the code
 * clears 'v1:listProducts:bong', the builder is writing 'v2:listProducts:bong',
 * and the edit simply does not appear for a minute. The store-status path was
 * worse - a store switched to closed would have stayed browsable for five.
 *
 * With the key in one place, the next bump is one line and cannot half-happen.
 */
function storeListCacheKey() { return 'v3:listStores'; }
function topStoresCacheKey() { return 'v3:topStores'; }
function topProductsCacheKey() { return 'v3:topProducts'; }
function storeProductsCacheKey(slug) { return 'v3:listProducts:' + slug; }
function storeInfoCacheKey(slug) { return 'v4:storeInfo:' + slug; }

/** Every key a change to one store's own record can go stale in. */
function storeCacheKeys(slug) {
  return [storeListCacheKey(), topStoresCacheKey(), topProductsCacheKey(),
          storeProductsCacheKey(slug), storeInfoCacheKey(slug)];
}

/**
 * Attaches a seller's badges to an outgoing object, and ONLY when there are
 * some.
 *
 * Omitted rather than sent as [] on purpose. Search can return every product in
 * a category, and an empty array per product is bytes spent to say nothing on a
 * connection where the last round of work was measured in hundreds of
 * milliseconds. The client reads `obj.sellerBadges || []`.
 *
 * `index` is passed in rather than fetched here: every caller is inside a
 * cached builder that already has it, and looking it up per product would undo
 * the entire point of precomputing it.
 */
/**
 * Owner decision, Oct 2026: Verified stores first, then New (checked by
 * Mwakete), then stores not yet checked - on every list Mwakete ranks.
 * Stable, so inside each group the list keeps its own order (views, visits,
 * relevance). Reads the sellerBadges each item already carries.
 */
function byStoreTrust(a, b) {
  return storeTrustTier(b.sellerBadges) - storeTrustTier(a.sellerBadges);
}

function attachSellerBadges(obj, index, ownerId) {
  // A store missing from the snapshot (joined since the last recompute) has
  // not been checked yet - and says so (Badges.gs, STORE CHECKS).
  var ids = index[String(ownerId)] || ['unchecked'];
  if (ids && ids.length) obj.sellerBadges = ids;
  return obj;
}

// A search query is untrusted text of unbounded length. Capped before anything
// is done with it: 200 characters is far longer than any store name, and
// without a cap a multi-kilobyte query is normalised and scanned against every
// store on every request. actionSearchProducts already slices to 100 for its
// cache key; this is the same idea applied where the work actually happens.
var STORE_SEARCH_MAX_QUERY = 200;

/**
 * Brings a query and a store's text to the same shape so they can be compared
 * honestly: lowercased, internal runs of whitespace collapsed to one space,
 * then trimmed.
 *
 * The collapse is the part that was missing. "Abc  Store" typed with two
 * spaces found nothing, because the stored name has one - a formatting
 * difference no shopper can see, and none should be punished for.
 */
function normalizeStoreSearchText(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * How well a store answers a query. Higher is better; 0 means it does not
 * answer it at all.
 *
 * The order is the one a shopper expects: the store they actually named, then
 * ones beginning with what they typed, then ones containing it, then every
 * word of the query somewhere in the name, then a match on WHERE the store is
 * rather than what it is called, and last of all the old joined-text match
 * kept for compatibility (see the bottom of the function).
 *
 * Place is ranked below every name match on purpose. Searching "betio" has
 * always found the Betio stores and still does, but a store literally called
 * Betio Hire should come first.
 */
function storeSearchScore(store, q, name) {
  if (!q) return 1;
  // The caller has usually normalised the name already - doing it once per
  // store and handing it in keeps the regex off the hot path.
  if (name == null) name = normalizeStoreSearchText(store.storeName);
  if (name === q) return 100;
  if (name.indexOf(q) === 0) return 80;
  if (name.indexOf(q) !== -1) return 60;
  var words = q.split(' ').filter(function (w) { return w; });
  if (words.length > 1 && words.every(function (w) { return name.indexOf(w) !== -1; })) return 40;
  var place = normalizeStoreSearchText((store.island || '') + ' ' + (store.village || ''));
  if (place.indexOf(q) !== -1) return 20;
  // Last, and only so that nothing that used to be found stops being found.
  // The old directory search compared the query against name, island and
  // village JOINED TOGETHER, so a query spanning the join - "shop south" for
  // Corner Shop in South Tarawa - was a match. It is a strange thing to type,
  // but it worked, so it still works, at the bottom of the order.
  if ((name + ' ' + place).indexOf(q) !== -1) return 10;
  return 0;
}

function actionListStores(params) {
  params = params || {};
  // v1 -> v2 with the sellerBadges field below. A warm entry holding the old
  // shape would serve badge-less stores until it expired.
  var all = getCached(storeListCacheKey(), 60, function () {
    // One read for the whole list, not one per store.
    var badges = sellerBadgeIndex();
    return sheetToObjects(getSheet('Owners'))
      .filter(function (o) { return isStoreBrowsable(o); })
      .map(function (o) {
        var store = { storeSlug: o.StoreSlug, storeName: o.StoreName, phone: o.Phone, island: o.Island, village: o.Village, logoUrl: o.LogoUrl };
        Object.assign(store, deliveryFlagsOf(o));
        return attachSellerBadges(store, badges, o.OwnerId);
      });
  });

  // Filtering happens after the cache read, on the one full cached list -
  // every query shares the same 60s cache entry instead of minting a new
  // cache key per search string, and the query never affects the eligible
  // page-size cap below.
  var q = normalizeStoreSearchText(String(params.q || '').slice(0, STORE_SEARCH_MAX_QUERY));
  // Ranked only when there IS a query. With an empty box the directory keeps
  // the order it has always had, so browsing stores.html is untouched and the
  // only page that sees a new order is one the shopper asked to sort.
  var filtered = all;
  if (q) {
    filtered = all
      .map(function (s) {
        // Each name is normalised exactly once, here, and reused for both the
        // score and the tie-break below.
        var name = normalizeStoreSearchText(s.storeName);
        return { store: s, name: name, score: storeSearchScore(s, q, name) };
      })
      .filter(function (e) { return e.score > 0; })
      .sort(function (a, b) {
        var trust = byStoreTrust(a.store, b.store);
        if (trust) return trust;
        if (b.score !== a.score) return b.score - a.score;
        // Alphabetical inside a score band, so two identical requests can
        // never come back in two different orders.
        return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
      })
      .map(function (e) { return e.store; });
  } else {
    filtered = all.slice().sort(byStoreTrust);
  }

  var limit = clampPageSize(params.limit, DEFAULT_LIST_PAGE_SIZE, MAX_LIST_PAGE_SIZE);
  var offset = Math.max(0, Number(params.offset) || 0);
  var page = filtered.slice(offset, offset + limit);
  return ok({ stores: page, total: filtered.length, hasMore: offset + limit < filtered.length });
}

/**
 * The welcome screen's "120 stores · 3,000 products" line (owner request,
 * Nov 2026). Public, counts only - nothing else about any store. Counted the
 * same way the site lists them (browsable stores, their active listings) and
 * cached for an hour, so it costs at most one Sheets read an hour.
 */
function actionSiteStats() {
  return ok(getCached('site_stats_v1', 3600, function () {
    var owners = {};
    var stores = 0;
    sheetToObjects(getSheet('Owners')).forEach(function (o) {
      if (!isStoreBrowsable(o)) return;
      owners[o.OwnerId] = o;
      stores++;
    });
    var products = sheetToObjects(getSheet('Products')).filter(function (p) {
      return p.Status === 'active' && owners[p.OwnerId] && !foodListingHidden(owners[p.OwnerId], p);
    }).length;
    return { stores: stores, products: products };
  }));
}

/** Top 20 active products by view count, for the home page "trending" carousel. */
function getTopProductsCached() {
  return getCached(topProductsCacheKey(), 300, function () {
    var badges = sellerBadgeIndex();
    var ownersById = {};
    sheetToObjects(getSheet('Owners'))
      .filter(function (o) { return isStoreBrowsable(o); })
      .forEach(function (o) { ownersById[o.OwnerId] = o; });

    var variants = sheetToObjects(getSheet('Variants')).filter(function (v) { return v.Status === 'active'; });
    var ratings = productRatingIndex();

    return sheetToObjects(getSheet('Products'))
      .filter(function (p) { return p.Status === 'active' && ownersById[p.OwnerId] && !foodListingHidden(ownersById[p.OwnerId], p); })
      .map(function (p) {
        // One malformed product row (bad photos/options/details JSON, a
        // variant that cannot be shaped, a missing field) must not blank an
        // entire all-stores product listing for everyone. Unlike a single
        // store's page, these builders span every store, so one bad row
        // anywhere would take the whole response down. Skip it instead.
        try {
        var owner = ownersById[p.OwnerId];
        var productVariants = variants
          .filter(function (v) { return v.ProductId === p.ProductId; })
          .map(function (v) { return publicVariantFields(v, owner); });
        var product = {
          productId: p.ProductId,
          name: p.Name,
          description: p.Description,
          category: categoryIdOf(p.Category),
      listingType: listingTypeOfRow(p),
          // Options (ProductVariants.gs) - omitted for older listings.
          productType: productTypeOfRow(p) || undefined,
          options: productTypeOfRow(p) === 'options' ? productOptionsOf(p) : undefined,
          imageUrl: p.ImageUrl,
          imageUrl2: p.ImageUrl2,
          // Every photo, cover first (Images.gs productGalleryOf).
          images: productPhotoUrls(p),
          // Category details the seller filled in (ProductDetails.gs).
          details: productDetailsListOf(p),
          storeSlug: owner.StoreSlug,
          storeName: owner.StoreName,
          storePhone: owner.Phone,
          // The homepage and search cards show WHERE a thing is rather than
          // who sells it - in Kiribati that is what decides whether getting it
          // to you is practical at all. storeLocationLabel (helpers.js) turns
          // these two into the village on South Tarawa, the island elsewhere.
          storeIsland: owner.Island,
          storeVillage: owner.Village,
          storeLogoUrl: owner.LogoUrl,
          views: Number(p.Views) || 0,
          variants: productVariants,
          rating: (ratings[p.ProductId] || {}).average != null ? ratings[p.ProductId].average : null,
          reviewCount: (ratings[p.ProductId] || {}).count || 0
        };
        product.storeDeliveryTruck = String(owner.DeliveryTruck) === 'true';
        product.storeDeliveryShip = String(owner.DeliveryShip) === 'true';
        product.storeDeliveryAirCargo = String(owner.DeliveryAirCargo) === 'true';
        product.storeDeliveryPickPay = String(owner.DeliveryPickPay) === 'true';
        product.storeDeliveryTruckCost = deliveryCostOf(owner.DeliveryTruckCost);
        product.storeDeliveryShipCost = deliveryCostOf(owner.DeliveryShipCost);
        product.storeDeliveryAirCargoCost = deliveryCostOf(owner.DeliveryAirCargoCost);
        return attachSellerBadges(product, badges, owner.OwnerId);
        } catch (err) {
          try { Logger.log('getTopProductsCached skipped product ' + (p && p.ProductId) + ': ' + err); } catch (ignored) {}
          return null;
        }
      })
      // Drop any rows the builder above had to skip, so one bad product cannot
      // blank the whole carousel.
      .filter(function (p) { return p; })
      // Booking listings have no add-to-cart affordance, which this
      // "trending products" carousel assumes every card has - excluded here
      // rather than given a broken card.
      .filter(function (p) { return listingTypeOf(p) === 'product' && p.variants.length > 0; })
      .sort(function (a, b) { return byStoreTrust(a, b) || b.views - a.views; })
      .slice(0, 20);
  });
}

function actionListTopProducts() {
  return ok({ products: getTopProductsCached() });
}

/** Top 20 active stores by visit count, for the home page "popular stores" logo carousel. */
function getTopStoresCached() {
  return getCached(topStoresCacheKey(), 300, function () {
    var badges = sellerBadgeIndex();
    return sheetToObjects(getSheet('Owners'))
      .filter(function (o) { return isStoreBrowsable(o); })
      .map(function (o) {
        var store = {
          storeSlug: o.StoreSlug,
          storeName: o.StoreName,
          phone: o.Phone,
          island: o.Island,
          village: o.Village,
          logoUrl: o.LogoUrl,
          visits: Number(o.Visits) || 0
        };
        Object.assign(store, deliveryFlagsOf(o));
        return attachSellerBadges(store, badges, o.OwnerId);
      })
      .sort(function (a, b) { return byStoreTrust(a, b) || b.visits - a.visits; })
      .slice(0, 20);
  });
}

function actionListTopStores() {
  return ok({ stores: getTopStoresCached() });
}

/**
 * The home page's "Trending Products" and "Popular Stores" sections used to
 * be two separate round trips to the Apps Script backend - each one pays
 * Apps Script's own per-request execution-startup overhead, which is the
 * dominant cost for a small/cached read like this (not the Sheets read
 * itself). Combining them into one response halves that fixed tax on the
 * highest-traffic page in the app. Both halves still read through the same
 * 300s caches as their standalone actions, so nothing about caching
 * behavior changes - this only cuts the network round trip.
 */
function actionGetHomePageData() {
  return ok({ products: getTopProductsCached(), stores: getTopStoresCached() });
}

/**
 * Admin diagnostic (read-only, no writes): find active products that throw in
 * the public mapping helpers, so a single corrupt row - the kind the three
 * listing builders now skip and log - can be located and repaired. For each
 * failing product it reports the id, name, store, and which specific field
 * threw, plus the error. Returns { count, failures: [...] }. Temporary; safe
 * to remove once the bad row is fixed.
 */
function actionDiagnoseProductErrors() {
  var ownersById = {};
  sheetToObjects(getSheet('Owners')).forEach(function (o) { ownersById[o.OwnerId] = o; });
  var variants = sheetToObjects(getSheet('Variants'));

  // Each probe exercises one helper in isolation, so a throw names the exact
  // field rather than just "somewhere in this row".
  var probes = [
    ['variants', function (p, owner) {
      variants
        .filter(function (v) { return v.ProductId === p.ProductId; })
        .forEach(function (v) { publicVariantFields(v, owner); });
    }],
    ['category', function (p) { categoryIdOf(p.Category); }],
    ['listingType', function (p) { listingTypeOfRow(p); }],
    ['productType', function (p) { productTypeOfRow(p); }],
    ['options', function (p) { if (productTypeOfRow(p) === 'options') productOptionsOf(p); }],
    ['images', function (p) { productPhotoUrls(p); }],
    ['details', function (p) { productDetailsListOf(p); }]
  ];

  var failures = [];
  sheetToObjects(getSheet('Products'))
    .filter(function (p) { return p.Status === 'active'; })
    .forEach(function (p) {
      var owner = ownersById[p.OwnerId];
      probes.forEach(function (probe) {
        try {
          probe[1](p, owner);
        } catch (err) {
          failures.push({
            productId: p.ProductId,
            name: p.Name,
            ownerId: p.OwnerId,
            storeSlug: owner ? owner.StoreSlug : '',
            field: probe[0],
            error: String(err)
          });
        }
      });
    });

  return ok({ count: failures.length, failures: failures });
}

/**
 * Records one view per productId, deduped client-side (once per visitor per
 * product via localStorage) before this is ever called - so this just
 * increments whatever it's given. Batched into one request per page load
 * rather than one call per product, to keep this cheap at scale.
 */
var VIEW_COOLDOWN_SECONDS = 5 * 60;

/**
 * Anti-gaming guard on top of the existing client-side once-per-visitor
 * dedup: this endpoint is fully anonymous with no caller identity at all
 * (no token, no customerToken), so a per-visitor limit isn't available -
 * instead each productId can increment at most once per 5 minutes,
 * globally, regardless of who's calling. This directly caps the abuse
 * metric (how fast a product's count can be inflated) without needing a
 * new anonymous identifier, which would offer no real Sybil-resistance
 * here anyway (nothing stops a script from minting a fresh one per
 * request). Items currently in cooldown are silently skipped, not
 * rejected - this action's contract is "never error the customer," so a
 * batch with some cooling-down items still returns ok:true.
 */
function actionRecordProductViews(body) {
  var productIds = Array.isArray(body.productIds) ? body.productIds : [];
  var wanted = {};
  // Ids only (the tally sits in the cache until it is written), at most 50.
  productIds.slice(0, 50).forEach(function (id) { if (/^[A-Za-z0-9_-]{1,64}$/.test(String(id || ''))) wanted[String(id)] = true; });
  if (Object.keys(wanted).length === 0) return ok({});

  var cache = CacheService.getScriptCache();
  var counted = [];
  Object.keys(wanted).forEach(function (id) {
    var cooldownKey = 'viewcooldown:v1:' + id;
    if (cache.get(cooldownKey)) return; // already counted in the last 5 min - skip silently
    try { cache.put(cooldownKey, '1', VIEW_COOLDOWN_SECONDS); } catch (e) { /* best effort */ }
    counted.push(id);
  });
  addPendingCounts(VIEW_PENDING_KEY, counted);
  return ok({});
}

/* ---- Counting views and visits without holding up orders (Nov 2026) ----
 *
 * Each product view and store visit used to take the script-wide lock and
 * write its sheet row there and then - so at a busy moment every order, chat
 * message and stock change queued behind page-view counting (site scan,
 * 12 Nov 2026). Now a view only adds to a running tally in the cache, under a
 * short lock of its own (the document lock, not the script lock), and the
 * tallies are written to Products.Views and Owners.Visits together:
 *   - every 5 minutes by warmPublicCaches (its time-driven trigger), and
 *   - if that trigger is not set up, by the next view or visit once
 *     VIEW_FLUSH_EVERY_MS has passed since the last write.
 * Counts can therefore lag the sheet by a few minutes. They are best-effort,
 * as before: a count is dropped rather than ever erroring the shopper, and a
 * tally the cache evicts before it is written is lost.
 */
var VIEW_PENDING_KEY = 'v1:views:pending';     // { productId: n }
var VISIT_PENDING_KEY = 'v1:visits:pending';   // { storeSlug: n }
var VIEW_FLUSHED_AT_KEY = 'v1:views:flushedAt';
var VIEW_PENDING_TTL_SECONDS = 21600;          // the cache's longest
var VIEW_FLUSH_EVERY_MS = 15 * 60 * 1000;

function viewCountLock() {
  // Separate from the script lock that orders, chat and stock changes use.
  var lock = null;
  try { lock = LockService.getDocumentLock ? LockService.getDocumentLock() : null; } catch (e) { lock = null; }
  return lock || LockService.getScriptLock();
}

function addPendingCounts(key, ids) {
  if (!ids || !ids.length) return;
  var cache = CacheService.getScriptCache();
  var lock = viewCountLock();
  if (!lock.tryLock(3000)) return; // busy: drop these counts rather than wait
  var due = false;
  try {
    var pending = readCachedJson(cache, key) || {};
    ids.forEach(function (id) { pending[id] = (Number(pending[id]) || 0) + 1; });
    putCachedJson(cache, key, pending, VIEW_PENDING_TTL_SECONDS);
    var last = Number(cache.get(VIEW_FLUSHED_AT_KEY)) || 0;
    if (!last) cache.put(VIEW_FLUSHED_AT_KEY, String(Date.now()), VIEW_PENDING_TTL_SECONDS);
    else due = Date.now() - last > VIEW_FLUSH_EVERY_MS;
  } finally {
    lock.releaseLock();
  }
  if (due) {
    try { flushViewCounts(); } catch (e) { Logger.log('flushViewCounts failed: ' + e); }
  }
}

/** Takes a pending tally out of the cache (under the count lock). */
function takePendingCounts(cache, key) {
  var pending = readCachedJson(cache, key) || {};
  cache.remove(key);
  return pending;
}

/** Puts counts back when writing them failed, so they are not lost. */
function returnPendingCounts(cache, key, counts) {
  if (!counts || !Object.keys(counts).length) return;
  var lock = viewCountLock();
  if (!lock.tryLock(3000)) return;
  try {
    var pending = readCachedJson(cache, key) || {};
    Object.keys(counts).forEach(function (id) { pending[id] = (Number(pending[id]) || 0) + counts[id]; });
    putCachedJson(cache, key, pending, VIEW_PENDING_TTL_SECONDS);
  } finally {
    lock.releaseLock();
  }
}

/** Adds counts to one column of a sheet, matched by an id column. */
function addCountsToSheet(sheetName, idField, countField, counts) {
  if (!Object.keys(counts).length) return 0;
  var sheet = getSheet(sheetName);
  var n = 0;
  sheetToObjects(sheet).forEach(function (row) {
    var add = counts[String(row[idField])];
    if (!add) return;
    updateRowFromObject(sheet, row.__row, (function () { var o = {}; o[countField] = (Number(row[countField]) || 0) + add; return o; })());
    n++;
  });
  return n;
}

/**
 * Writes the pending view and visit tallies to the sheets. Run by
 * warmPublicCaches every 5 minutes, or by a view once 15 minutes have passed.
 * Returns how many rows changed.
 */
function flushViewCounts() {
  var cache = CacheService.getScriptCache();
  var lock = viewCountLock();
  if (!lock.tryLock(5000)) return 0;
  var views, visits;
  try {
    views = takePendingCounts(cache, VIEW_PENDING_KEY);
    visits = takePendingCounts(cache, VISIT_PENDING_KEY);
    cache.put(VIEW_FLUSHED_AT_KEY, String(Date.now()), VIEW_PENDING_TTL_SECONDS);
  } finally {
    lock.releaseLock();
  }
  if (!Object.keys(views).length && !Object.keys(visits).length) return 0;
  var sheetLock = LockService.getScriptLock();
  if (!sheetLock.tryLock(30000)) {
    returnPendingCounts(cache, VIEW_PENDING_KEY, views);
    returnPendingCounts(cache, VISIT_PENDING_KEY, visits);
    return 0;
  }
  var changed = 0;
  try {
    try { changed += addCountsToSheet('Products', 'ProductId', 'Views', views); views = {}; } catch (e) { Logger.log('views not written: ' + e); }
    try { changed += addCountsToSheet('Owners', 'StoreSlug', 'Visits', visits); visits = {}; } catch (e) { Logger.log('visits not written: ' + e); }
  } finally {
    sheetLock.releaseLock();
  }
  returnPendingCounts(cache, VIEW_PENDING_KEY, views);
  returnPendingCounts(cache, VISIT_PENDING_KEY, visits);
  return changed;
}

var VISIT_COOLDOWN_SECONDS = 5 * 60;

/** Records one visit for a store, deduped client-side (once per visitor per store) before this is called, plus the same global 5-minute per-store cooldown actionRecordProductViews uses - see that function's comment. */
function actionRecordStoreVisit(body) {
  var slug = String(body.storeSlug || '');
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return ok({});
  var cache = CacheService.getScriptCache();
  var cooldownKey = 'visitcooldown:v1:' + slug;
  if (cache.get(cooldownKey)) return ok({}); // already counted in the last 5 min - skip silently
  try { cache.put(cooldownKey, '1', VISIT_COOLDOWN_SECONDS); } catch (e) { /* best effort */ }
  addPendingCounts(VISIT_PENDING_KEY, [String(slug)]);
  return ok({});
}

/**
 * Cross-store product search, used by the homepage search box and category
 * buttons. Matches on product name/description (case-insensitive substring)
 * and/or exact category, across every active store's active products.
 */
/**
 * Cached like its listStores/listProducts/topProducts/topStores siblings
 * (all read-heavy, all full-table scans otherwise) - this one was originally
 * left out despite being the highest-traffic customer-facing action (every
 * homepage search/category click), which is an oversight rather than a
 * deliberate choice. Keyed per query+category since the query space is
 * unbounded (unlike the fixed keys those siblings use) - CacheService
 * entries just expire on their own TTL, so this doesn't need explicit
 * invalidation any more than the topProducts/topStores keys already don't (same
 * TTL-only staleness tradeoff, 60s to match listProducts). The query portion
 * of the key is capped so a very long q can never produce an invalid
 * CacheService key (250-char limit).
 */
function actionSearchProducts(params) {
  var q = String(params.q || '').trim().toLowerCase();
  var category = String(params.category || '').trim();
  // Listing-type filter: the [All][Products][Rentals][Services] strip.
  var type = String(params.type || '').trim();
  if (LISTING_TYPE_IDS.indexOf(type) === -1) type = '';
  var cacheKey = 'v4:search:' + category + ':' + type + ':' + q.slice(0, 100);

  var results = getCached(cacheKey, 60, function () {
    // THE ONE THAT MATTERS. This builder already reads Owners, Variants,
    // Products and Reviews in full; this adds a single read of the precomputed
    // snapshot for the whole page, not one lookup per product card.
    var badges = sellerBadgeIndex();
    var ownersById = {};
    sheetToObjects(getSheet('Owners'))
      .filter(function (o) { return isStoreBrowsable(o); })
      .forEach(function (o) { ownersById[o.OwnerId] = o; });

    var variants = sheetToObjects(getSheet('Variants')).filter(function (v) { return v.Status === 'active'; });
    var ratings = productRatingIndex();

    var matched = sheetToObjects(getSheet('Products'))
      .filter(function (p) { return p.Status === 'active' && ownersById[p.OwnerId] && !foodListingHidden(ownersById[p.OwnerId], p); })
      .filter(function (p) {
        // Compared against the MAPPED id, so "Food & Groceries" finds the
        // products still stored as the legacy 'pantry'. Matching the raw
        // stored value would have shown only listings saved since the change.
        if (category && categoryIdOf(p.Category) !== category) return false;
        if (type && listingTypeOfRow(p) !== type) return false;
        if (q) {
          var haystack = (String(p.Name) + ' ' + String(p.Description)).toLowerCase();
          if (haystack.indexOf(q) === -1) return false;
        }
        return true;
      });

    var unavailableIds = unavailableProductIdsToday(matched.filter(isBookingRow).map(function (p) { return p.ProductId; }));

    return matched
      .map(function (p) {
        // One malformed product row (bad photos/options/details JSON, a
        // variant that cannot be shaped, a missing field) must not blank an
        // entire all-stores product listing for everyone. Unlike a single
        // store's page, these builders span every store, so one bad row
        // anywhere would take the whole response down. Skip it instead.
        try {
        var owner = ownersById[p.OwnerId];
        var productVariants = variants
          .filter(function (v) { return v.ProductId === p.ProductId; })
          .map(function (v) { return publicVariantFields(v, owner); });
        var product = {
          productId: p.ProductId,
          name: p.Name,
          description: p.Description,
          category: categoryIdOf(p.Category),
      listingType: listingTypeOfRow(p),
          // Options (ProductVariants.gs) - omitted for older listings.
          productType: productTypeOfRow(p) || undefined,
          options: productTypeOfRow(p) === 'options' ? productOptionsOf(p) : undefined,
          imageUrl: p.ImageUrl,
          imageUrl2: p.ImageUrl2,
          // Every photo, cover first (Images.gs productGalleryOf).
          images: productPhotoUrls(p),
          // Category details the seller filled in (ProductDetails.gs).
          details: productDetailsListOf(p),
          storeSlug: owner.StoreSlug,
          storeName: owner.StoreName,
          storePhone: owner.Phone,
          // The homepage and search cards show WHERE a thing is rather than
          // who sells it - in Kiribati that is what decides whether getting it
          // to you is practical at all. storeLocationLabel (helpers.js) turns
          // these two into the village on South Tarawa, the island elsewhere.
          storeIsland: owner.Island,
          storeVillage: owner.Village,
          storeLogoUrl: owner.LogoUrl,
          variants: productVariants,
          // Both columns already exist on Products and are already maintained
          // (Views by recordProductViews). Surfacing them costs nothing extra
          // to read and is what lets the results page offer honest "Most
          // popular" and "Newest" sorting instead of inventing a ranking.
          views: Number(p.Views) || 0,
          createdAt: p.CreatedAt || '',
          // Rating is computed server-side from the Reviews sheet - a seller
          // cannot submit or influence it. null means "no reviews yet", which
          // the UI must show as such rather than as a zero-star product.
          rating: (ratings[p.ProductId] || {}).average != null ? ratings[p.ProductId].average : null,
          reviewCount: (ratings[p.ProductId] || {}).count || 0
        };
        if (isBookingRow(p)) product.available = !unavailableIds[p.ProductId];
        product.storeDeliveryTruck = String(owner.DeliveryTruck) === 'true';
        product.storeDeliveryShip = String(owner.DeliveryShip) === 'true';
        product.storeDeliveryAirCargo = String(owner.DeliveryAirCargo) === 'true';
        product.storeDeliveryPickPay = String(owner.DeliveryPickPay) === 'true';
        product.storeDeliveryTruckCost = deliveryCostOf(owner.DeliveryTruckCost);
        product.storeDeliveryShipCost = deliveryCostOf(owner.DeliveryShipCost);
        product.storeDeliveryAirCargoCost = deliveryCostOf(owner.DeliveryAirCargoCost);
        return attachSellerBadges(product, badges, owner.OwnerId);
        } catch (err) {
          try { Logger.log('actionSearchProducts skipped product ' + (p && p.ProductId) + ': ' + err); } catch (ignored) {}
          return null;
        }
      })
      // Drop any rows the builder above had to skip, so one bad product cannot
      // blank the whole result set.
      .filter(function (p) { return p; })
      .filter(function (p) { return p.variants.length > 0; })
      .sort(byStoreTrust);
  });

  return ok({ products: results });
}

function actionGetStorePublicInfo(params) {
  var slug = params.storeSlug;
  if (!slug) return fail('storeSlug is required');

  // Cache key bumped v1 -> v2 with the payload narrowing below, so a warm
  // entry holding the old wide object can't be served after the deploy.
  var store = getCached(storeInfoCacheKey(slug), 60, function () {
    var owner = getOwnerBySlug(slug);
    if (!isStoreBrowsable(owner)) return null;
    // Added here rather than inside publicStoreFields, which lives in Auth.gs
    // and is shared with the chat window's store lookup - this is a display
    // concern, and Auth.gs stays out of it.
    var info = attachSellerBadges(publicStoreFields(owner), sellerBadgeIndex(), owner.OwnerId);
    // Checkout offers "I need an invoice" only for a store that sends them (Invoices.gs).
    info.invoicesOffered = typeof invSettings === 'function' && invSettings(owner).enabled;
    // Cart, checkout and order received open with the store's cover on phones
    // and tablets (Nov 2026), like the store page; same checks as listProducts.
    info.coverUrl = /^https:\/\//.test(String(owner.CoverUrl || '')) ? String(owner.CoverUrl) : '';
    info.color = /^#[0-9a-f]{6}$/i.test(String(owner.BrandColor || '')) ? String(owner.BrandColor) : '';
    return info;
  });
  if (!store) return fail('Store not found');
  return ok({ store: store });
}

function actionListProducts(params) {
  var slug = params.storeSlug;
  if (!slug) return fail('storeSlug is required');

  var response = getCached(storeProductsCacheKey(slug), 60, function () {
    var owner = getOwnerBySlug(slug);
    if (!isStoreBrowsable(owner)) return null;

    var products = sheetToObjects(getSheet('Products')).filter(function (p) {
      return p.OwnerId === owner.OwnerId && p.Status === 'active' && !foodListingHidden(owner, p);
    });
    var variants = sheetToObjects(getSheet('Variants')).filter(function (v) {
      return v.OwnerId === owner.OwnerId && v.Status === 'active';
    });
    var unavailableIds = unavailableProductIdsToday(products.filter(isBookingRow).map(function (p) { return p.ProductId; }));
    // One Reviews read for the whole store, not one per product.
    var ratings = productRatingIndex();

    var result = products
      .sort(function (a, b) { return (Number(a.SortOrder) || 0) - (Number(b.SortOrder) || 0); })
      .map(function (p) {
        // A single malformed product row (bad photos/options/details JSON, a
        // variant that cannot be shaped) must not take down the whole store
        // page: store.js builds the entire page from this one response, so a
        // throw here blanks the products AND leaves the header, About/More and
        // Follow/Like unwired. Skip the bad row and serve the rest.
        try {
        var productVariants = variants
          .filter(function (v) { return v.ProductId === p.ProductId; })
          .map(function (v) { return publicVariantFields(v, owner); });
        var product = {
          productId: p.ProductId,
          name: p.Name,
          description: p.Description,
          category: categoryIdOf(p.Category),
      listingType: listingTypeOfRow(p),
          // Options (ProductVariants.gs) - omitted for older listings.
          productType: productTypeOfRow(p) || undefined,
          options: productTypeOfRow(p) === 'options' ? productOptionsOf(p) : undefined,
          imageUrl: p.ImageUrl,
          imageUrl2: p.ImageUrl2,
          // Every photo, cover first (Images.gs productGalleryOf).
          images: productPhotoUrls(p),
          // Category details the seller filled in (ProductDetails.gs).
          details: productDetailsListOf(p),
          variants: productVariants,
          rating: (ratings[p.ProductId] || {}).average != null ? ratings[p.ProductId].average : null,
          reviewCount: (ratings[p.ProductId] || {}).count || 0
        };
        if (isBookingRow(p)) product.available = !unavailableIds[p.ProductId];
        return product;
        } catch (err) {
          try { Logger.log('actionListProducts skipped product ' + (p && p.ProductId) + ': ' + err); } catch (ignored) {}
          return null;
        }
      })
      // Drop any row the builder above had to skip, so one bad product cannot
      // blank a whole store page.
      .filter(function (p) { return p; })
      .filter(function (p) { return p.variants.length > 0; });

    // ONCE for the response, not once per product. Every product on this page
    // belongs to the same seller, so repeating their badges down the list would
    // be the same few bytes sent twenty times to say one thing.
    var out = {
      storeName: owner.StoreName,
      storePhone: owner.Phone,
      storeMessenger: owner.Messenger,
      storeWhatsapp: owner.WhatsApp,
      storeLogoUrl: owner.LogoUrl,
      storeIsland: owner.Island,
      storeVillage: owner.Village,
      // A closed store is still browsable; the UI needs to say so and block
      // ordering rather than pretend it is open.
      storeOpen: isStoreOpenForBusiness(owner),
      // The phone/tablet profile header (Nov 2026): cover photo, the seller's
      // own words, and the colour the cover falls back to. All optional.
      storeCoverUrl: /^https:\/\//.test(String(owner.CoverUrl || '')) ? String(owner.CoverUrl) : '',
      storeBio: storeBioOf(owner),
      storeColor: /^#[0-9a-f]{6}$/i.test(String(owner.BrandColor || '')) ? String(owner.BrandColor) : '',
      products: result
    };
    attachSellerBadges(out, sellerBadgeIndex(), owner.OwnerId);
    out.storeDeliveryTruck = String(owner.DeliveryTruck) === 'true';
    out.storeDeliveryShip = String(owner.DeliveryShip) === 'true';
    out.storeDeliveryAirCargo = String(owner.DeliveryAirCargo) === 'true';
    out.storeDeliveryPickPay = String(owner.DeliveryPickPay) === 'true';
    out.storeDeliveryTruckCost = deliveryCostOf(owner.DeliveryTruckCost);
    out.storeDeliveryShipCost = deliveryCostOf(owner.DeliveryShipCost);
    out.storeDeliveryAirCargoCost = deliveryCostOf(owner.DeliveryAirCargoCost);
    out.storePaymentOptions = paymentOptionsOf(owner).labels;
    return out;
  });

  if (!response) return fail('Store not found');
  return ok(response);
}

/**
 * One product and its store's details, for product.html (Nov 2026). Read from
 * the same cached store list as listProducts - no extra sheet read - but only
 * this product goes back over the connection, not every product in the store.
 * Same shape as listProducts; products is [] when it is not (or no longer)
 * listed, and the page says so.
 */
function actionGetProduct(params) {
  params = params || {};
  var productId = String(params.productId || '');
  if (!productId) return fail('productId is required');
  var res = actionListProducts({ storeSlug: params.storeSlug });
  if (!res.ok) return res;
  return Object.assign({}, res, {
    products: (res.products || []).filter(function (p) { return p.productId === productId; })
  });
}

/**
 * Paginated via body.limit/offset (same shape as actionGetVendorConversations
 * and actionListStores) - see docs/production-readiness-report.md Finding
 * 10. Sheet row order is stable (appendRowFromObject only ever appends, rows
 * are never reordered), so slicing before mapping is a safe, deterministic
 * page boundary across repeated calls.
 */
function actionListOwnerProducts(owner, body) {
  body = body || {};
  var allProducts = sheetToObjects(getSheet('Products')).filter(function (p) { return p.OwnerId === owner.OwnerId; });
  var variants = sheetToObjects(getSheet('Variants')).filter(function (v) { return v.OwnerId === owner.OwnerId; });

  var limit = clampPageSize(body.limit, DEFAULT_LIST_PAGE_SIZE, MAX_LIST_PAGE_SIZE);
  var offset = Math.max(0, Number(body.offset) || 0);
  var products = allProducts.slice(offset, offset + limit);
  // Listing checks: a held or flagged listing carries its latest case, so the
  // seller sees why it is not live and what to do (no admin-only notes).
  var cases = products.some(function (p) { return !!p.ReviewId; }) ? latestCaseByProduct(owner.OwnerId) : {};

  var result = products.map(function (p) {
    var productVariants = variants
      .filter(function (v) { return v.ProductId === p.ProductId && v.Status !== 'deleted'; })
      .map(function (v) {
        return { variantId: v.VariantId, label: v.Label, price: Number(v.Price), sku: v.SKU, stockQty: v.StockQty, status: v.Status,
          values: variantValuesOf(v), images: variantImagesOf(v).map(function (i) { return { id: i.id, url: i.url }; }),
          tiers: priceTiersOf(v), minQty: minOrderQtyOf(v) };
      });
    return {
      productId: p.ProductId,
      name: p.Name,
      description: p.Description,
      category: categoryIdOf(p.Category),
      listingType: listingTypeOfRow(p),
      imageUrl: p.ImageUrl,
      imageUrl2: p.ImageUrl2,
      // The photo gallery with ids, so the form can reorder, replace and remove.
      images: productGalleryOf(p).map(function (i) { return { id: i.id, url: i.url }; }),
      details: productDetailsMapOf(p),
      status: p.Status,
      subcategoryId: String(p.SubcategoryId || ''),
      productType: productTypeOfRow(p),
      options: productOptionsOf(p),
      requestedStatus: String(p.RequestedStatus || ''),
      review: cases[p.ProductId] || null,
      // Food & Groceries not shown to shoppers for this store (Admin.gs
      // foodListingHidden) - the Products page says so.
      foodHidden: foodListingHidden(owner, p),
      sortOrder: p.SortOrder,
      variants: productVariants
    };
  });

  // bulkPricing tells the form whether to offer bulk prices at all.
  return ok({ products: result, total: allProducts.length, hasMore: offset + limit < allProducts.length, bulkPricing: bulkPricingOn(owner),
    photoMax: productImagesMax() });
}

function actionCreateOrUpdateProduct(owner, body) {
  var name = String(body.name || '').trim();
  if (!name) return fail('Product name is required');
  var nameErr = capLength(name, 150, 'Product name');
  if (nameErr) return nameErr;
  var descErr = capLength(body.description, 2000, 'Product description');
  if (descErr) return descErr;
  var categoryErr = capLength(body.category, 50, 'Category') || capLength(body.subcategoryId, 60, 'Subcategory') ||
    capLength(body.sellerNote, 500, 'Note for the reviewer');
  if (categoryErr) return categoryErr;
  // Category details (ProductDetails.gs): known keys, short values. Absent =
  // leave what is stored; {} clears them.
  var detailsIn = body.details === undefined ? null : cleanProductDetails(body.details);
  if (detailsIn && detailsIn.error) return fail(detailsIn.error);

  // Validated against the register rather than trusted (listing checks,
  // ListingRules.gs): an unknown id is refused instead of quietly becoming
  // 'other'. An older cached form may still send a legacy value - that is
  // mapped, exactly as categoryIdOf maps it on read.
  var rawCategory = String(body.category == null ? '' : body.category).trim();
  var category = CATEGORY_IDS.indexOf(rawCategory) !== -1 ? rawCategory
    : (rawCategory && Object.prototype.hasOwnProperty.call(LEGACY_CATEGORY_MAP, rawCategory) ? LEGACY_CATEGORY_MAP[rawCategory] : rawCategory);
  var subcategoryId = String(body.subcategoryId == null ? '' : body.subcategoryId).trim();
  var listingType = String(body.listingType || '').trim();
  if (LISTING_TYPE_IDS.indexOf(listingType) === -1) {
    // No type sent - an older client, or an edit of a row that predates the
    // field. Recover it from what the row already said rather than defaulting
    // to 'product', which would silently turn a rental into a cart item.
    listingType = listingTypeOfRow({ ListingType: '', Category: body.category });
  }

  // Food & Groceries (owner decisions): not for retailers on South Tarawa
  // (canListFood). A listing already filed there can still be edited - it is
  // just hidden from shoppers (foodListingHidden) - but nothing new is filed.
  if (category === 'food' && !canListFood(owner)) {
    var prior = body.productId ? findRowById(getSheet('Products'), 'ProductId', body.productId) : null;
    var alreadyFood = !!(prior && prior.OwnerId === owner.OwnerId && categoryIdOf(prior.Category) === 'food');
    if (!alreadyFood) return fail(FOOD_CLOSED_MESSAGE + ' Please choose another category.');
  }

  // Listing checks (ListingReview.gs). Run before anything is written: a
  // listing whose name, description and category disagree is either refused
  // with an explanation (nothing saved), or - if the seller asks for a review -
  // saved but held out of sight until an admin decides.
  var priorRow = body.productId ? findRowById(getSheet('Products'), 'ProductId', body.productId) : null;
  if (body.productId && (!priorRow || priorRow.OwnerId !== owner.OwnerId)) return fail('Product not found');
  // 'Other' is no longer offered (owner-products.js); only a listing already there keeps it.
  if (category === 'other' && !(priorRow && categoryIdOf(priorRow.Category) === 'other')) return fail('Please choose a category from the list.');
  var listingInput = {
    name: name, description: String(body.description || ''), categoryId: category, subcategoryId: subcategoryId, listingType: listingType,
    // Details the seller filled in answer the listing checks' "add the
    // weight / size" tips the same way the older attributes field did.
    attributes: cleanListingAttributes(listingAttributesFromDetails(detailsIn ? detailsIn.details : {}, body.attributes)),
    optionLabels: body.productType === 'options' && Array.isArray(body.options)
      ? [].concat.apply([], body.options.map(function (o) { return (o && Array.isArray(o.values) ? o.values : []).map(function (v) { return String((v && v.label) || '').slice(0, 60); }); }))
      : (Array.isArray(body.variants) ? body.variants : []).map(function (v) { return String((v && v.label) || '').slice(0, 100); })
  };
  var gate = listingSaveGate(owner, body, priorRow, listingInput);
  if (gate.stop) return gate.stop;

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    // A retried Save (same requestId) gets the first answer back - never a
    // second product.
    var saved = idempotentResult('product:' + owner.OwnerId, body.requestId, function () {
      return saveProductLocked(owner, body, name, category, subcategoryId, listingType, gate, listingInput, detailsIn ? detailsIn.details : null);
    });
    // Mwakete POS tills re-read a product whose name, prices or barcodes changed (PosSync.gs).
    if (saved && saved.ok && !saved.replayed && typeof posEmitCatalogChange === 'function') {
      posEmitCatalogChange(owner.OwnerId, (saved.product && (saved.product.productId || saved.product.ProductId)) || saved.productId || body.productId || '');
    }
    return saved;
  } finally {
    lock.releaseLock();
  }
}

/** Seller-chosen visibility: only active or hidden are theirs to set. */
function sellerStatusOf(body, existing) {
  var asked = String(body.status || '');
  if (asked === 'active' || asked === 'hidden') return asked;
  if (!existing) return 'active';
  if (String(existing.Status) === 'review') return existing.RequestedStatus === 'hidden' ? 'hidden' : 'active';
  return existing.Status || 'active';
}

/** The write half of actionCreateOrUpdateProduct. Caller holds the script lock. */
function saveProductLocked(owner, body, name, category, subcategoryId, listingType, gate, listingInput, details) {
  {
    var productsSheet = getSheet('Products');
    var variantsSheet = getSheet('Variants');
    ensureInventoryColumns(variantsSheet);
    var isUpdate = !!body.productId;
    var now = nowIso();
    var productId;
    var held = gate.mode === 'hold';
    var wasHeld = false, hadCase = false;
    ['SubcategoryId', 'RequestedStatus', 'ReviewId', 'ReviewApprovedFingerprint'].forEach(function (h) { ensureColumn(productsSheet, h); });
    if (details) ensureColumn(productsSheet, 'AttributesJson');

    // Stock can't be set below what open orders already hold (Inventory.gs).
    // Checked before anything is written, so a refused save changes nothing.
    var allVariantRows = sheetToObjects(variantsSheet);
    var reservedErr = stockBelowReservedError(owner, body.variants, allVariantRows);
    if (reservedErr) return fail(reservedErr);
    var stockMoves = [];

    // Single products and products with options (ProductVariants.gs) are
    // validated in full here, before the product row is touched - a refused
    // save writes nothing. null = an older "list of varieties", handled below.
    var priorProductRow = isUpdate ? findRowById(productsSheet, 'ProductId', body.productId) : null;
    var variantPlan = prepareVariantSave(owner, body, priorProductRow,
      isUpdate ? allVariantRows.filter(function (v) { return v.ProductId === body.productId; }) : []);
    if (variantPlan && variantPlan.error) {
      var refused = fail(variantPlan.error);
      if (variantPlan.field) refused.field = variantPlan.field;
      if (variantPlan.index !== undefined) refused.variantIndex = variantPlan.index;
      return refused;
    }

    if (isUpdate) {
      var existing = findRowById(productsSheet, 'ProductId', body.productId);
      if (!existing || existing.OwnerId !== owner.OwnerId) return fail('Product not found');
      productId = existing.ProductId;
      wasHeld = String(existing.Status) === 'review';
      hadCase = !!existing.ReviewId;
      ensureColumn(productsSheet, 'ListingType');
      updateRowFromObject(productsSheet, existing.__row, {
        Name: name,
        Description: body.description || '',
        Category: category,
        SubcategoryId: subcategoryId,
        ListingType: listingType,
        // Photos are not set here: only the photo actions (Images.gs) change
        // them, so a browser can never name a stored file id (see
        // actionUploadProductPhoto). imageUrl2: '' from an older form still
        // removes the second photo, through the gallery.
        Status: held ? 'review' : sellerStatusOf(body, existing),
        RequestedStatus: held ? sellerStatusOf(body, existing) : '',
        SortOrder: body.sortOrder !== undefined ? body.sortOrder : existing.SortOrder,
        AttributesJson: details ? JSON.stringify(details) : existing.AttributesJson,
        UpdatedAt: now
      });
      if (body.imageUrl2 === '') {
        var gallery = productGalleryOf(existing);
        if (gallery.length > 1) {
          var droppedPhoto = gallery.splice(1, 1);
          ensureColumn(productsSheet, 'ImagesJson');
          updateRowFromObject(productsSheet, existing.__row, productGalleryFields(gallery));
          deleteProductPhotoFiles(droppedPhoto, productId);
        }
      }
    } else {
      productId = newId('prod');
      ensureColumn(productsSheet, 'ListingType');
      appendRowFromObject(productsSheet, {
        ProductId: productId,
        OwnerId: owner.OwnerId,
        StoreSlug: owner.StoreSlug,
        Name: name,
        Description: body.description || '',
        Category: category,
        SubcategoryId: subcategoryId,
        ListingType: listingType,
        // Photos are added afterwards with uploadProductPhoto (Images.gs).
        ImageUrl: '',
        ImageFileId: '',
        ImageUrl2: '',
        ImageFileId2: '',
        Status: held ? 'review' : sellerStatusOf(body, null),
        RequestedStatus: held ? sellerStatusOf(body, null) : '',
        SortOrder: body.sortOrder || 0,
        AttributesJson: details ? JSON.stringify(details) : '',
        CreatedAt: now,
        UpdatedAt: now
      });
    }

    var savedVariants = null;
    if (variantPlan) {
      var applied = applyVariantSave(owner, productId, variantPlan, variantsSheet, productsSheet);
      stockMoves = applied.stockMoves;
      savedVariants = applied.variants;
    } else if (priorProductRow && productTypeOfRow(priorProductRow)) {
      // Switched back to a plain list of varieties.
      updateRowFromObject(productsSheet, findRowById(productsSheet, 'ProductId', productId).__row, { ProductType: '', OptionsJson: '' });
    }

    var incoming = variantPlan ? [] : (Array.isArray(body.variants) ? body.variants : []);
    var existingVariants = variantPlan ? [] : sheetToObjects(variantsSheet).filter(function (v) { return v.ProductId === productId; });
    var keptVariantIds = {};

    incoming.forEach(function (v) {
      var label = String(v.label || '').trim();
      var price = Number(v.price);
      // price <= 0 (not just < 0) - a free/zero-price row is never a deliberate
      // listing, it is an empty or mistyped field slipping through.
      if (!label || isNaN(price) || price <= 0) return;

      // Blank/missing means "not tracked" (unlimited) - stockQtyOf below turns
      // anything else that isn't a non-negative whole number into that same
      // blank state, rather than writing garbage into the sheet. 0 is a valid,
      // deliberate "sold out" value, so it must survive this - the previous
      // `v.stockQty || ''` fallback silently turned a real 0 back into blank
      // (unlimited) because 0 is falsy in JS.
      var stockQty = stockQtyOf(v.stockQty);

      if (v.variantId) {
        var match = existingVariants.filter(function (e) { return e.VariantId === v.variantId; })[0];
        if (match && match.OwnerId === owner.OwnerId) {
          keptVariantIds[v.variantId] = true;
          var newStock = v.stockQty !== undefined ? stockQty : match.StockQty;
          updateRowFromObject(variantsSheet, match.__row, {
            Label: label,
            Price: price,
            SKU: v.sku || '',
            StockQty: newStock,
            Status: 'active'
          });
          var move = productFormStockMove(match, newStock, owner.OwnerId);
          if (move) stockMoves.push(move);
        }
      } else {
        var newVariantId = newId('var');
        keptVariantIds[newVariantId] = true;
        appendRowFromObject(variantsSheet, {
          VariantId: newVariantId,
          ProductId: productId,
          OwnerId: owner.OwnerId,
          Label: label,
          Price: price,
          SKU: v.sku || '',
          StockQty: stockQty,
          Status: 'active'
        });
        if (stockQty !== '') {
          stockMoves.push({ OwnerId: owner.OwnerId, ProductId: productId, VariantId: newVariantId, Quantity: stockQty,
            MovementType: 'INITIAL_STOCK', PreviousStock: 0, NewStock: stockQty, PreviousReserved: 0, NewReserved: 0,
            Source: 'product form', UserId: owner.OwnerId, Notes: 'New variety: ' + label });
        }
      }
    });

    existingVariants.forEach(function (ev) {
      if (!keptVariantIds[ev.VariantId]) {
        updateRowFromObject(variantsSheet, ev.__row, { Status: 'deleted' });
      }
    });

    recordStockMovements(stockMoves);

    var validation = gate.validation;
    var reviewId = '';
    if (gate.mode === 'hold' || gate.mode === 'warn') {
      reviewId = upsertListingCase(owner, productId, listingInput, validation,
        { disputed: gate.mode === 'hold', sellerNote: body.sellerNote, requestId: body.requestId });
      var saved = findRowById(productsSheet, 'ProductId', productId);
      if (saved) updateRowFromObject(productsSheet, saved.__row, { ReviewId: reviewId });
    } else if (wasHeld || hadCase) {
      // Fixed by the seller: whatever case was open on it is closed.
      closeListingCaseAsCorrected(owner, productId, body.requestId);
    }
    if (gate.clearedByAdmin) {
      appendAudit({ actorId: owner.OwnerId, actorRole: 'seller', action: 'SAVED_UNDER_ADMIN_CLEARANCE', entityType: 'product', entityId: productId, requestId: body.requestId });
    }

    invalidateCache([storeProductsCacheKey(owner.StoreSlug)]);
    return ok({
      productId: productId,
      // For a product with options: which VariantId each combination got, so
      // the form can upload photos chosen before the first save.
      variants: savedVariants || undefined,
      held: gate.mode === 'hold',
      reviewId: reviewId,
      // Tips (recommended details) and any warning the seller saved past.
      notes: validation.issues.filter(function (i) { return !i.blocking; }).map(function (i) { return { severity: i.severity, message: i.message }; })
    });
  }
}

function actionDeleteProduct(owner, body) {
  var sheet = getSheet('Products');
  var existing = findRowById(sheet, 'ProductId', body.productId);
  if (!existing || existing.OwnerId !== owner.OwnerId) return fail('Product not found');
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    updateRowFromObject(sheet, existing.__row, { Status: 'archived', UpdatedAt: nowIso() });
    if (typeof posEmitCatalogChange === 'function') posEmitCatalogChange(owner.OwnerId, existing.ProductId);
  } finally {
    lock.releaseLock();
  }
  invalidateCache([storeProductsCacheKey(owner.StoreSlug)]);
  return ok({});
}

/**
 * publicOwnerFields (Auth.gs) describes the owner's own ACCOUNT - ownerId,
 * email, status, twoFAEnabled, isAdmin - so it belongs only behind a bearer
 * token. The public actions (actionGetStorePublicInfo, the store object in
 * actionCreateOrder's response) use publicStoreFields instead. idLicenseUrl is
 * narrower still: it is added here, directly on this PROTECTED action's
 * response, so only the owner viewing their own profile ever sees it.
 */
function actionGetOwnerProfile(owner) {
  var fields = publicOwnerFields(owner);
  fields.idLicenseUrl = owner.IdLicenseUrl || '';
  return ok({ owner: fields });
}

var STORE_BIO_MAX = 300;

function actionUpdateOwnerProfile(owner, body) {
  var sheet = getSheet('Owners');
  // WhatsApp is new. Created past the last header so no existing column moves
  // and no data row is touched - Owners is not in REQUIRED_TABS, so setupSheets
  // must never rewrite its header row. Without this the write would be silently
  // DROPPED: updateRowFromObject matches by header name.
  ensureColumn(sheet, 'WhatsApp');
  // Same additive treatment for the auth-code channel. Appended past the last
  // header, so nothing moves and no vendor row is touched.
  ensureColumn(sheet, 'AuthChannel');
  var update = {};

  if (body.storeName !== undefined) {
    // Also catches a store whose older name is longer than the limit: the next
    // Settings save must shorten it (nothing in the sheet is changed until then).
    var storeNameErr = storeNameTooLong(body.storeName);
    if (storeNameErr) return storeNameErr;
    update.StoreName = body.storeName;
    // When the name really changed, stamp it so the POS can tell whose change is newer (StoreBrandSync.gs).
    if (String(body.storeName == null ? '' : body.storeName).trim() !== String(owner.StoreName || '').trim()) {
      ensureColumn(sheet, 'NameUpdatedAt');
      update.NameUpdatedAt = Date.now();
    }
  }
  if (body.phone !== undefined) {
    var phoneErr = capLength(body.phone, 30, 'Phone number');
    if (phoneErr) return phoneErr;
    update.Phone = body.phone;
  }
  if (body.messenger !== undefined) {
    var messengerErr = capLength(body.messenger, 200, 'Facebook Messenger');
    if (messengerErr) return messengerErr;
    // Same normalizer as registration, so a later edit lands in the same shape.
    // Blank is allowed HERE and refused there: every store that registered
    // before this field was required has none, and must still be able to save
    // its phone, its logo and its payment details. A vendor clearing the box
    // on purpose is also a thing they are entitled to do.
    update.Messenger = messengerStoredValue(body.messenger);
  }
  if (body.authChannel !== undefined) {
    // Allowlisted, not length-capped: this value is read back as a switch, so
    // anything outside the two known channels must not reach the sheet.
    var channel = String(body.authChannel || '').toLowerCase();
    if (channel !== 'email' && channel !== 'sms') return fail('Choose email or SMS for your login codes');
    update.AuthChannel = channel;
  }
  if (body.whatsapp !== undefined) {
    var whatsappErr = capLength(body.whatsapp, 30, 'WhatsApp number');
    if (whatsappErr) return whatsappErr;
    update.WhatsApp = body.whatsapp;
  }
  if (body.storeBio !== undefined) {
    // "About your store" on the store page (Nov 2026). Plain text, shown escaped.
    var bio = String(body.storeBio || '').replace(/\r\n?/g, '\n').trim();
    var bioErr = capLength(bio, STORE_BIO_MAX, 'About your store');
    if (bioErr) return bioErr;
    ensureColumn(sheet, 'StoreBio');
    update.StoreBio = bio;
  }
  if (body.island !== undefined) {
    var islandErr = capLength(body.island, 100, 'Island');
    if (islandErr) return islandErr;
    update.Island = body.island;
  }
  if (body.village !== undefined) {
    var villageErr = capLength(body.village, 100, 'Village');
    if (villageErr) return villageErr;
    update.Village = body.village;
  }

  if (body.paymentMethods !== undefined) {
    if (!Array.isArray(body.paymentMethods)) return fail('Choose your payment options');
    ensureColumn(sheet, 'PaymentMethods');
    update.PaymentMethods = paymentMethodIds(body.paymentMethods).join(',');
  }
  if (body.paymentOther !== undefined) {
    var payOtherErr = paymentOtherError(body.paymentOther);
    if (payOtherErr) return fail(payOtherErr);
    ensureColumn(sheet, 'PaymentOther');
    update.PaymentOther = String(body.paymentOther || '').trim();
  }

  if (body.deliveryTruck !== undefined) update.DeliveryTruck = body.deliveryTruck ? 'true' : 'false';
  if (body.deliveryShip !== undefined) update.DeliveryShip = body.deliveryShip ? 'true' : 'false';
  if (body.deliveryAirCargo !== undefined) update.DeliveryAirCargo = body.deliveryAirCargo ? 'true' : 'false';
  if (body.deliveryPickPay !== undefined) update.DeliveryPickPay = body.deliveryPickPay ? 'true' : 'false';

  var costFieldMap = { deliveryTruckCost: 'DeliveryTruckCost', deliveryShipCost: 'DeliveryShipCost', deliveryAirCargoCost: 'DeliveryAirCargoCost' };
  Object.keys(costFieldMap).forEach(function (k) {
    if (body[k] === undefined) return;
    // null / '' mean "fee to be negotiated" and are stored BLANK, which every
    // read path already treats as negotiated (publicOwnerFields maps a blank
    // cell to null). Number('') is 0, so this has to be checked before the
    // numeric conversion or a negotiated fee would silently become free.
    if (body[k] === null || body[k] === '') {
      update[costFieldMap[k]] = '';
      return;
    }
    var cost = Number(body[k]);
    update[costFieldMap[k]] = isNaN(cost) || cost < 0 ? '' : cost;
  });

  // THE CONTACT EMAIL IS NOT SETTABLE HERE, deliberately.
  //
  // It used to be: validated for format and uniqueness, then written straight
  // in. But that address is where customer orders are sent, where password
  // reset codes go and where login 2FA codes go - so a live session alone
  // could repoint all three in one Save, and anyone who got into a session
  // once could make it permanent and lock the real owner out.
  //
  // It now has its own two-step path that asks for the password, sends a code
  // to the new address and warns the old one: actionRequestEmailChange /
  // actionConfirmEmailChange in Auth.gs. A body.email sent here is ignored
  // rather than refused, so an older cached build's Save keeps working on
  // every OTHER field instead of failing whole.
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var row = findRowById(sheet, 'OwnerId', owner.OwnerId);
    if (!row) return fail('Store account not found');

    updateRowFromObject(sheet, row.__row, update);
    invalidateCache(storeCacheKeys(owner.StoreSlug));
    return ok({ owner: publicOwnerFields(findRowById(sheet, 'OwnerId', owner.OwnerId)) });
  } finally {
    lock.releaseLock();
  }
}
