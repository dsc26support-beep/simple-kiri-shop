function formatMoney(amount) {
  return APP_CONFIG.CURRENCY_CODE + ' ' + Number(amount || 0).toFixed(2);
}

/**
 * The price label on a product card, from its variants' prices. A range
 * repeats neither the currency symbol nor spaces around the dash
 * ("AUD 10.02-14.32", not "AUD 10.02 – AUD 14.32") - the spaced form ran the full
 * width of a half-width grid card with no slack, and wrapped onto a second
 * line as soon as the numbers grew past two digits.
 */
// Store names are capped at 22 characters (owner's call, Oct 2026; enforced by
// the backend, Utils.gs STORE_NAME_MAX). Older, longer names are shown cut with
// an ellipsis until the store shortens them.
const STORE_NAME_MAX = 22;

function shortStoreName(name) {
  const chars = Array.from(String(name == null ? '' : name).trim());
  return chars.length > STORE_NAME_MAX ? chars.slice(0, STORE_NAME_MAX).join('').trimEnd() + '…' : chars.join('');
}

/**
 * The store-name field on Create Store and Settings: stops at 22 characters
 * and shows "n/22" under it - red, with a note, if an older name is longer.
 */
function attachStoreNameCounter(input) {
  if (!input || input.dataset.nameCounter) return;
  input.dataset.nameCounter = '1';
  input.setAttribute('maxlength', String(STORE_NAME_MAX));
  input.setAttribute('aria-describedby', (input.getAttribute('aria-describedby') || '') + ' ' + input.id + '-count');
  const out = document.createElement('p');
  out.id = input.id + '-count';
  out.className = 'helper-text store-name-count';
  out.setAttribute('aria-live', 'polite');
  input.insertAdjacentElement('afterend', out);
  const update = () => {
    const n = Array.from(input.value.trim()).length;
    out.textContent = n > STORE_NAME_MAX
      ? `${n}/${STORE_NAME_MAX} - please shorten your store name to ${STORE_NAME_MAX} characters.`
      : `${n}/${STORE_NAME_MAX}`;
    out.classList.toggle('is-over', n > STORE_NAME_MAX);
  };
  input.addEventListener('input', update);
  update();
  return update;
}

function formatPriceLabel(variants) {
  const prices = (variants || []).map((v) => v.price);
  if (prices.length === 0) return '';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatMoney(min) : `${formatMoney(min)}-${Number(max).toFixed(2)}`;
}

/**
 * Caps an Add to Cart quantity against a variant's tracked stock (null means
 * untracked/unlimited, so nothing to cap), accounting for how much of that
 * variant is already sitting in the cart - Cart.addItem sums into the
 * existing line rather than replacing it. Returns the quantity to actually
 * add, or null (after alerting) if none can be added at all. This is a UX
 * convenience only - the real, authoritative check happens server-side in
 * actionCreateOrder, which re-reads stock inside the order lock at checkout
 * time regardless of whatever made it into the cart.
 */
function clampToAvailableStock(storeSlug, variant, requestedQty, productName) {
  const alreadyInCart = (Cart.getCart(storeSlug).find((l) => l.variantId === variant.variantId) || {}).qty || 0;
  // A wholesale minimum order (variant.minQty) raises the first add to it:
  // tapping + on a "minimum 10" item adds 10.
  const minQty = Number(variant.minQty) > 1 ? Number(variant.minQty) : 1;
  const wanted = Math.max(requestedQty, minQty - alreadyInCart);
  if (variant.stockQty == null) return wanted;
  const available = variant.stockQty - alreadyInCart;
  if (available <= 0) {
    window.alert(`Sorry, ${productName} (${variant.label}) is out of stock.`);
    return null;
  }
  if (alreadyInCart + available < minQty) {
    window.alert(`Sorry, only ${available} left of ${productName} (${variant.label}) - fewer than the minimum order of ${minQty}.`);
    return null;
  }
  return Math.min(wanted, available);
}

// .product-price is `white-space: nowrap`, so a price that's too wide for
// its column overflows (and gets clipped by the card) instead of wrapping.
// This shrinks it just enough to fit rather than letting either happen.
const PRICE_FIT_MAX_REM = 1.15; // matches .product-price's CSS font-size
const PRICE_FIT_MIN_REM = 0.75;

/**
 * Auto-fits every price label under `root` (default: the whole document) to
 * its own column. Text width scales about linearly with font-size, so the
 * needed size comes from one width measurement rather than a shrink-by-a-
 * step-and-re-measure loop, which would reflow once per step per card.
 * Safe to call repeatedly - it resets to the CSS size before measuring, so
 * a re-fit after a resize can grow the text back as well as shrink it.
 */
function fitPriceLabels(root) {
  // Not the inline prices on the homepage/search cards: those sit in the
  // heading at the name's own size and wrap to the next line when they don't
  // fit, so shrinking them here would fight that - and this also runs globally
  // on resize, which would undo it after the fact.
  (root || document).querySelectorAll('.product-price:not(.product-price--inline)').forEach((el) => {
    el.style.fontSize = '';
    el.classList.remove('product-price--wrap');
    const available = el.clientWidth;
    const needed = el.scrollWidth;
    if (!available || needed <= available) return;
    // Scaled from the size the CSS gives it (product cards use a smaller one
    // than PRICE_FIT_MAX_REM), so a price is never cut - only made smaller.
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const baseRem = (parseFloat(getComputedStyle(el).fontSize) / rootPx) || PRICE_FIT_MAX_REM;
    // 0.98 keeps it off the exact edge, where sub-pixel rounding can still clip.
    const fitted = baseRem * (available / needed) * 0.98;
    el.style.fontSize = Math.max(PRICE_FIT_MIN_REM, fitted) + 'rem';
    // Still too wide at the smallest size (a long range on a 320px phone):
    // a product card's price wraps at the dash rather than being cut.
    if (fitted < PRICE_FIT_MIN_REM && el.classList.contains('product-price--card')) el.classList.add('product-price--wrap');
  });
}

// Cards change width on rotate/resize, so a size fitted to the old column
// can end up too big (or needlessly small) for the new one.
let priceFitResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(priceFitResizeTimer);
  priceFitResizeTimer = setTimeout(() => { fitPriceLabels(); fitCardBadges(); }, 150);
});

// Apps Script's own per-request execution-startup overhead means even a
// small/cached read can take a few seconds - a loading message that never
// changes reads as "frozen" past that point. Stage two exists purely to
// reassure the customer/vendor the page is still working, not stuck. The
// "..." in both stages is animated, bouncing-and-color-cycling dot markup
// (.loading-dots in styles.css - a distinct class from the plain
// currentColor .btn-saving-dots used for button "Saving…" states) rather
// than static periods, so it visibly moves instead of just sitting there.
const LOADING_MESSAGE_STAGE2_DELAY_MS = 3000;
const LOADING_DOTS_HTML = '<span class="loading-dots"><span></span><span></span><span></span></span>';
// Same dots, marked aria-hidden, for the standalone page loader below: its own
// role="status" + visually hidden "Loading" label carry the announcement, so a
// screen reader need not read three empty dot spans.
const LOADING_DOTS_ARIA_HIDDEN_HTML = '<span class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></span>';

/**
 * The standalone full-page / empty-state loader (owner request, Dec 2026):
 * the red -> gold -> purple dots ALONE, with no visible "Loading / Please
 * wait" words. .page-loader (styles.css) centres and enlarges the dots; the
 * visually hidden ".sr-only" label under role="status" keeps the screen-reader
 * announcement. Pass full=true for the taller full-viewport height, otherwise
 * a section/widget gets the shorter height. Used both by the placeholders
 * written into each page's HTML and by startLoadingMessage for a container
 * marked data-page-loader. The inline message, busy buttons and chat spinner
 * are deliberately NOT changed - see their own helpers below.
 */
function pageLoaderHtml(full) {
  return '<span class="page-loader' + (full ? ' page-loader--full' : '') +
    '" role="status"><span class="sr-only">Loading</span>' +
    LOADING_DOTS_ARIA_HIDDEN_HTML + '</span>';
}

/**
 * Slugs this device has a non-empty cart for. Carts are per-store
 * (skiri_cart_<slug>, see cart.js), so a shopper who browsed three shops has
 * three of them and no way back to any but the one they remember.
 *
 * Same localStorage scan as bottom-nav.js's updateBottomNavCartBadge and
 * customer-messages.js's collectChatStores, including their try/catch: storage
 * can be unavailable in private mode, and a malformed entry must not take the
 * page down with it.
 */
function cartStoreSlugs() {
  const prefix = 'skiri_cart_';
  const slugs = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.indexOf(prefix) === 0) {
        const slug = key.slice(prefix.length);
        if (!slug) continue;
        try {
          const cart = JSON.parse(localStorage.getItem(key));
          if (Array.isArray(cart) && cart.length > 0) slugs.push(slug);
        } catch (e) { /* skip malformed cart */ }
      }
    }
  } catch (e) {
    // storage unavailable - treated as no carts
  }
  return slugs;
}

/**
 * Total items across every per-store cart on this device.
 *
 * Carts are scoped per store (skiri_cart_<slug>, see cart.js), so "the cart"
 * is really several. The one number a shopper wants on a header badge is the
 * sum, which is what this returns.
 *
 * Single home for the scan: bottom-nav.js used to keep its own copy and
 * directory.js has cartStoreSlugs() for a related question. Two is already
 * enough; a third would be one too many.
 */
function totalCartItemCount() {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.indexOf('skiri_cart_') === 0) {
        try {
          (JSON.parse(localStorage.getItem(key)) || []).forEach((line) => {
            total += Number(line.qty) || 0;
          });
        } catch (e) { /* skip malformed cart */ }
      }
    }
  } catch (e) {
    // storage unavailable - treated as an empty cart
  }
  return total;
}

/**
 * Runs work that must not compete with the page's own first render.
 *
 * Everything on this site paints from one Apps Script request, and that
 * request is slow enough on a Kiribati mobile link that anything sharing the
 * window with it is felt directly. Unread badges, analytics beacons and the
 * chat header are all nice-to-have: they belong after the shopper can see
 * their products, not before.
 *
 * Idle alone is not enough - an idle callback fires happily while a request is
 * still in flight, so it yields the CPU but not the network. So each page
 * publishes its render-critical request as window.__criticalReady and this
 * waits for that to settle first (rejections included - a failed load must not
 * strand the badges forever).
 *
 * The setTimeout(0) matters: this is called from DOMContentLoaded handlers,
 * and script order means chat-window.js and bottom-nav.js run before the page
 * script that sets __criticalReady. Yielding once lets every handler register
 * its request before we look for one.
 *
 * requestIdleCallback isn't in Safari, so fall back to a short timeout - the
 * point is only to get off the critical path, not to be precise about when.
 */
function whenIdle(fn, timeoutMs) {
  const idle = () => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(fn, { timeout: timeoutMs || 1500 });
    } else {
      setTimeout(fn, 200);
    }
  };
  setTimeout(() => {
    const critical = window.__criticalReady;
    if (critical && typeof critical.then === 'function') {
      critical.then(idle, idle);
    } else {
      idle();
    }
  }, 0);
}

/**
 * Sets el's content to "Loading" + moving dots immediately, then to
 * "Please wait" + moving dots after LOADING_MESSAGE_STAGE2_DELAY_MS if it's
 * still going. Returns a stop() function - callers MUST call it as soon as
 * the request settles (success or failure), before setting el's real text,
 * so stage two never fires after the real content is already showing.
 */
