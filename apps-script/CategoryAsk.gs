/**
 * The place of a product that comes from a till or an import (owner, 1 Jan 2027).
 *
 * SUBCATEGORY  Added when none came with it and the name is clear; within the
 *              category it has. Never changed once there is one.
 * CATEGORY     A product from a till under a category its name clearly does not
 *              fit (the listing checks would refuse it there) is put where it
 *              belongs. In doubt the shop's category stays.
 * THE QUESTION Either way the till asks the shop whether to change it there too.
 *              "Keep mine" is asked again after 1 day, 3 days and 1 week, then
 *              never; online the corrected category stays. Kept on the product
 *              (column CategoryAsk), so one answer counts for all tills.
 *
 * CategoryAsk: { from, to, moved, no, nextAt }
 *   from/to  the shop's category and the better one (ids)
 *   moved    true: the listing already stands under `to`
 *   no       how often "Keep mine" was said (4 = never ask again)
 *   nextAt   not before this time (ms)
 *
 * Tills get it with the stock round and answer in the next one (PosStockSync.gs).
 */
var CATEGORY_ASK_DAYS = [1, 3, 7];
var CATEGORY_ASK_DONE = 4;
var CATEGORY_ASK_MAX_ANSWERS = 200;
var SUBCATEGORY_FILL_PROP = 'SUBCATEGORIES_FILLED';
var SUBCATEGORY_FILL_BATCH = 300;

/** A till marks what it publishes with its request id (every version of the till does). */
function isFromTill(body) { return /^pospub-/.test(String((body && body.requestId) || '')); }
function isTillRepair(body) { return /^posfix-/.test(String((body && body.requestId) || '')); }

/** The shop's products in the shape CategorySuggest reads. */
function filedProductsOf(ownerId, rows) {
  return (rows || sheetToObjects(getSheet('Products'))).filter(function (p) { return p.OwnerId === ownerId && p.Status !== 'deleted'; })
    .map(function (p) { return { name: p.Name, category: categoryIdOf(p.Category), subcategoryId: String(p.SubcategoryId || '') }; });
}

/** A subcategory for this name within its category, or '' when unclear. */
function subcategoryFor(name, category, filed, register) {
  var id = CategorySuggest.inCategory(name, category, filed);
  var row = id ? register.byId[id] : null;
  return row && row.active && row.parentId === category ? id : '';
}

/**
 * Where a product from a till goes: { category, subcategoryId, ask }.
 * ask is null when the shop's category is fine.
 */
function placeFromTill(name, description, category, filed, register) {
  var keep = { category: category, subcategoryId: subcategoryFor(name, category, filed, register), ask: null };
  if (!register.byId[category]) return keep;                 // refused by the checks, with their own words
  var better = CategorySuggest.suggest(name, { type: 'product', allowed: function (c) {
    var row = register.byId[c];
    return !!(row && row.active && row.types.indexOf('product') !== -1);
  } }).category;
  if (!better || better === category) return keep;
  // A word of the name fits the shop's category, or the checks know a reason for it: theirs is as good.
  if (CategorySuggest.fromWords(name, function (c) { return c === category; }).category) return keep;
  if (listingMatches(register, name).some(function (h) { return !h.aside && listingRowFits(register, h.rowId, category, ''); })) return keep;
  var at = function (c) { return validateListing({ name: name, description: description, categoryId: c, listingType: 'product' }, register); };
  var here = at(category);
  var clear = here.issues.some(function (i) { return i.code === 'CATEGORY_NAME_MISMATCH' && i.blocking; }) && !at(better).blocked;
  var ask = { from: category, to: better, moved: clear, no: 0, nextAt: 0 };
  return clear ? { category: better, subcategoryId: subcategoryFor(name, better, filed, register), ask: ask } : { category: category, subcategoryId: keep.subcategoryId, ask: ask };
}

function categoryAskOf(p) {
  var a = parseJsonSafe(p && p.CategoryAsk, null);
  return a && a.from && a.to ? a : null;
}

function saveCategoryAsk(productId, ask) {
  var sheet = getSheet('Products');
  ensureColumn(sheet, 'CategoryAsk');
  var row = findRowById(sheet, 'ProductId', productId);
  if (row) updateRowFromObject(sheet, row.__row, { CategoryAsk: ask ? JSON.stringify(ask) : '' });
}

/** What a till gets to know, or undefined. Names are its own business. */
function categoryAskForTill(p) {
  var a = categoryAskOf(p);
  return a ? { from: a.from, to: a.to, moved: !!a.moved, no: Number(a.no) || 0, nextAt: Number(a.nextAt) || 0 } : undefined;
}