function startLoadingMessage(el) {
  if (!el) return () => {};
  // Full-page / empty-state loaders (marked data-page-loader in the page,
  // owner Dec 2026) show the dots alone - centred and enlarged by .page-loader,
  // with a visually hidden "Loading" label under role="status". No two-stage
  // text and no "Please wait": the dots are the whole indicator. Every other
  // caller - inline status lines, the chat loading text - keeps the words.
  const pageLoaderKind = el.dataset && el.dataset.pageLoader;
  if (pageLoaderKind) {
    el.innerHTML = pageLoaderHtml(/^full/.test(pageLoaderKind));
    return function stopLoadingMessage() {
      // "... first": seller pages, where the big dots belong to opening the page. Later loads say it in one line.
      if (/first$/.test(pageLoaderKind)) delete el.dataset.pageLoader;
      el.classList.remove('is-reserving-space');
    };
  }
  el.innerHTML = 'Loading' + LOADING_DOTS_HTML;
  const timer = setTimeout(() => {
    el.innerHTML = 'Please wait' + LOADING_DOTS_HTML;
  }, LOADING_MESSAGE_STAGE2_DELAY_MS);
  return function stopLoadingMessage() {
    clearTimeout(timer);
    // Release the space the markup reserved for this list (see
    // .is-reserving-space in styles.css). The class is set in the HTML, not
    // added here: adding it after first paint would itself be a layout shift,
    // which is what it exists to prevent. Every caller calls stop() and
    // renders in the same task, so the release and the fill land together.
    el.classList.remove('is-reserving-space');
  };
}

/**
 * The same two-stage message as markup, for code that writes HTML (a list or
 * panel being filled) rather than into a status line, and for placeholders
 * written straight into a page's HTML (<span class="loading-msg">). The word
 * (default "Loading") + moving dots; if it is still on screen after
 * LOADING_MESSAGE_STAGE2_DELAY_MS it becomes "Please wait". Nothing to stop:
 * once real content replaces it, the timer finds nothing to change.
 */
let loadingMessageSeq = 0;
function loadingMessageHtml(word) {
  const id = 'loading-msg-' + (++loadingMessageSeq);
  setTimeout(() => loadingMessageStage2(document.getElementById(id)), LOADING_MESSAGE_STAGE2_DELAY_MS);
  return `<span class="loading-msg" id="${id}">${escapeHtml(word || 'Loading')}${LOADING_DOTS_HTML}</span>`;
}
function loadingMessageStage2(span) {
  if (span && span.isConnected) span.innerHTML = 'Please wait' + LOADING_DOTS_HTML;
}
// Placeholders in the HTML count their three seconds from when the page
// started loading, not from when this script ran.
document.addEventListener('DOMContentLoaded', () => {
  const spans = Array.from(document.querySelectorAll('.loading-msg:not([id^="loading-msg-"])'));
  if (!spans.length) return;
  const elapsed = (window.performance && performance.now) ? performance.now() : 0;
  setTimeout(() => spans.forEach(loadingMessageStage2), Math.max(0, LOADING_MESSAGE_STAGE2_DELAY_MS - elapsed));
});

/**
 * The universal busy button: disabled and aria-busy, showing its word (e.g.
 * "Saving") + moving dots in the button's own colour (.btn-saving-dots), and
 * "Please wait" if it is still busy after LOADING_MESSAGE_STAGE2_DELAY_MS.
 * Returns done(), which puts the button back exactly as it was - call it as
 * soon as the request settles. done({ keep: true }) leaves the busy text
 * (for a caller that replaces the button's content itself).
 */
const BUTTON_BUSY_DOTS_HTML = '<span class="btn-saving-dots"><span></span><span></span><span></span></span>';
function setButtonBusy(btn, word) {
  if (!btn) return () => {};
  const html = btn.innerHTML;
  const wasDisabled = btn.disabled;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = escapeHtml(word || 'Saving') + BUTTON_BUSY_DOTS_HTML;
  const timer = setTimeout(() => {
    if (btn.getAttribute('aria-busy') === 'true') btn.innerHTML = 'Please wait' + BUTTON_BUSY_DOTS_HTML;
  }, LOADING_MESSAGE_STAGE2_DELAY_MS);
  return function buttonDone(opts) {
    clearTimeout(timer);
    btn.removeAttribute('aria-busy');
    if (!(opts && opts.keep)) btn.innerHTML = html;
    btn.disabled = wasDisabled;
  };
}

// A centered, full-screen "Loading… / Please wait…" overlay (moving dots),
// for waits where there's no inline status element to write into - e.g. the
// checkout page's initial load and while an order is being placed. Reuses
// startLoadingMessage for the two-stage text. Returns a function that hides it;
// safe to create once and reuse (the overlay element is kept and toggled).
function showLoadingOverlay() {
  let overlay = document.getElementById('loading-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'loading-overlay';
    overlay.className = 'loading-overlay';
    overlay.innerHTML = '<div class="loading-overlay-card" role="status" aria-live="polite"></div>';
    document.body.appendChild(overlay);
  }
  overlay.classList.add('is-visible');
  const stop = startLoadingMessage(overlay.querySelector('.loading-overlay-card'));
  return function hideLoadingOverlay() {
    stop();
    overlay.classList.remove('is-visible');
  };
}

// Centered, auto-dismissing confirmation popup. Reuses the loading-overlay
// backdrop so it sits over the whole page, then fades itself out after `ms`
// and resolves - the caller awaits it before revealing the next screen.
// Used on checkout to confirm "the seller has been emailed" for a beat
// before the Order Received page appears.
function showOrderSentPopup(message, ms, opts) {
  return new Promise((resolve) => {
    let overlay = document.getElementById('order-sent-popup');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'order-sent-popup';
      overlay.className = 'loading-overlay';
      overlay.innerHTML =
        '<div class="order-sent-card" role="status" aria-live="polite">' +
        '<span class="order-sent-check" aria-hidden="true">' +
        '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' +
        '</span><span class="order-sent-text"></span></div>';
      document.body.appendChild(overlay);
    }
    overlay.querySelector('.order-sent-text').textContent = message;
    // The green tick means "done". A popup that says the seller has no
    // WhatsApp is not a success, so it asks for the plain variant - and the
    // class is toggled, not just added, because this overlay is created once
    // and reused for every popup on the page.
    overlay.classList.toggle('order-sent-popup--plain', !!(opts && opts.icon === false));
    overlay.classList.add('is-visible');
    setTimeout(() => {
      overlay.classList.remove('is-visible');
      resolve();
    }, ms);
  });
}

// The failed state deliberately looks different from the loading state,
// not just says something different - static (no bounce) and one plain
// currentColor (not cycling red/gold/purple), so it reads at a glance as
// "this stopped trying," distinct from "still working."
const STATIC_DOTS_HTML = '<span class="static-dots"><span></span><span></span><span></span></span>';

function loadFailedMessageHtml() {
  return 'Refresh page' + STATIC_DOTS_HTML;
}

function showLoadFailedMessage(el) {
  if (!el) return;
  el.innerHTML = loadFailedMessageHtml();
}

/**
 * A link to a store or product that is not there (old, mistyped, closed): say
 * so, with a way on. "Refresh page" is only right when loading failed.
 */
function showNotFound(el, title, text, linkText, href) {
  if (!el) return;
  el.innerHTML = `<span class="not-found"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(text)}</span>` +
    `<a class="btn btn-primary" href="${escapeHtml(href)}">${escapeHtml(linkText)}</a></span>`;
}

/** The backend's answer for a store that does not exist, or is closed for good. */
function isStoreMissing(res) { return !!res && !res.ok && /^Store not found/.test(res.error || ''); }

function showStoreNotFound(el) {
  document.title = 'Store not found — Mwakete';
  document.body.classList.add('is-store-missing');
  const bar = document.getElementById('store-name-tagline');
  if (bar) bar.textContent = 'Mwakete';
  try { localStorage.removeItem('skiri_active_store'); } catch (e) { /* nothing kept */ }
  showNotFound(el, 'Store not found', 'The link may be old or mistyped, or the store has closed.', 'See all stores', 'stores.html');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str == null ? '' : str);
  return div.innerHTML;
}

/**
 * escapeHtml for a value going inside an HTML *attribute*.
 *
 * textContent -> innerHTML escapes &, < and >, but NOT quotes - which is
 * exactly what an attribute needs escaped. A seller-entered value dropped into
 * href="..." with only escapeHtml could close the quote and add an attribute of
 * its own, so anything interpolated into an attribute goes through this.
 */
function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * A link address that came from data (a seller, driver, admin or the
 * backend), made safe to put in href (security hardening, Nov 2026).
 * Escaping alone does not stop "javascript:" - so only web links (https,
 * http), tel:, mailto: and addresses within the site pass; anything else
 * becomes '#'. Still escape the result with escapeAttr where it is used.
 */
function safeUrl(url) {
  // Browsers ignore tabs, newlines and other control characters inside a link
  // ("java<tab>script:" still runs), so they are removed before checking.
  const s = String(url == null ? '' : url).replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!s) return '#';
  if (/^(https?:|tel:|mailto:)/i.test(s)) return s;
  // Within the site: no scheme at all (store.html?x=1, ../invoice.html, #id, /page).
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^\/\//.test(s)) return s;
  return '#';
}

/** A data: address for a document preview: only images and PDF, base64. */
function safeDataUrl(url) {
  const s = String(url == null ? '' : url);
  return /^data:(image\/(jpeg|png|webp|gif)|application\/pdf);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
}

// Word-level fuzzy matching for "similar products": case differences never
// count, and a single-character edit (typo) doesn't either, but that's the
// only slack allowed - "rice" and "ride" match, "rice" and "rise" match,
// but "rice" and "race" (2 edits away is fine, this IS 1 edit - kept for
// illustration) ... in short: Levenshtein distance <= 1 after lowercasing.
function levenshteinDistance(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prevRow = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const currRow = [i];
    for (let j = 1; j <= n; j++) {
      currRow[j] =
        a[i - 1] === b[j - 1]
          ? prevRow[j - 1]
          : 1 + Math.min(prevRow[j - 1], prevRow[j], currRow[j - 1]);
    }
    prevRow = currRow;
  }
  return prevRow[n];
}

function tokenizeProductName(name) {
  return String(name || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2); // skip tiny/common words (of, a, in, ...)
}

function wordsAreEquivalent(wordA, wordB) {
  if (wordA === wordB) return true;
  return levenshteinDistance(wordA, wordB) <= 1;
}

/** True if the two product names share at least one word (case-insensitive, 1-typo tolerant). */
function namesShareEquivalentWord(nameA, nameB) {
  const wordsA = tokenizeProductName(nameA);
  const wordsB = tokenizeProductName(nameB);
  return wordsA.some((wa) => wordsB.some((wb) => wordsAreEquivalent(wa, wb)));
}

/**
 * Whether this phone has started a chat with a store (owner, 12 Nov 2026).
 * The chat window makes an anonymous chat token on ANY store visit, so a token
 * alone says nothing: checking every token for unread messages cost two
 * backend calls on every store and product page for shoppers who never
 * chatted. A sent message marks it (skiri_chat_started_<slug>); so does the
 * name the chat asks for before the first message (phones that chatted before
 * the marker existed), or a chat brought in from the shopper's account.
 */
function chatStartedWith(slug) {
  if (!slug) return false;
  try {
    return !!(localStorage.getItem('skiri_chat_started_' + slug) || localStorage.getItem('skiri_chat_name_' + slug));
  } catch (e) {
    return false;
  }
}

function markChatStarted(slug) {
  try { if (slug) localStorage.setItem('skiri_chat_started_' + slug, '1'); } catch (e) { /* private mode */ }
}

function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// Target render widths (px) per image slot, sized to cover ~2x DPR of the
// actual CSS box so retina screens still look sharp: logos/thumbs render at
// 56-64px, product cards at ~170-260px, chat images at max 220px.
const IMG_W = { logo: 160, thumb: 160, card: 520, chat: 440 };

/**
 * Rewrites a stored image URL to request an appropriately-sized, modern-format
 * variant from whichever host serves it, instead of hotlinking the full ~1280px
 * original into a small slot. Provider-aware, idempotent (safe to call twice),
 * and defensive - any URL it doesn't recognise (data:/blob:/unknown host) is
 * returned unchanged.
 *   - Cloudinary: inserts f_auto (WebP/AVIF), q_auto (quality), c_limit,w_<N>
 *     (downscale, never upscale) after /image/upload/.
 *   - Google Drive CDN (lh3.googleusercontent.com/d/<id>): appends the =w<N>
 *     size suffix.
 * See apps-script/Utils.gs uploadImage/uploadToCloudinary for where these URL
 * shapes come from. Purely client-side - the backend still stores/returns the
 * full original.
 */
/**
 * A srcset for a card photo, so the browser picks a width for the device
 * instead of every device downloading one.
 *
 * Before this, every card requested IMG_W.card (520px) whatever it was drawn
 * into. Measured slot widths: Browse tiles ~173 CSS px (three across at 390px)
 * and store cards ~186 px, which at DPR 2 need ~350-372 px - so a phone was
 * fetching roughly 1.4x more pixels than it could show, and a DPR-1 phone
 * nearly 3x.
 *
 * The widths below bracket the real slots rather than being round numbers:
 * 200 covers a DPR-1 tile, 400 a DPR-2 tile, 520 keeps the previous quality
 * ceiling for a wide desktop card so nothing gets softer than it is today.
 *
 * Returns '' when the URL is not one the optimizer can resize (an unrecognised
 * host comes back unchanged from optimizedImageUrl, and three identical URLs
 * in a srcset would just be noise) - callers omit the attribute entirely then.
 */
const IMG_SRCSET_WIDTHS = [200, 400, 520];

function imageSrcset(url, widths) {
  if (!url || typeof url !== 'string') return '';
  const list = widths || IMG_SRCSET_WIDTHS;
  const first = optimizedImageUrl(url, list[0]);
  // Unresizable host: optimizedImageUrl hands the URL straight back.
  if (first === url) return '';
  return list.map((w) => `${optimizedImageUrl(url, w)} ${w}w`).join(', ');
}

/**
 * The `sizes` hint that tells the browser how wide the slot will be BEFORE
 * layout, which is what makes srcset useful at all. Mirrors the real grids:
 * three across on a phone for Browse tiles, two across for product cards, and
 * a fixed-ish column on a wide screen.
 */
const IMG_SIZES_CARD = '(max-width: 700px) 45vw, 300px';
const IMG_SIZES_TILE = '(max-width: 700px) 31vw, 220px';

function srcsetAttr(url, sizes) {
  const set = imageSrcset(url);
  if (!set) return '';
  return ` srcset="${escapeHtml(set)}" sizes="${escapeHtml(sizes)}"`;
}

function optimizedImageUrl(url, width) {
  if (!url || typeof url !== 'string') return url;
  if (url.startsWith('https://res.cloudinary.com/')) {
    const marker = '/image/upload/';
    const at = url.indexOf(marker);
    if (at === -1) return url;
    const after = at + marker.length;
    const rest = url.slice(after);
    if (/^(f_auto|q_auto|w_\d|c_)/.test(rest)) return url; // already transformed
    return url.slice(0, after) + 'f_auto,q_auto,c_limit,w_' + width + '/' + rest;
  }
  if (url.startsWith('https://lh3.googleusercontent.com/')) {
    return url.replace(/=[-\w]+$/, '') + '=w' + width; // strip any existing =w../=s.. then set ours
  }
  return url;
}

/**
 * Shared "browse" card for a product from someone else's context - the home
 * page's trending grid, search results, and a store page's similar-products
 * row. Marketplace-style ordering (photo, name, then the price as the
 * loudest element, then the smaller store/delivery meta), and the whole
 * card is a link straight to that product on its store page (store.html's
 * ?product= param triggers the scroll-to-and-highlight there), so there's
 * no separate "View" button to aim at. Distinct from renderProductCard in
 * product-card.js, which is the full add-to-cart card on a store's own page.
 */
/**
 * Star rating display. Returns '' when there are no reviews - a product with
 * no ratings must not render as zero stars, which reads as "rated badly"
 * rather than "not rated yet".
 *
 * The fill is a width-clipped overlay so a 4.3 shows as 4.3 stars' worth
 * rather than being rounded up into a claim the data doesn't support. The
 * numeric value and review count are always rendered as text beside the
 * stars, so the rating never depends on the glyphs or their colour alone.
 */
function renderStars(rating, count) {
  const value = Number(rating);
  const reviews = Number(count) || 0;
  if (!(value > 0) || reviews === 0) return '';

  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return `<span class="rating" role="img" aria-label="Rated ${value.toFixed(1)} out of 5 from ${reviews} review${reviews === 1 ? '' : 's'}">
      <span class="rating-stars" aria-hidden="true">
        <span class="rating-stars-empty">\u2605\u2605\u2605\u2605\u2605</span>
        <span class="rating-stars-fill" style="width:${pct}%">\u2605\u2605\u2605\u2605\u2605</span>
      </span>
      <span class="rating-value">${value.toFixed(1)}</span>
      <span class="rating-count">(${reviews})</span>
    </span>`;
}

/**
 * The seller's badges on a product card: at most two, read-only.
 *
 * TWO, because this card is half the width of a phone and the badges are
 * supporting information - a seller with five of them must not out-shout the
 * product's own name and price. sortSellerBadges puts them in priority order
 * first, so the two shown are the two that matter, and the rest collapse into a
 * counter that says what they are to a screen reader.
 *
 * READ-ONLY, because the whole card is one <a>: a <button> inside an anchor is
 * invalid HTML and navigates instead of explaining. These are read here, and
 * the page's "Badges?" panel covers all of them.
 *
 * Returns '' for a seller with none, so a card without badges is exactly the
 * card that existed before - no empty row, no stray spacing.
 */
function sellerBadgeRow(product) {
  if (typeof renderSellerBadges !== 'function') return '';   // page without badges.js
  // Verified has its own row on product cards (cardVerifiedRow), so it is
  // left out here; the rest keep the usual priority order. No cap: all are
  // rendered, and fitCardBadges shows as many as the line has room for.
  const others = (product.sellerBadges || []).filter((id) => id !== 'verified' && id !== 'unchecked');
  return renderSellerBadges(others, { size: 'chip', interactive: false });
}

/**
 * Verified always gets its own row at the bottom of a product card (owner's
 * call, Oct 2026), under the place and delivery icons. Nothing at all for a
 * seller who isn't verified, so those cards are simply a line shorter.
 */
function cardIsVerified(product) {
  return typeof renderSellerBadges === 'function' && (product.sellerBadges || []).indexOf('verified') !== -1;
}

// "Not yet checked" (owner decision, Oct 2026) takes the same bottom row, in
// words, so a shopper sees it as plainly as Verified.
function cardIsUnchecked(product) {
  return typeof renderSellerBadges === 'function' && (product.sellerBadges || []).indexOf('unchecked') !== -1;
}

function cardVerifiedRow(product) {
  const id = cardIsVerified(product) ? 'verified' : (cardIsUnchecked(product) ? 'unchecked' : '');
  if (!id) return '';
  return `<div class="product-card-verified">${renderSellerBadges([id], { size: 'chip', interactive: false })}<span class="seller-badges card-badge-spill"></span></div>`;
}

/**
 * Badges on a product card: as many as fit on the place row (after the place
 * and delivery icons); the rest continue on the Verified row when the card has
 * one; only what fits on neither becomes a "+N" (owner's call, Oct 2026). So
 * a wide desktop card shows more than a half-width phone card. Measured, so
 * it runs after layout - on render (card-cart.js) and on resize.
 */
function fitCardBadges(root) {
  (root || document).querySelectorAll('.product-card').forEach(fitOneCardBadges);
}

function fitOneCardBadges(card) {
  const meta = card.querySelector('.product-card-meta');
  const home = meta && meta.querySelector('.seller-badges');
  if (!home) return;
  const spill = card.querySelector('.card-badge-spill');
  const vRow = card.querySelector('.product-card-verified');
  card.querySelectorAll('.card-badge-count').forEach((e) => e.remove());
  const chips = Array.from(card.querySelectorAll('.seller-badges .seller-badge:not(.seller-badge--verified):not(.seller-badge--unchecked):not(.seller-badge--more)'));
  chips.forEach((c) => { c.hidden = false; home.appendChild(c); });
  const place = meta.querySelector('.product-card-place');
  if (!chips.length || !place || !meta.offsetWidth) return;

  // Below a row's first line = its top is under the bottom of that line's reference item.
  const below = (el, ref) => el.getBoundingClientRect().top >= ref.getBoundingClientRect().bottom - 1;
  let over = chips.filter((c) => below(c, place));
  let row = home, ref = place;
  if (over.length && spill && vRow) {
    over.forEach((c) => spill.appendChild(c));
    row = spill;
    ref = vRow.querySelector('.seller-badge--verified, .seller-badge--unchecked') || vRow.firstElementChild;
    over = over.filter((c) => below(c, ref));
  }
  if (!over.length) return;
  over.forEach((c) => { c.hidden = true; });

  // "+N" at the end of the last row; if it doesn't fit there either, hide one more.
  const count = document.createElement('span');
  count.className = 'seller-badge seller-badge--chip seller-badge--more card-badge-count';
  const label = () => {
    const hidden = chips.filter((c) => c.hidden);
    const names = hidden.map((c) => (c.querySelector('.sr-only') || c).textContent.trim()).join(', ');
    count.setAttribute('aria-label', hidden.length + ' more seller badge' + (hidden.length === 1 ? '' : 's') + ': ' + names);
    count.innerHTML = '<span class="seller-badge-label" aria-hidden="true">+' + hidden.length + '</span>';
  };
  label();
  row.appendChild(count);
  let visible = Array.from(row.children).filter((c) => c !== count && !c.hidden && c.classList.contains('seller-badge'));
  while (below(count, ref) && visible.length) {
    visible.pop().hidden = true;
    label();
    visible = Array.from(row.children).filter((c) => c !== count && !c.hidden && c.classList.contains('seller-badge'));
  }
}


// The products behind the cards on this page, so the card's cart button
// (card-cart.js) can add the right variant without a request. Keyed by store
// AND product: one page can show the same product twice (a store's list and
// a similar-products row), and the two must not overwrite each other.
const BROWSE_CARD_PRODUCTS = new Map();
function browseCardKey(product) {
  return String(product.storeSlug || '') + '/' + String(product.productId);
}