/** From a till's payload: [{ productId, answer: 'change' | 'keep' }]. Anything else is left out. */
function categoryAnswersOf(list) {
  return (Array.isArray(list) ? list : []).slice(0, CATEGORY_ASK_MAX_ANSWERS).map(function (x) {
    return { productId: String((x && x.productId) || '').slice(0, 80), answer: String((x && x.answer) || '') };
  }).filter(function (x) { return x.productId && (x.answer === 'change' || x.answer === 'keep'); });
}

/** Applies a shop's answers. The caller holds the lock. A "keep" before its time is a repeat and counts once. */
function applyCategoryAnswers(owner, answers) {
  if (!answers.length) return;
  var sheet = getSheet('Products');
  ensureColumn(sheet, 'CategoryAsk');
  ensureColumn(sheet, 'SubcategoryId');
  var rows = sheetToObjects(sheet);
  var moved = false, register = null;
  answers.forEach(function (x) {
    var p = rows.filter(function (r) { return r.ProductId === x.productId && r.OwnerId === owner.OwnerId; })[0];
    var ask = categoryAskOf(p);
    if (!ask) return;
    if (x.answer === 'keep') {
      if (ask.no >= CATEGORY_ASK_DONE || Date.now() < (Number(ask.nextAt) || 0)) return;
      ask.no = (Number(ask.no) || 0) + 1;
      var days = CATEGORY_ASK_DAYS[ask.no - 1];
      ask.nextAt = days ? Date.now() + days * 86400000 : 0;
      p.CategoryAsk = JSON.stringify(ask);
      updateRowFromObject(sheet, p.__row, { CategoryAsk: p.CategoryAsk });
    } else {
      var set = { CategoryAsk: '' };
      if (!ask.moved && categoryIdOf(p.Category) === ask.from) {
        register = register || getListingRegister();
        set.Category = ask.to;
        set.SubcategoryId = subcategoryFor(p.Name, ask.to, filedProductsOf(owner.OwnerId, rows), register);
        set.UpdatedAt = nowIso();
        moved = true;
      }
      p.CategoryAsk = '';
      updateRowFromObject(sheet, p.__row, set);
    }
    appendAudit({ actorId: owner.OwnerId, actorRole: 'seller', action: x.answer === 'keep' ? 'TILL_CATEGORY_KEPT' : 'TILL_CATEGORY_CHANGED', entityType: 'product', entityId: p.ProductId,
      previous: { category: ask.from }, next: { category: ask.to, no: ask.no } });
  });
  if (moved) invalidateCache(storeCacheKeys(owner.StoreSlug));
}

/**
 * Once: products that are already online and have no subcategory get one where
 * the name is clear. Nothing else of them changes. Each is in Audit_Log
 * (SUBCATEGORY_FILLED). Runs when a seller opens the Products page, a batch at
 * a time; once all are done it never runs again.
 */
function fillSubcategoriesOnce() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(SUBCATEGORY_FILL_PROP)) return { done: true, filled: 0 };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { done: false, filled: 0 };
  try {
    if (props.getProperty(SUBCATEGORY_FILL_PROP)) return { done: true, filled: 0 };
    var sheet = getSheet('Products');
    ensureColumn(sheet, 'SubcategoryId');
    var rows = sheetToObjects(sheet), register = getListingRegister(), filled = 0, more = false, slugs = {}, filed = {};
    rows.forEach(function (p) {
      if (more || p.Status === 'deleted' || p.SubcategoryId || isServiceListing(p)) return;
      var category = categoryIdOf(p.Category);
      filed[p.OwnerId] = filed[p.OwnerId] || filedProductsOf(p.OwnerId, rows);
      var sub = subcategoryFor(p.Name, category, filed[p.OwnerId], register);
      if (!sub) return;
      if (filled >= SUBCATEGORY_FILL_BATCH) { more = true; return; }
      updateRowFromObject(sheet, p.__row, { SubcategoryId: sub });
      appendAudit({ actorId: 'setup', actorRole: 'system', action: 'SUBCATEGORY_FILLED', entityType: 'product', entityId: p.ProductId, previous: { category: category }, next: { subcategoryId: sub, name: String(p.Name).slice(0, 60) } });
      slugs[p.StoreSlug] = true;
      filled++;
    });
    Object.keys(slugs).forEach(function (s) { invalidateCache(storeCacheKeys(s)); });
    if (!more) props.setProperty(SUBCATEGORY_FILL_PROP, nowIso());
    return { done: !more, filled: filled };
  } finally {
    lock.releaseLock();
  }
}