/**
 * An id for something that must arrive once (an order, a booking request), kept on the device until the server has answered.
 * The same thing sent again within 55 minutes, also from a fresh page, gets the same id; the server remembers it for an hour.
 */
function sendOnceId(key, what) {
  const sig = JSON.stringify(what);
  try {
    const t = JSON.parse(localStorage.getItem(key));
    if (t && t.sig === sig && Date.now() - t.at < 55 * 60 * 1000) return t.id;
  } catch (e) { /* nothing kept */ }
  const id = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9_-]/g, '');
  try { localStorage.setItem(key, JSON.stringify({ id, sig, at: Date.now() })); } catch (e) { /* storage full: sent without a memory */ }
  return id;
}
function sendOnceDone(key) {
  try { localStorage.removeItem(key); } catch (e) { /* nothing kept */ }
}

/** "5 Feb 2027" for a day written as 2027-02-05. Never through a time zone: a day is a day. */
function dayText(day) {
  const [y, m, d] = String(day || '').slice(0, 10).split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}
/** When a booking is: "5 Feb 2027 → 8 Feb 2027" for a rental, "5 Feb 2027 at 09:30" for a service. */
function bookingWhenText(b) {
  if (b.service) return dayText(b.startDate) + (b.startTime ? ' at ' + b.startTime : '');
  return [dayText(b.startDate), dayText(b.endDate)].filter(Boolean).join(' \u2192 ');
}

/** "Review Rice" links for a received order, to each product's own reviews: one per product, three at most. */
function reviewLinks(items, storeSlug) {
  const seen = new Set();
  return (items || []).filter((l) => l.productId && !seen.has(l.productId) && seen.add(l.productId)).slice(0, 3)
    .map((l) => `<a class="btn btn-small btn-outline review-link" href="product.html?store=${encodeURIComponent(storeSlug)}&amp;product=${encodeURIComponent(l.productId)}#reviews-section">Review ${escapeHtml(l.label)}</a>`)
    .join(' ');
}

/** The card's one line of text: the description, or the name when there is none. CSS cuts it to the card's width. */
function cardTextLine(product) {
  const text = String(product.description || '').replace(/\s+/g, ' ').trim()
    || String(product.name || '').replace(/\s+/g, ' ').trim();
  return Array.from(text).slice(0, 120).join('');
}

const CART_PLUS_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 2.5h3l2.4 11.2a1.8 1.8 0 0 0 1.8 1.4h8.6a1.8 1.8 0 0 0 1.8-1.4L21 7H6"/>'
  + '<circle cx="9" cy="20" r="1.3"/><circle cx="17.5" cy="20" r="1.3"/><path d="M13.5 6.5v5M11 9h5"/></svg>';

/**
 * Every product card - home, Tips, related and similar products, and a
 * store's own page - laid out like the owner's reference (Oct 2026):
 *   one line of description, cut with … at the card's edge;
 *   price, with a round cart button at the right;
 *   stars, when rated;
 *   place (village on South Tarawa, else island), delivery icons, the other
 *   badges, Featured;
 *   Verified, on its own row, only when the seller is verified - with
 *   Featured beside it when the product is featured too.
 *
 * The whole card opens the product: the title link is stretched over it
 * (.product-card-link::after), and the cart button sits above that. A real
 * <button> can't live inside an <a>, which is why the card is an <article>
 * and not one big link any more. The link's accessible name is the product's
 * name and store, so a screen reader hears the name, not the description.
 *
 * Rentals and services get no cart button - they are booked on the product
 * page, not bought.
 *
 * opts.compact (a store's own page): only the text line, price + cart and
 * stars - the place, delivery and badges are already shown once at the top.
 */
/* ===================== Photo carousels and colour swatches =====================
 * Product options (Oct 2026). A product with several photos - its own, or one
 * per colour - shows them in a MANUAL carousel: arrows, swipe (native scroll
 * snapping), a "1 of 3" counter, never autoplay. Used by the browse cards here
 * and by the product page (product-options-ui.js), wired by one delegated
 * listener below, so cards rendered later need no extra wiring.
 * Colour swatches jump to that colour's photo and say what is in stock in it.
 */
const CARD_GALLERY_MAX = 6;

function colourOptionOf(product) {
  if (!product || product.productType !== 'options') return null;
  return (product.options || []).filter((o) => o.kind === 'colour')[0] || null;
}

/**
 * The product's own photos, cover first: images[] (the photo gallery, up to 6)
 * where the backend sends it, else the older imageUrl / imageUrl2 pair.
 */
function productOwnPhotos(product) {
  const out = [];
  [product.imageUrl, product.imageUrl2].concat(Array.isArray(product.images) ? product.images : []).forEach((u) => {
    if (typeof u === 'string' && u && out.indexOf(u) === -1) out.push(u);
  });
  return out;
}

/**
 * The seller's category details (ProductDetails.gs): [{ label, value }] as a
 * small definition list, or '' when there are none. Plain text only.
 */
function productDetailsHtml(product) {
  const list = Array.isArray(product.details) ? product.details.filter((d) => d && d.label && d.value) : [];
  if (!list.length) return '';
  return `<dl class="product-details">${list.map((d) => `<div><dt>${escapeHtml(d.label)}</dt><dd>${escapeHtml(d.value)}</dd></div>`).join('')}</dl>`;
}

/** Photos for a card: the product's own first, then each colour's primary photo. [{ url, colourId }] */
function cardGalleryImages(product) {
  const out = [];
  const seen = new Set();
  const add = (url, colourId) => {
    if (!url || seen.has(url) || out.length >= CARD_GALLERY_MAX) return;
    seen.add(url);
    out.push({ url, colourId: colourId || '' });
  };
  const variants = product.variants || [];
  const colour = colourOptionOf(product);
  if (colour) {
    // A colour's own photo leads where the product has none of its own.
    colour.values.forEach((val) => {
      const v = variants.filter((x) => x.values && x.values[colour.id] === val.id && x.images && x.images.length)[0];
      if (v && !product.imageUrl && !out.length) add(v.images[0], val.id);
    });
  }
  productOwnPhotos(product).forEach((u) => add(u));
  if (colour) {
    colour.values.forEach((val) => {
      const v = variants.filter((x) => x.values && x.values[colour.id] === val.id && x.images && x.images.length)[0];
      if (v) add(v.images[0], val.id);
    });
  } else {
    variants.forEach((v) => (v.images || []).forEach((u) => add(u)));
  }
  return out;
}

/** Per colour value: 'available' | 'soldout', for colours that are on sale at all. */
function colourStates(product, colour) {
  const out = {};
  (product.variants || []).forEach((v) => {
    const id = v.values && v.values[colour.id];
    if (!id) return;
    const inStock = v.stockQty == null || v.stockQty > 0;
    if (inStock) out[id] = 'available';
    else if (!out[id]) out[id] = 'soldout';
  });
  return out;
}

/** "S, M" - what is in stock in one colour (the other options' values). */
function inStockWithin(product, colour, valueId) {
  const labels = [];
  (product.variants || []).forEach((v) => {
    if (!v.values || v.values[colour.id] !== valueId) return;
    if (v.stockQty != null && v.stockQty <= 0) return;
    const rest = (product.options || []).filter((o) => o.id !== colour.id)
      .map((o) => { const x = o.values.filter((val) => val.id === v.values[o.id])[0]; return x ? x.label : ''; })
      .filter(Boolean).join(' / ');
    if (rest && labels.indexOf(rest) === -1) labels.push(rest);
  });
  return labels.join(', ');
}

function swatchStyle(val) {
  return val.hex ? ` style="--swatch:${escapeHtml(val.hex)}"` : '';
}

/**
 * The carousel markup. images: [{ url, colourId }]. opts.width / opts.sizes
 * pick the image size; opts.label names the product for screen readers;
 * opts.thumbs adds thumbnails (product page).
 */
function carouselHtml(images, opts) {
  const label = opts.label || '';
  const n = images.length;
  const slides = images.map((im, i) =>
    `<img class="product-image carousel-slide" src="${escapeHtml(optimizedImageUrl(im.url, opts.width))}"${srcsetAttr(im.url, opts.sizes)} alt="${escapeHtml(label ? 'Photo ' + (i + 1) + ' of ' + n + ', ' + label : '')}" loading="${i === 0 && opts.eager ? 'eager' : 'lazy'}" decoding="async" data-colour="${escapeHtml(im.colourId || '')}">`).join('');
  if (n < 2) return `<div class="carousel${opts.cls ? ' ' + opts.cls : ''}" data-carousel><div class="carousel-track">${slides}</div></div>`;
  const thumbs = opts.thumbs
    ? `<div class="carousel-thumbs">${images.map((im, i) => `<button type="button" class="carousel-thumb${i === 0 ? ' is-current' : ''}" data-go="${i}" aria-label="Show photo ${i + 1} of ${n}"><img src="${escapeHtml(optimizedImageUrl(im.url, IMG_W.thumb))}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>`
    : '';
  return `<div class="carousel${opts.cls ? ' ' + opts.cls : ''}" data-carousel>
      <div class="carousel-track">${slides}</div>
      <button type="button" class="carousel-btn carousel-prev" aria-label="Previous photo${label ? ' of ' + escapeHtml(label) : ''}" disabled>‹</button>
      <button type="button" class="carousel-btn carousel-next" aria-label="Next photo${label ? ' of ' + escapeHtml(label) : ''}">›</button>
      <span class="carousel-count" aria-live="polite">1 of ${n}</span>
    </div>${thumbs}`;
}

function carouselIndex(track) {
  return track.clientWidth ? Math.round(track.scrollLeft / track.clientWidth) : 0;
}

function carouselGo(carousel, index) {
  const track = carousel.querySelector('.carousel-track');
  if (!track) return;
  const n = track.children.length;
  const i = Math.max(0, Math.min(n - 1, index));
  track.scrollTo({ left: i * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  carouselSync(carousel, i);
}

/** Counter, arrow states and thumbnails for the photo now showing. */
function carouselSync(carousel, index) {
  const track = carousel.querySelector('.carousel-track');
  if (!track) return;
  const n = track.children.length;
  const i = index === undefined ? carouselIndex(track) : index;
  const count = carousel.querySelector('.carousel-count');
  if (count && count.textContent !== `${i + 1} of ${n}`) count.textContent = `${i + 1} of ${n}`;
  const prev = carousel.querySelector('.carousel-prev');
  const next = carousel.querySelector('.carousel-next');
  if (prev) prev.disabled = i <= 0;
  if (next) next.disabled = i >= n - 1;
  const thumbs = carousel.nextElementSibling && carousel.nextElementSibling.classList.contains('carousel-thumbs') ? carousel.nextElementSibling : null;
  if (thumbs) thumbs.querySelectorAll('.carousel-thumb').forEach((t, k) => t.classList.toggle('is-current', k === i));
}

// One delegated listener for every carousel and swatch on the page. Arrow,
// swatch and thumbnail taps never reach the card's link underneath.
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.carousel-btn, .carousel-thumb, .card-swatch');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  if (btn.classList.contains('carousel-thumb')) {
    const carousel = btn.parentElement.previousElementSibling;
    if (carousel) carouselGo(carousel, Number(btn.dataset.go) || 0);
    return;
  }
  if (btn.classList.contains('carousel-btn')) {
    const carousel = btn.closest('[data-carousel]');
    const track = carousel.querySelector('.carousel-track');
    carouselGo(carousel, carouselIndex(track) + (btn.classList.contains('carousel-next') ? 1 : -1));
    return;
  }
  // Colour swatch on a card: show that colour's photo and what is in stock.
  const card = btn.closest('.product-card');
  const carousel = card && card.querySelector('[data-carousel]');
  card.querySelectorAll('.card-swatch').forEach((s) => s.setAttribute('aria-pressed', String(s === btn)));
  if (carousel) {
    const slides = Array.from(carousel.querySelectorAll('.carousel-slide'));
    const at = slides.findIndex((im) => im.dataset.colour === btn.dataset.colour);
    if (at !== -1) carouselGo(carousel, at);
  }
  const note = card.querySelector('.card-swatch-note');
  if (note) note.textContent = btn.dataset.note || '';
}, true);

document.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const carousel = e.target.closest && e.target.closest('[data-carousel]');
  if (!carousel) return;
  e.preventDefault();
  carouselGo(carousel, carouselIndex(carousel.querySelector('.carousel-track')) + (e.key === 'ArrowRight' ? 1 : -1));
});

// A photo that fails to load shows a plain panel, not a broken-image icon.
document.addEventListener('error', (e) => {
  if (e.target && e.target.classList && e.target.classList.contains('carousel-slide')) e.target.classList.add('is-broken');
}, true);

// A swipe moves the track by itself (scroll snapping); keep the counter in step.
let carouselSyncQueued = null;
document.addEventListener('scroll', (e) => {
  const track = e.target && e.target.classList && e.target.classList.contains('carousel-track') ? e.target : null;
  if (!track || carouselSyncQueued === track) return;
  carouselSyncQueued = track;
  requestAnimationFrame(() => { carouselSyncQueued = null; carouselSync(track.parentElement); });
}, true);

/** Swatches for the colour option of a card, with what is in stock in each. */
function cardSwatchesHtml(product) {
  const colour = colourOptionOf(product);
  if (!colour) return '';
  const states = colourStates(product, colour);
  const items = colour.values.filter((v) => states[v.id]).map((v) => {
    const soldOut = states[v.id] === 'soldout';
    const within = soldOut ? '' : inStockWithin(product, colour, v.id);
    const note = soldOut ? `${v.label}: sold out` : `${v.label}: in stock${within ? ' in ' + within : ''}`;
    return `<button type="button" class="card-swatch${soldOut ? ' is-soldout' : ''}${v.hex ? '' : ' card-swatch--text'}" data-colour="${escapeHtml(v.id)}" data-note="${escapeHtml(note)}" aria-pressed="false" aria-label="${escapeHtml(note)}"${swatchStyle(v)}>${v.hex ? '' : escapeHtml(v.label.charAt(0))}</button>`;
  });
  if (!items.length) return '';
  return `<div class="card-swatches" role="group" aria-label="${escapeHtml(colour.name)}">${items.join('')}</div><p class="card-swatch-note" aria-live="polite"></p>`;
}

/** True when every variant on sale is out of stock. */
function allVariantsSoldOut(product) {
  const vs = product.variants || [];
  return vs.length > 0 && vs.every((v) => v.stockQty != null && v.stockQty <= 0);
}

function renderBrowseProductCard(product, opts) {
  opts = opts || {};
  const cardClass = opts.cardClass || '';
  BROWSE_CARD_PRODUCTS.set(browseCardKey(product), product);

  const gallery = cardGalleryImages(product);
  const media = gallery.length > 1
    ? carouselHtml(gallery, { width: IMG_W.card, sizes: IMG_SIZES_CARD, label: product.name, cls: 'carousel--card' })
    : product.imageUrl
    ? `<img class="product-image" src="${escapeHtml(optimizedImageUrl(product.imageUrl, IMG_W.card))}"${srcsetAttr(product.imageUrl, IMG_SIZES_CARD)} alt="" loading="lazy" decoding="async">`
    : gallery.length === 1
    ? `<img class="product-image" src="${escapeHtml(optimizedImageUrl(gallery[0].url, IMG_W.card))}"${srcsetAttr(gallery[0].url, IMG_SIZES_CARD)} alt="" loading="lazy" decoding="async">`
    : `<div class="placeholder-swatch category-${escapeHtml(categoryIdOf(product.category))}" aria-hidden="true">${escapeHtml(initials(product.name))}</div>`;

  const href = `product.html?store=${encodeURIComponent(product.storeSlug)}&product=${encodeURIComponent(product.productId)}`;
  const priceText = formatPriceLabel(product.variants);
  // Falls back to the store name if this store has no location recorded, so
  // the line is never blank.
  const place = storeLocationLabel(product.storeIsland, product.storeVillage) || product.storeName || '';
  const booking = isBookingListing(product);

  // Delivery flags are store-wide, so they are meaningless - and misleading -
  // on a rental or service listing. Suppressed there.
  const deliveryIcons = booking
    ? ''
    : renderDeliveryIcons({
        truck: product.storeDeliveryTruck,
        ship: product.storeDeliveryShip,
        airCargo: product.storeDeliveryAirCargo,
        pickPay: product.storeDeliveryPickPay,
        truckCost: product.storeDeliveryTruckCost,
        shipCost: product.storeDeliveryShipCost,
        airCargoCost: product.storeDeliveryAirCargoCost
      });

  const cartBtn = booking || !(product.variants || []).length ? '' :
    `<button type="button" class="card-cart-btn" data-card-key="${escapeHtml(browseCardKey(product))}" aria-label="Add ${escapeHtml(product.name)} to cart">${CART_PLUS_ICON}</button>`;

  const nameLink = `<a class="product-card-link" href="${escapeHtml(href)}" aria-label="${escapeHtml(product.name)}, ${escapeHtml(product.storeName)}">${escapeHtml(cardTextLine(product))}</a>`;
  const priceHtml = `<strong class="product-price product-price--card">${String(priceText).replace('-', '-<wbr>')}</strong>`;

  // The homepage (owner request, 28 Oct 2026): the name and price sit on the
  // photo over a soft dark shade, the cart button in the photo's top-right
  // corner; the rest of the card is unchanged underneath.
  if (opts.overlay) {
    return `
    <article class="product-card product-card--overlay${cardClass ? ' ' + cardClass : ''}" data-product-id="${escapeHtml(product.productId)}">
      <div class="product-card-photo">
        ${media}
        <div class="product-card-shade">
          <h3 class="product-name">${nameLink}</h3>
          ${priceHtml}
        </div>
        ${cartBtn}
      </div>
      <div class="product-card-body">
        ${allVariantsSoldOut(product) ? '<span class="card-soldout">Sold out</span>' : ''}
        ${cardSwatchesHtml(product)}
        ${renderStars(product.rating, product.reviewCount)}
        <div class="product-card-meta">
          <span class="product-card-place">${escapeHtml(place)}</span>${deliveryIcons}${sellerBadgeRow(product)}
        </div>
        ${cardVerifiedRow(product)}
      </div>
    </article>
  `;
  }

  return `
    <article class="product-card${cardClass ? ' ' + cardClass : ''}" data-product-id="${escapeHtml(product.productId)}">
      ${media}
      <div class="product-card-body">
        <h3 class="product-name"><a class="product-card-link" href="${escapeHtml(href)}" aria-label="${escapeHtml(product.name)}, ${escapeHtml(product.storeName)}">${escapeHtml(cardTextLine(product))}</a></h3>
        <div class="product-card-buy">
          <strong class="product-price product-price--card">${String(priceText).replace('-', '-<wbr>')}</strong>
          ${cartBtn}
        </div>
        ${allVariantsSoldOut(product) ? '<span class="card-soldout">Sold out</span>' : ''}
        ${opts.compact ? '' : cardSwatchesHtml(product)}
        ${renderStars(product.rating, product.reviewCount)}
        ${opts.compact ? '' : `<div class="product-card-meta">
          <span class="product-card-place">${escapeHtml(place)}</span>${deliveryIcons}${sellerBadgeRow(product)}
        </div>
        ${cardVerifiedRow(product)}`}
      </div>
    </article>
  `;
}

/** Small circular-logo carousel item, for the home page "popular stores" row. */
function renderLogoCarouselItem(store) {
  const logo = store.logoUrl
    ? `<img class="logo-carousel-logo" src="${escapeHtml(optimizedImageUrl(store.logoUrl, IMG_W.logo))}" alt="" loading="lazy" decoding="async">`
    : `<div class="logo-carousel-logo-placeholder" aria-hidden="true">${escapeHtml(initials(store.storeName))}</div>`;
  return `
    <a class="logo-carousel-item" href="store.html?store=${encodeURIComponent(store.storeSlug)}">
      ${logo}
      <span class="logo-carousel-name">${escapeHtml(shortStoreName(store.storeName))}</span>
    </a>
  `;
}

function getLocalIdSet(key) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key)) || []);
  } catch (e) {
    return new Set();
  }
}

function saveLocalIdSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch (e) {
    // storage full/unavailable - not worth failing over
  }
}

// Records a view for each productId not already seen on this device
// (deduped via localStorage - "once per visitor per product"). Fire-and-
// forget: never blocks rendering or shows an error to the customer.
function recordProductViewsOnce(productIds) {
  const seen = getLocalIdSet('skiri_viewed_products');
  const newIds = (productIds || []).filter((id) => id && !seen.has(id));
  if (newIds.length === 0) return;
  newIds.forEach((id) => seen.add(id));
  saveLocalIdSet('skiri_viewed_products', seen);
  whenIdle(() => Api.post('recordProductViews', { productIds: newIds }).catch(() => {}));
}

// Same idea as recordProductViewsOnce, for a single store visit.
/**
 * A promotional email's links carry ?mc=<campaign>&me=<event>. Reported once
 * per event so the admin can see which campaigns people actually open; the
 * backend counts it only for a real, sent email (actionRecordMarketingClick).
 * Pages without those parameters do nothing - no request, no cost.
 */
function recordMarketingClickFromUrl() {
  const mc = getQueryParam('mc');
  const me = getQueryParam('me');
  if (!mc || !me || !/^cmp_[a-z0-9]{16}$/.test(mc) || !/^mev_[a-z0-9]{16}$/.test(me)) return;
  const seen = getLocalIdSet('skiri_mkt_clicks');
  if (seen.has(me)) return;
  seen.add(me);
  saveLocalIdSet('skiri_mkt_clicks', seen);
  whenIdle(() => Api.post('recordMarketingClick', { mc, me }).catch(() => {}));
}

function recordStoreVisitOnce(storeSlug) {
  if (!storeSlug) return;
  const seen = getLocalIdSet('skiri_visited_stores');
  if (seen.has(storeSlug)) return;
  seen.add(storeSlug);
  saveLocalIdSet('skiri_visited_stores', seen);
  whenIdle(() => Api.post('recordStoreVisit', { storeSlug }).catch(() => {}));
}

// Downscale/compress a photo client-side before upload - mobile camera
// photos can be 5-10MB, which is both slow on Kiribati mobile data and
// close to the Apps Script POST size limit once base64-encoded (~33% larger).
// Used for both product photos and store logos.
function compressImage(file, maxDimension = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const scale = maxDimension / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            const outReader = new FileReader();
            outReader.onload = () => {
              const base64 = outReader.result.split(',')[1];
              resolve({ base64, mimeType: 'image/jpeg' });
            };
            outReader.onerror = reject;
            outReader.readAsDataURL(blob);
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// South Tarawa villages are specific enough to show on their own; every
// other island is spread out enough that the island name is more useful
// than a single village. Falls back to whichever of the two is set.
function storeLocationLabel(island, village) {
  if (!island) return village || '';
  if (island === 'South Tarawa' && village) return village;
  return island;
}

function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

// Customer-facing quick-filter buttons. A subset
// of the category <select> options in owner/products.html - "General" is
// still a valid category a vendor can pick, it just doesn't get its own
// browse button here.
/* ===================== Categories and listing types =====================
 *
 * TWO INDEPENDENT AXES. A category says WHAT a thing is; a listing type says
 * HOW you get it. "Vehicles & Transport" holds cars to buy, cars to rent and
 * mechanics to hire - one category, three listing types - which is why there
 * is no "Rentals" category in the list below.
 *
 * That split is new. Before it, the category WAS the type: a listing filed
 * under 'rentals' or 'services' got the date-request flow and everything else
 * went to the cart (see BOOKING_CATEGORIES). Those stored values still exist
 * on live products, so nothing here rewrites them - legacyCategoryId() and
 * listingTypeOf() map an old row to the new pair on read. A product row is
 * only ever written with new values when a seller saves it.
 *
 * `types` lists which listing types make sense in a category, used to keep the
 * seller's form short. It is guidance, not a constraint the backend enforces.
 * `popular` is the small set the homepage shows before "View all categories".
 */
// label  - what a shopper sees (the homepage strip: Products / Rentals / Services).
// seller  - what the seller sees when filing ONE listing, so it is singular:
//           "Mushroom is a Product", not "a Products".
// KEPT DELIBERATELY, though nothing reads it at runtime any more - the
// shopper-facing [All|Products|Rentals|Services] strip that used it was removed
// from the homepage and search page. It stays because it is the SPEC two tests
// enforce: test-taxonomy.js checks these ids match Products.gs's
// LISTING_TYPE_IDS, and verify-typeopts.js checks the seller form's hardcoded
// <select> options match them. Delete it and both guards lose their reference
// point.
const LISTING_TYPES = [
  { id: 'product', label: 'Products', seller: 'Product', order: 1 },
  { id: 'rental',  label: 'Rentals',  seller: 'Rental',  order: 2 },
  { id: 'service', label: 'Services', seller: 'Service', order: 3 }
];

const ALL_TYPES = ['product', 'rental', 'service'];

const CATEGORIES = [
  { id: 'food',        label: 'Food & Groceries',            order: 1,  popular: true,  active: true, types: ['product', 'service'] },
  { id: 'fashion',     label: 'Fashion & Beauty',            order: 2,  popular: true,  active: true, types: ['product', 'service'] },
  { id: 'electronics', label: 'Electronics & Phones',        order: 3,  popular: true,  active: true, types: ALL_TYPES },
  { id: 'home',        label: 'Home & Living',               order: 4,  popular: true,  active: true, types: ALL_TYPES },
  { id: 'building',    label: 'Building & Hardware',         order: 5,  popular: false, active: true, types: ALL_TYPES },
  { id: 'vehicles',    label: 'Vehicles & Transport',        order: 6,  popular: true,  active: true, types: ALL_TYPES },
  { id: 'fishing',     label: 'Fishing & Marine',            order: 7,  popular: false, active: true, types: ALL_TYPES },
  { id: 'agriculture', label: 'Agriculture & Local Products', order: 8, popular: false, active: true, types: ['product', 'service'] },
  // Sits next to Agriculture deliberately: the shopper looking for a pandanus
  // mat and the one looking for local produce are often the same person, and
  // one scroll should show them both. 'product' only - a finished mat, necklace
  // or model canoe. A weaver taking a commission files that under Services.
  { id: 'handicrafts', label: 'Handicrafts & Souvenirs',      order: 9,  popular: false, active: true, types: ['product'] },
  { id: 'property',    label: 'Property & Accommodation',    order: 10, popular: false, active: true, types: ['rental', 'service'] },
  { id: 'services',    label: 'Services',                    order: 11, popular: true,  active: true, types: ['service'] },
  { id: 'education',   label: 'Education & Jobs',            order: 12, popular: false, active: true, types: ['service'] },
  { id: 'events',      label: 'Events & Travel',             order: 13, popular: false, active: true, types: ALL_TYPES },
  { id: 'solar',       label: 'Everything Solar',            order: 14, popular: true,  active: true, types: ALL_TYPES },
  // Hire and Rental are near-synonyms to a shopper and were asked for as two
  // entries anyway. They are told apart by TYPE rather than by wording: Hire
  // also takes services - hiring a person to do a job - and Rental does not.
  { id: 'hire',        label: 'Hire',                        order: 15, popular: true,  active: true, types: ['rental', 'service'] },
  { id: 'rental',      label: 'Rental',                      order: 16, popular: true,  active: true, types: ['rental'] },
  // Still last, still where anything that cannot be mapped confidently lands -
  // but no longer offered to sellers, see fillCategoryOptions in
  // owner-products.js. Shoppers can still browse it, so nothing already filed
  // there became unreachable. Never 'popular'.
  { id: 'other',       label: 'Other',                       order: 99, popular: false, active: true, types: ALL_TYPES }
];

/**
 * The browse rail's first entry, and NOT a category.
 *
 * Nothing is ever stored with this id. The Featured sheet is curated by an
 * admin and read through getTips, so this is a VIEW over other categories'
 * items rather than a place to file one.
 *
 * Keeping it out of CATEGORIES is the whole point. activeCategories() feeds the
 * seller's category dropdown, and Products.gs's CATEGORY_IDS is the set of ids
 * a stored row may hold; being in neither means a seller cannot choose it and
 * the backend will not keep it. Both sides fall back to 'other' for an id they
 * do not know, so a hand-crafted category='featured' lands in Other rather than
 * at the top of the rail - which is the one thing the Featured sheet exists to
 * prevent.
 */
const FEATURED_VIEW = { id: 'featured', label: 'Featured' };

/**
 * Old stored category -> new category id.
 *
 * 'rentals' and 'services' were listing types wearing a category's clothes.
 * 'services' happens to name a real category too, so it keeps its slug and a
 * legacy service lands somewhere sensible. 'rentals' does not: knowing a thing
 * was rented says nothing about WHAT it is, so those go to 'other' for an admin
 * to re-file, exactly like 'general'. Their listing type is still recovered
 * correctly by listingTypeOf(), so they keep working meanwhile.
 */
const LEGACY_CATEGORY_MAP = {
  pantry: 'food',
  clothing: 'fashion',
  household: 'home',
  electronics: 'electronics',
  services: 'services',
  rentals: 'other',
  general: 'other',
  '': 'other'
};

// Which legacy values carry no category information and want an admin's eye.
const LEGACY_NEEDS_REVIEW = ['rentals', 'general', ''];

function categoryById(id) {
  return CATEGORIES.filter((c) => c.id === id)[0] || null;
}

function activeCategories() {
  return CATEGORIES.filter((c) => c.active).sort((a, b) => a.order - b.order);
}

function popularCategories() {
  return activeCategories().filter((c) => c.popular);
}

/** New id if it already is one, else the mapped legacy id, else 'other'. */
function categoryIdOf(rawCategory) {
  const raw = String(rawCategory == null ? '' : rawCategory).trim();
  if (categoryById(raw)) return raw;
  return LEGACY_CATEGORY_MAP[raw] || 'other';
}


/**
 * The listing type of a product row.
 *
 * An explicit listingType always wins - that is what a seller chose. Only a row
 * saved before the field existed falls back to reading it out of the legacy
 * category, which is the ONLY thing those rows recorded about it.
 */
function listingTypeOf(product) {
  if (!product) return 'product';
  const explicit = String(product.listingType || '').trim();
  if (ALL_TYPES.indexOf(explicit) !== -1) return explicit;
  const legacy = String(product.category == null ? '' : product.category).trim();
  if (legacy === 'rentals') return 'rental';
  if (legacy === 'services') return 'service';
  return 'product';
}

/** Rentals and services are requested by date; products go in the cart. */
function isBookingListing(product) {
  return listingTypeOf(product) !== 'product';
}

/**
 * The category row is a fixed list that never depends on the backend. Its
 * height is reserved in CSS (.category-buttons min-height) so filling it in
 * doesn't push the page down.
 *
 * Returns silently if the container isn't on this page.
 */
function renderCategoryButtons(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = popularCategories().map(
    (c) => `<a class="btn category-btn category-btn--${c.id}" href="categories.html?category=${encodeURIComponent(c.id)}">${escapeHtml(c.label)}</a>`
  ).join('');
}

// Kept in sync with apps-script/Products.gs's BOOKING_CATEGORIES - a
// Rentals/Services listing gets the date-range request flow instead of
// cart/checkout.
// LEGACY. The old way of saying "booked by date". Still the stored value on
// rows saved before listingType existed, which is why listingTypeOf() reads
// them - but a legacy rental's MAPPED category is now 'other', so this returns
// false for exactly the listings it used to catch. Use isBookingListing().
const BOOKING_CATEGORIES = ['rentals', 'services'];

// Phone classification (§16). Local Kiribati customers must use a number
// starting 730 or 630; overseas customers are unrestricted. Auto-detected by
// country code: a +686 / 00686 / 686 prefix, OR no country code at all, is
// treated as local (the national part, after any 686, must then begin 730 or
// 630); any OTHER explicit country code (+64, 0061, …) is overseas and exempt.
// Overseas customers therefore need to include their country code.
function classifyKiribatiPhone(phone) {
  let s = String(phone || '').replace(/[\s()\-.]/g, '');
  let hasCountryCode = false;
  if (s.charAt(0) === '+') { s = s.slice(1); hasCountryCode = true; }
  else if (s.slice(0, 2) === '00') { s = s.slice(2); hasCountryCode = true; }

  if (s.slice(0, 3) === '686') return { local: true, national: s.slice(3) };
  if (hasCountryCode) return { local: false, national: s };
  return { local: true, national: s };
}

// True if the phone is acceptable: overseas numbers pass unconditionally;
// local numbers must start 730 or 630.
function isCustomerPhoneValid(phone) {
  const c = classifyKiribatiPhone(phone);
  if (!c.local) return true;
  return /^(730|630)/.test(c.national);
}

// Self-contained inline-SVG icons (no external icon library/CDN) - keep the
// site working offline-first on limited mobile data.
const DELIVERY_ICON_SVG = {
  truck: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="7" width="14" height="10"></rect><path d="M15 10h4l3 3v4h-7z"></path><circle cx="6" cy="18" r="1.5"></circle><circle cx="17.5" cy="18" r="1.5"></circle></svg>',
  ship: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 14h17l3 3-3 3H5l-3-3z"></path><rect x="4" y="10" width="5" height="4"></rect><path d="M6.5 10V5"></path><rect x="11" y="8" width="6" height="6"></rect><path d="M14 8v6M11 11h6"></path></svg>',
  airCargo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v7"></path><path d="M12 9l9 5v2l-9-3-9 3v-2z"></path><path d="M9 19l3-2 3 2"></path><path d="M12 17v4"></path></svg>',
  pickPay: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4" r="2"></circle><line x1="12" y1="6" x2="10.5" y2="13"></line><line x1="12" y1="8" x2="9" y2="11"></line><line x1="11" y1="8" x2="15" y2="10"></line><line x1="10.5" y1="13" x2="8" y2="20"></line><line x1="10.5" y1="13" x2="15" y2="19"></line></svg>'
};
const DELIVERY_ICON_LABELS = { truck: 'Truck delivery', ship: 'Ship delivery', airCargo: 'Air cargo delivery', pickPay: 'Pick & Pay' };

// Pick & Pay (in-person pickup, pay at the store) has no cost field at all -
// unlike truck/ship/airCargo it's always free, so it always renders green
// with a "Free" label rather than reading a *Cost flag.
const ALWAYS_FREE_DELIVERY_METHODS = ['pickPay'];

/**
 * flags: {truck, ship, airCargo, pickPay} booleans, plus optional
 * {truckCost, shipCost, airCargoCost} numbers - renders 0-4 small labeled
 * icons. A cost of exactly 0 means free delivery for that method and turns
 * its icon green; a missing/null cost just omits the price from the label
 * (store hasn't set one yet). pickPay has no cost flag - see
 * ALWAYS_FREE_DELIVERY_METHODS above.
 */
/**
 * Does this store have any delivery method whose fee is not set?
 *
 * null is the wire form of "to be negotiated" (deliveryCostOf in Products.gs);
 * 0 is genuinely free. Pick & Pay is always free, so it never counts - there
 * is nothing to negotiate about collecting it yourself.
 *
 * Takes a listProducts response, which is what both pages that need it have.
 */
function storeHasNegotiatedDelivery(res) {
  if (!res) return false;
  return [
    [res.storeDeliveryTruck, res.storeDeliveryTruckCost],
    [res.storeDeliveryShip, res.storeDeliveryShipCost],
    [res.storeDeliveryAirCargo, res.storeDeliveryAirCargoCost]
  ].some(function (pair) { return pair[0] && pair[1] == null; });
}

/**
 * Fills in the once-per-page negotiated-shipping line, or leaves it hidden.
 *
 * This sentence used to be printed on EVERY product card, unconditionally - so
 * a store with a fixed $5 truck fee still told shoppers the fee was to be
 * negotiated, ten times down the page. Said once, and only when true.
 */
function renderShippingNote(elementId, res) {
  const noteEl = document.getElementById(elementId);
  if (!noteEl) return;
  if (!storeHasNegotiatedDelivery(res)) return;
  noteEl.textContent = 'Shipping fee and delivery date to be negotiated — chat with this store for details.';
  noteEl.hidden = false;
}

function renderDeliveryIcons(flags) {
  flags = flags || {};
  const methods = ['truck', 'ship', 'airCargo', 'pickPay'].filter((m) => flags[m]);
  if (methods.length === 0) return '';
  return `<span class="delivery-icons">${methods
    .map((m) => {
      const alwaysFree = ALWAYS_FREE_DELIVERY_METHODS.indexOf(m) !== -1;
      const cost = alwaysFree ? 0 : flags[m + 'Cost'];
      const isFree = alwaysFree || cost === 0;
      const priceText = cost == null ? '' : cost === 0 ? ' — Free' : ` — ${formatMoney(cost)}`;
      const label = DELIVERY_ICON_LABELS[m] + priceText;
      return `<span class="delivery-icon${isFree ? ' delivery-icon-free' : ''}" role="img" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${DELIVERY_ICON_SVG[m]}</span>`;
    })
    .join('')}</span>`;
}

/** "We accept IB, MPaisa, Teremo" - the names a store chose in Settings, never account details. */
function renderPaymentOptions(labels) {
  const list = (labels || []).filter(Boolean);
  if (!list.length) return '';
  return `<span class="store-payments"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"></rect><path d="M2 10h20"></path></svg><span>We accept ${list.map((l) => `<strong>${escapeHtml(l)}</strong>`).join(', ')}</span></span>`;
}

const EYE_ICON_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const EYE_OFF_ICON_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.8 21.8 0 0 1 5.06-6.06M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.94 4.06M14.12 14.12a3 3 0 1 1-4.24-4.24"></path><path d="M1 1l22 22"></path></svg>';

const PHONE_ICON_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>';

const MESSENGER_ICON_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C6.48 2 2 6.15 2 11.25c0 2.9 1.44 5.49 3.7 7.19V22l3.38-1.86c.9.25 1.86.38 2.92.38 5.52 0 10-4.15 10-9.27S17.52 2 12 2z"></path><path d="M7 13.5l3.5-3.5 2.5 2.5 3.5-3.5"></path></svg>';

// Envelope + storefront, same 24-box single-stroke style, used by the seller
// dashboard "Mwakete store check" rows (assets/js/owner-dashboard.js).
const MAIL_ICON_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="m3 7 9 6 9-6"></path></svg>';

const STOREFRONT_ICON_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5 5.5 4h13L20 9.5"></path><path d="M4.5 9.5v9a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-9"></path><path d="M4 9.5a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0"></path><path d="M9.5 19.5V14h5v5.5"></path></svg>';

// Inline like every other icon here: no icon library, no extra request. Drawn
// in the same 24-box, single-stroke style as the phone and messenger glyphs so
// the three buttons sit together as a set.
const WHATSAPP_ICON_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path><path d="M8.5 10.5c.5 2 2.5 4 4.5 4.5l1.2-1.2 2 .9v1.6c-2.6.4-6.2-2.2-7.4-5.4l1.4-1.2z"></path></svg>';

const CHAT_NOTIFICATION_ICON_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>';

/**
 * A short, distinct two-note chime for new chat messages - synthesized via
 * Web Audio API rather than an embedded audio file (nothing to host/
 * license, stays tiny). Deliberately not a generic system "beep": a quick
 * rising perfect-fifth pluck (E6 -> B6) with a fast decay, chosen to read
 * as "chat message" without being jarring if it fires while browsing.
 * Silently no-ops if Web Audio is unavailable or blocked (e.g. the
 * browser's autoplay policy hasn't seen a user gesture yet on this page) -
 * the visual toast still gets the point across either way.
 */
function playChatNotificationSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    [
      { freq: 1318.51, start: 0, dur: 0.13 }, // E6
      { freq: 1975.53, start: 0.09, dur: 0.2 } // B6
    ].forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.2, now + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });

    setTimeout(() => ctx.close().catch(() => {}), 500);
  } catch (e) {
    // Web Audio unsupported/blocked - nothing to do, see comment above.
  }
}

const CHAT_TOAST_AUTO_DISMISS_MS = 5000;

/**
 * A brief top-of-screen popup for a new chat message - deliberately
 * top-anchored, since both the chat FAB and the chat window itself are
 * bottom-anchored (see .chat-fab-btn/.chat-window in styles.css), so a
 * notification never visually collides with the thing it's about.
 * Auto-dismisses; clicking it runs onClick (typically "open/focus the
 * relevant conversation") and dismisses early.
 */
function showChatNotificationToast(text, onClick) {
  const toast = document.createElement('div');
  toast.className = 'chat-notification-toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML = `<span class="chat-notification-toast-icon">${CHAT_NOTIFICATION_ICON_SVG}</span><span>${escapeHtml(text)}</span>`;

  let dismissed = false;
  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    toast.classList.remove('chat-notification-toast--visible');
    setTimeout(() => toast.remove(), 250);
  }

  toast.addEventListener('click', () => {
    if (onClick) onClick();
    dismiss();
  });

  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('chat-notification-toast--visible'));
  setTimeout(dismiss, CHAT_TOAST_AUTO_DISMISS_MS);
}

/* ===================== Search submit reveal =====================
 *
 * On a phone the search bar has no submit button until there is something to
 * submit - the first keystroke fades one in. All the visual work is in
 * styles.css; this only keeps the .is-empty class in step with the field.
 *
 * Wired for EVERY .search-box on the site (home, search, store directory, and
 * inside a store) from one place, because all four are the same bar and a
 * shopper moving between them should not meet two different behaviours.
 */
function syncSearchSubmit(form) {
  if (!form) return;
  const input = form.querySelector('input[type="search"]');
  if (!input) return;
  form.classList.toggle('is-empty', input.value.trim() === '');
}

function wireSearchSubmitReveal() {
  const forms = document.querySelectorAll('.search-box');
  forms.forEach((form) => {
    const input = form.querySelector('input[type="search"]');
    if (!input) return;
    syncSearchSubmit(form);
    input.addEventListener('input', () => syncSearchSubmit(form));
    // 'input' does not fire for a value set from script, and the browse page
    // prefills from ?q= in its own DOMContentLoaded handler - which runs AFTER
    // this one, since this listener is registered first. Without the re-check,
    // arriving with a query would show the field as empty.
    requestAnimationFrame(() => syncSearchSubmit(form));
  });
}

document.addEventListener('DOMContentLoaded', wireSearchSubmitReveal);

/* ===================== Form status lines =====================
 *
 * The booking form reuses one <p> for three different kinds of message: a
 * warning the shopper must act on ("Please enter your name and phone number"),
 * a failure ("Could not send this booking request"), and a success ("Booking
 * request sent"). Every one of them rendered in the same muted grey, so the
 * warning did not read as a warning.
 *
 * Colour follows the KIND, never the element. Every other form on the site
 * already does this with separate .form-error / .form-success elements; this
 * gives the booking form the same behaviour without splitting its one status
 * line in two.
 *
 * Load failures deliberately do NOT use this - "Product not found" is nothing
 * the shopper can fix by typing, so red would alarm without offering an action.
 */
function setFormStatus(el, text, kind) {
  if (!el) return;
  el.textContent = text || '';
  el.classList.remove('status-error', 'status-success');
  // Empty text carries no colour: clearing a warning must clear its red too.
  if (!text) return;
  if (kind === 'error') el.classList.add('status-error');
  else if (kind === 'success') el.classList.add('status-success');
}

/**
 * Pull the Facebook profile name out of whatever a vendor typed or pasted.
 *
 * Asking for "your Facebook profile name" and getting a bare name back is the
 * happy case and the rarest. People paste the thing they can find: the address
 * bar of their own profile, the Share link, an @handle from a business card.
 * All of those carry the same name, so read it out rather than refusing them.
 *
 * Handles:
 *   mystore                            -> mystore
 *   @mystore                           -> mystore
 *   m.me/mystore                       -> mystore
 *   https://m.me/mystore               -> mystore
 *   https://www.facebook.com/mystore   -> mystore
 *   https://facebook.com/mystore/      -> mystore
 *   https://m.facebook.com/mystore?x=1 -> mystore
 *   https://messenger.com/t/mystore    -> mystore
 *   facebook.com/profile.php?id=123456 -> 123456   (people with no username;
 *                                                   m.me accepts the numeric id)
 *
 * Returns '' when nothing usable is left, which is how the caller tells a blank
 * field from a bad one. Deliberately NOT a validator: it extracts, and the
 * caller decides whether the result is acceptable.
 *
 * MUST STAY IN SYNC with messengerHandle() in apps-script/Utils.gs. The browser
 * copy is for the vendor's benefit - instant, and it shows them what will be
 * saved. The Apps Script copy is the one that decides what reaches the sheet,
 * because a value can arrive from anything that can POST. A test asserts the
 * two agree on the same inputs.
 */
/** Hosts that are not profile names, however much they look like one. */
const BARE_MESSENGER_HOSTS = ['m.me', 'messenger.com', 'facebook.com', 'fb.com', 'fb.me',
  'www.facebook.com', 'web.facebook.com', 'm.facebook.com'];

function messengerHandle(input) {
  let s = String(input == null ? '' : input).trim();
  if (!s) return '';

  s = s.replace(/^@+/, '');
  // Bare host-less forms people type: "m.me/name", "fb.com/name".
  s = s.replace(/^(?:https?:\/\/)?(?:www\.|web\.|m\.)?(?:m\.me|messenger\.com|facebook\.com|fb\.com|fb\.me)\//i, '');
  // messenger.com's thread path, once the host is gone.
  s = s.replace(/^t\//i, '');

  // profile.php?id=123456 - the address of a profile with no username set.
  const numeric = s.match(/^profile\.php\?(?:.*&)?id=(\d+)/i);
  if (numeric) return numeric[1];

  s = s.split(/[?#]/)[0];      // drop query and fragment
  s = s.replace(/\/+$/, '');   // drop trailing slashes
  s = s.split('/')[0];         // anything deeper is not the name

  // A bare host with no path carries no name. The strip above needs a trailing
  // slash to fire, so "facebook.com" arrives here intact and would otherwise
  // read as a username - dots are legal in one.
  if (BARE_MESSENGER_HOSTS.indexOf(s.toLowerCase()) !== -1) return '';

  // Facebook usernames are letters, digits and periods; page vanity URLs also
  // allow - and _. The first character must be alphanumeric, which is what
  // rejects ".." out of a pasted path like ../../etc/passwd - dots alone pass
  // the character class quite happily.
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(s) ? s : '';
}

/**
 * The value stored in the Owners sheet: a full, clickable m.me link, or '' if
 * nothing usable was given.
 *
 * One stored shape, always - so what a vendor sees in the spreadsheet is the
 * link that actually works, and every page that renders it can stop guessing.
 */
function messengerStoredValue(input) {
  const handle = messengerHandle(input);
  return handle ? 'https://m.me/' + handle : '';
}

/**
 * A vendor's Messenger field can be a bare username ("my.store.page"), an
 * @handle, or a full URL they pasted themselves - normalize all three into
 * a clickable https://m.me/... link (or pass an already-full URL through
 * unchanged) rather than assuming one particular input format.
 *
 * Kept as-is on the READ path even though new saves are normalized: rows
 * written before this store a bare handle, and rewriting them would be
 * touching vendor data to no purpose.
 */
function messengerUrl(handle) {
  const trimmed = String(handle || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return 'https://m.me/' + encodeURIComponent(trimmed.replace(/^@/, '').replace(/^m\.me\//i, ''));
}

/**
 * Floating Messenger button on the store and product pages (#store-messenger-fab).
 * Shown only when the store has a Messenger handle: point it at the m.me link
 * and unhide it; otherwise leave it hidden. Called by store.js / product-page.js
 * once the store profile has loaded, so the button never flashes for a store
 * with no Messenger.
 */
function wireStoreMessengerFab(handle) {
  const fab = document.getElementById('store-messenger-fab');
  if (!fab) return;
  const url = messengerUrl(handle);
  if (url) {
    fab.href = url;
    fab.hidden = false;
  } else {
    fab.hidden = true;
  }
}

/* ===================== Seller contact buttons =====================
 *
 * Call / WhatsApp / Messenger, shown once a customer has sent a booking
 * request or placed an order. Waiting on a vendor should not mean having no way
 * to reach them.
 *
 * ALL THREE ARE ALWAYS SHOWN, even when the seller has not given that contact
 * method. Hiding the missing ones - what the store page used to do - leaves the
 * customer wondering whether the seller has no WhatsApp or whether Mwakete is
 * broken. Tapping an unavailable one says so plainly instead.
 */

// Kiribati first, English under it. The WhatsApp line is the wording the site
// owner gave; the other two follow its pattern.
const NO_CONTACT_MESSAGES = {
  call: 'Akea ana namba te seller aio — this seller has no phone number.',
  whatsapp: 'Akea ana WhatsApp te seller aio — this seller has no WhatsApp.',
  messenger: 'Akea ana Messenger te seller aio — this seller has no Messenger.'
};

/**
 * wa.me needs a full international number with no plus and no punctuation.
 *
 * This is the part that would quietly break: a Kiribati number is stored as
 * eight local digits (73007552), and wa.me/73007552 is not a real number
 * anywhere - the link would open WhatsApp on an error rather than the seller.
 * classifyKiribatiPhone already knows whether a number is local, so a local one
 * gets Kiribati's 686 prefix and an overseas one is passed through as dialled.
 */
function whatsappUrl(number) {
  const raw = String(number || '').trim();
  if (!raw) return '';
  const parsed = classifyKiribatiPhone(raw);
  const digits = String(parsed.national || '').replace(/\D/g, '');
  if (!digits) return '';
  return 'https://wa.me/' + (parsed.local ? '686' + digits : digits);
}

/**
 * The three buttons, from whatever the store actually has.
 *
 * `contacts` is { phone, whatsapp, messenger }. WhatsApp falls back to the
 * contact phone when the seller has not set a separate one, which is what makes
 * this work for every existing seller on day one - most people's WhatsApp is
 * their phone number, and asking them all to re-enter it would mean the button
 * said "no WhatsApp" for the whole marketplace until they did.
 */
function sellerContactButtons(contacts) {
  const c = contacts || {};
  const phone = String(c.phone || '').trim();
  const whatsapp = String(c.whatsapp || '').trim() || phone;
  const messenger = String(c.messenger || '').trim();

  const btn = (kind, href, icon, label) => (href
    ? `<a class="btn btn-${kind}" href="${escapeAttr(href)}"${kind === 'call' ? '' : ' target="_blank" rel="noopener"'}>${icon}${label}</a>`
    : `<button type="button" class="btn btn-${kind} is-unavailable" data-no-contact="${kind}">${icon}${label}</button>`);

  return [
    btn('call', phone ? 'tel:' + phone : '', PHONE_ICON_SVG, 'Call'),
    btn('whatsapp', whatsappUrl(whatsapp), WHATSAPP_ICON_SVG, 'WhatsApp'),
    btn('messenger', messengerUrl(messenger), MESSENGER_ICON_SVG, 'Messenger')
  ].join('');
}

/**
 * One delegated listener per page for every unavailable-contact button.
 *
 * Delegated on document rather than bound per button because these blocks are
 * rendered after an async response, sometimes more than once on the store page
 * (one per booking card), and re-binding on each render is how duplicate
 * handlers accumulate.
 */
function wireContactUnavailable() {
  if (window.__contactUnavailableWired) return;
  window.__contactUnavailableWired = true;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-no-contact]');
    if (!btn) return;
    e.preventDefault();
    const msg = NO_CONTACT_MESSAGES[btn.dataset.noContact];
    if (msg) showOrderSentPopup(msg, 2600, { icon: false });
  });
}



/* ---- The "i" dot and the panel it reveals ----------------------------------
 *
 * Lifted here from customer-login.js when the seller badges needed the same
 * disclosure. Copying it would have meant two implementations of the same
 * accessibility contract drifting apart - and the contract is the point, not
 * the markup.
 *
 * A tooltip on a phone has to be dismissible by every route someone will
 * actually try: tapping the control again, tapping anywhere else, or Escape. A
 * popup that can only be closed by hitting the same small target again is a
 * trap. Opening one closes any other that is open - two panels overlapping on
 * a 390px screen is unreadable.
 *
 * The panel is absolutely positioned (see .info-pop), so opening it moves
 * nothing. A panel that shoved the page down on every tap would be a layout
 * shift on interaction, which is the same defect as one on load, just later.
 */

/** Shuts every info panel on the page. Two open at once is unreadable at 390px. */
function closeAllInfoPops() {
  document.querySelectorAll('.info-pop').forEach((p) => {
    p.hidden = true;
    p.style.transform = '';
  });
  document.querySelectorAll('[aria-controls][aria-expanded]').forEach((b) => {
    const target = document.getElementById(b.getAttribute('aria-controls'));
    if (target && target.classList.contains('info-pop')) b.setAttribute('aria-expanded', 'false');
  });
  document.querySelectorAll('.info-dot').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}

/**
 * The two dismissal routes are registered ONCE for the whole page, not once
 * per panel.
 *
 * They were per-panel to begin with, which is fine for the two dots on the
 * sign-in page and quietly terrible everywhere else: the admin badge list puts
 * three badges on every seller row, so fifty sellers meant three hundred
 * document-level listeners all doing the same test on every tap and keypress.
 * One pair handles any number of panels.
 */
let infoPopDismissWired = false;

function wireInfoPopDismissal() {
  if (infoPopDismissWired) return;
  infoPopDismissWired = true;

  document.addEventListener('click', (e) => {
    document.querySelectorAll('.info-pop:not([hidden])').forEach((pop) => {
      if (pop.contains(e.target)) return;
      pop.hidden = true;
      pop.style.transform = '';
      const owner = document.querySelector('[aria-controls="' + pop.id + '"]');
      if (owner) owner.setAttribute('aria-expanded', 'false');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const pop = document.querySelector('.info-pop:not([hidden])');
    if (!pop) return;
    pop.hidden = true;
    pop.style.transform = '';
    const owner = document.querySelector('[aria-controls="' + pop.id + '"]');
    if (owner) {
      owner.setAttribute('aria-expanded', 'false');
      owner.focus();              // don't strand the keyboard user mid-page
    }
  });
}

/**
 * Element-based, so callers holding a node (every badge on a page of search
 * results) do not have to invent an id just to look it back up.
 */
function wireInfoPop(btn, pop) {
  if (!btn || !pop) return;
  if (!pop.id) pop.id = 'info-pop-' + (++infoPopSeq);
  btn.setAttribute('aria-controls', pop.id);
  wireInfoPopDismissal();

  btn.addEventListener('click', (e) => {
    e.preventDefault();           // badges can sit inside a form or beside links
    e.stopPropagation();          // or the document handler above closes it again
    const opening = pop.hidden;
    closeAllInfoPops();
    if (!opening) return;

    pop.classList.remove('info-pop--above');
    pop.style.transform = '';     // measure from the authored position, not the last nudge
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');

    // Flip above the control when there is no room below. On a 640px-tall
    // screen a panel near the bottom of the page opened below the fold - a tap
    // that appeared to do nothing. Measured and flipped in the same frame as
    // the reveal, so the browser only ever paints the final position.
    const box = pop.getBoundingClientRect();
    if (box.bottom > window.innerHeight && box.height < btn.getBoundingClientRect().top) {
      pop.classList.add('info-pop--above');
    }

    // And sideways, by measurement rather than by flipping which edge it is
    // anchored to.
    //
    // Flipping was tried first and is not enough: a panel anchored to a narrow
    // badge in the middle of a 390px row runs off the RIGHT at left:0 and off
    // the LEFT at right:0, so one nudge just swaps which edge it is cut off
    // at. Clamping handles both in one step - push it back inside the right
    // edge, and if that has now pushed it past the left edge, sit it against
    // the left edge instead. Any panel narrower than the screen ends up fully
    // visible; a wider one is a CSS bug for the panel to fix, not this.
    //
    // Zero shift clears the transform, so a panel that already fits - every
    // one on the sign-in page - is positioned exactly as its CSS says.
    const GUTTER = 8;
    const r = pop.getBoundingClientRect();
    let shift = 0;
    if (r.right > window.innerWidth - GUTTER) shift = (window.innerWidth - GUTTER) - r.right;
    if (r.left + shift < GUTTER) shift = GUTTER - r.left;
    pop.style.transform = shift ? 'translateX(' + Math.round(shift) + 'px)' : '';
  });
}

let infoPopSeq = 0;

