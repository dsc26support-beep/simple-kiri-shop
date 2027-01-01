document.addEventListener('DOMContentLoaded', init);

function init() {
  document.getElementById('search-form').addEventListener('submit', onSearchSubmit);
  startSearchPrompts();
  startVoiceSearch();
  loadHomePageData();
}

/**
 * The microphone at the right of the home search box.
 *
 * Browser-native (the Web Speech API), so no backend, no key and no per-use
 * cost. It fills the search box with what was said and runs the search.
 *
 * ENGLISH ONLY, AND IT SAYS SO. Browser speech recognition supports a fixed
 * list of languages and te taetae ni Kiribati is not on it - somebody speaking
 * Kiribati would get nonsense back rather than an error. The button's name and
 * its hint both say "speak in English" so that is discovered before use rather
 * than after. Typing Kiribati still works; the smart search in search-intent.js
 * reads it.
 *
 * HIDDEN WHERE IT CANNOT WORK. The button ships hidden and is only revealed
 * once the API is confirmed present, so nobody is offered a control that does
 * nothing. It is in the markup rather than created here so that revealing it
 * cannot move the bar after first paint.
 */
function startVoiceSearch() {
  const btn = document.getElementById('voice-search-btn');
  const input = document.getElementById('search-input');
  const status = document.getElementById('voice-search-status');
  if (!btn || !input) return;

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return;            // stays hidden

  btn.hidden = false;

  let listening = false;
  let recognition = null;

  const say = (msg) => { if (status) status.textContent = msg; };

  const stopListening = (msg) => {
    listening = false;
    btn.classList.remove('is-listening');
    btn.setAttribute('aria-pressed', 'false');
    say(msg || '');
  };

  btn.setAttribute('aria-pressed', 'false');

  btn.addEventListener('click', () => {
    // Second tap cancels. A microphone with no way to turn it off is a
    // microphone somebody will avoid using at all.
    if (listening && recognition) {
      recognition.abort();
      stopListening('Stopped listening.');
      return;
    }

    recognition = new Recognition();
    recognition.lang = 'en-GB';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.addEventListener('start', () => {
      listening = true;
      btn.classList.add('is-listening');
      btn.setAttribute('aria-pressed', 'true');
      say('Listening. Speak in English.');
    });

    recognition.addEventListener('result', (e) => {
      const said = (e.results && e.results[0] && e.results[0][0] || {}).transcript || '';
      const q = said.trim();
      stopListening(q ? 'Heard: ' + q : '');
      if (!q) return;
      input.value = q;
      // The prompt rotation stops on input; this is input, so tell it.
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('search-form').requestSubmit();
    });

    // A refused microphone is the common case, not an edge case: it is one
    // mis-tap on a permission sheet, and it must not leave the button stuck
    // looking live.
    recognition.addEventListener('error', (e) => {
      const why = e && e.error;
      if (why === 'not-allowed' || why === 'service-not-allowed') {
        stopListening('Microphone blocked. Allow microphone access to search by voice.');
      } else if (why === 'no-speech') {
        stopListening('Did not catch that.');
      } else {
        stopListening('Voice search is not available right now.');
      }
    });

    recognition.addEventListener('end', () => { if (listening) stopListening(''); });

    try {
      recognition.start();
    } catch (err) {
      stopListening('Voice search is not available right now.');
    }
  });
}

/**
 * Two prompts in the home search box, one at a time: the same question in
 * English and in Kiribati, 5 seconds each (owner, Jan 2027).
 *
 * Home only. The other three search boxes say what they actually search
 * ("Search this category…"), which tells a shopper more than a general
 * question would.
 *
 * Three rules this follows, none of them optional:
 *
 * 1. THE ACCESSIBLE NAME DOES NOT ROTATE. A placeholder is part of what a
 *    screen reader announces for a field, so a rotating one is a field that
 *    renames itself every few seconds while someone is still deciding what to
 *    type. An aria-label is set once and stays; the rotation is then purely
 *    visual and reaches nobody who is listening.
 *
 * 2. IT STOPS THE MOMENT THEY ENGAGE. A prompt that changes while a shopper is
 *    reading it is the prompt moving out from under them.
 *
 * 3. REDUCED MOTION GETS ONE PROMPT AND NO TIMER. Text that changes on its own
 *    is motion, whatever else it is.
 *
 * Nothing here can shift the layout: the input's width comes from the flex row,
 * not from its text, so the box is the same size whichever prompt is showing.
 */
const SEARCH_PROMPTS = [
  'What are you looking for?',
  'Tera ae ko a bon kakaea?'
];

const SEARCH_PROMPT_MS = 5000;

function startSearchPrompts() {
  const input = document.getElementById('search-input');
  if (!input) return;

  input.setAttribute('aria-label', 'Search products, services and rentals');
  input.placeholder = SEARCH_PROMPTS[0];

  const reduced = window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  let i = 0;
  const timer = setInterval(() => {
    i = (i + 1) % SEARCH_PROMPTS.length;
    input.placeholder = SEARCH_PROMPTS[i];
  }, SEARCH_PROMPT_MS);

  const stop = () => clearInterval(timer);
  input.addEventListener('focus', stop, { once: true });
  input.addEventListener('input', stop, { once: true });
}

function onSearchSubmit(e) {
  e.preventDefault();
  const q = document.getElementById('search-input').value.trim();
  window.location.href = `categories.html?q=${encodeURIComponent(q)}`;
}

// One combined request for both sections below, instead of two separate
// round trips - Apps Script's own per-request execution-startup overhead
// is the dominant cost for a page load like this, so halving the number of
// round trips is what actually moves the needle on "page feels slow," not
// anything about the Sheets reads themselves (both halves are still served
// from the same 300s caches actionListTopProducts/actionListTopStores use).
async function loadHomePageData() {
  const productsStatusEl = document.getElementById('trending-products-status');
  const storesStatusEl = document.getElementById('trending-stores-status');
  const stopProductsLoading = startLoadingMessage(productsStatusEl);
  const stopStoresLoading = startLoadingMessage(storesStatusEl);

  // Shown at once from this phone's last visit (Api.recall), then replaced by
  // the fresh answer only if it changed - so a returning shopper never waits
  // on Apps Script to see the page.
  const kept = Api.recall('home');
  if (kept) {
    stopProductsLoading();
    stopStoresLoading();
    renderTrendingProducts(kept.products);
    renderTrendingStores(kept.stores);
  }

  const request = Api.get('getHomePageData', {});
  // The request this page paints from; whenIdle() waits for it (helpers.js).
  window.__criticalReady = request;
  let res = await request;

  // The homepage is the only page that asks for both trending-products AND
  // popular-stores in a single combined request. That makes the combined call
  // a single point of failure the rest of the site doesn't share: if one bad
  // product row throws inside the products builder, or the merged payload
  // trips Apps Script's response-size ceiling that the two smaller standalone
  // calls each stay under, the WHOLE homepage goes dark - stores included -
  // even though every other page (which calls the smaller actions) is fine.
  // So when the combined call fails, fall back to the independent
  // listTopStores / listTopProducts actions and paint each half that can load.
  if (!res.ok) {
    const [storesRes, productsRes] = await Promise.all([
      Api.get('listTopStores', {}),
      Api.get('listTopProducts', {})
    ]);
    res = {
      ok: !!(storesRes && storesRes.ok) || !!(productsRes && productsRes.ok),
      stores: storesRes && storesRes.ok ? storesRes.stores : undefined,
      products: productsRes && productsRes.ok ? productsRes.products : undefined
    };
  }

  stopProductsLoading();
  stopStoresLoading();

  if (!res.ok) {
    // Both halves failed. What was shown from the last visit stays; only an
    // otherwise-empty page says so.
    if (!kept) {
      showLoadFailedMessage(productsStatusEl);
      showLoadFailedMessage(storesStatusEl);
    }
    return;
  }

  // Remember only a complete pair, so a returning shopper is never served a
  // half-empty homepage from a partial fallback as if it were the whole thing.
  if (res.products !== undefined && res.stores !== undefined) {
    const fresh = { products: res.products, stores: res.stores };
    if (Api.remember('home', fresh) || !kept) {
      renderTrendingProducts(res.products);
      renderTrendingStores(res.stores);
    }
    return;
  }

  // Partial success: the combined call failed and only one standalone half
  // came back. Paint what loaded; mark the half that didn't (unless the last
  // visit already filled it).
  if (res.products !== undefined) {
    renderTrendingProducts(res.products);
  } else if (!kept) {
    showLoadFailedMessage(productsStatusEl);
  }
  if (res.stores !== undefined) {
    renderTrendingStores(res.stores);
  } else if (!kept) {
    showLoadFailedMessage(storesStatusEl);
  }
}

function renderTrendingProducts(products) {
  const statusEl = document.getElementById('trending-products-status');
  const listEl = document.getElementById('trending-products-list');

  if (products.length === 0) {
    statusEl.textContent = 'No products yet.';
    return;
  }

  statusEl.textContent = '';
  listEl.innerHTML = products.map((p) => renderBrowseProductCard(p, { showLocation: true, overlay: true })).join('');
  dealInCards(listEl);
  // Card badges cannot carry their own popover (they are inside the card's
  // link), so the page explains them once. Renders nothing when no card on the
  // page has a badge - which on a young marketplace is most pages.
  mountBadgeLegend('home-badge-legend', products);
  recordProductViewsOnce(products.map((p) => p.productId));
}

/**
 * The trending grid deals itself out, one card just after the last, instead of
 * appearing as one block.
 *
 * Three things this deliberately does NOT do:
 *
 * NOT slower. Every card is in the DOM in the same frame as before and every
 * photo starts downloading at the same moment - only opacity is animated. A
 * version that waited for one picture before asking for the next would multiply
 * the time this page takes to finish on exactly the connections that can least
 * afford it.
 *
 * NOT a layout shift. Opacity does not affect layout, so the grid occupies its
 * final space from the first frame and nothing below it moves. The homepage
 * measures 0.0001 and several suites guard that.
 *
 * NOT below the fold. Cards off screen are revealed immediately: nobody watches
 * an animation they cannot see, and staggering all twenty would leave the page
 * reporting itself busy for over a second for no one's benefit.
 *
 * Off entirely under prefers-reduced-motion.
 */
const DEAL_INTERVAL_MS = 80;

function dealInCards(listEl) {
  const cards = Array.prototype.slice.call(listEl.children);
  if (!cards.length) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Hidden before the browser has painted them, so there is no flash of the
  // finished grid first.
  cards.forEach((card) => card.classList.add('product-card--dealing'));

  // Read AFTER hiding: opacity leaves layout alone, so every card already sits
  // at its final position and this tells us which ones a person can actually
  // see.
  const fold = window.innerHeight;
  let delay = 0;
  cards.forEach((card) => {
    if (card.getBoundingClientRect().top >= fold) {
      card.classList.remove('product-card--dealing');
      return;
    }
    setTimeout(() => card.classList.remove('product-card--dealing'), delay);
    delay += DEAL_INTERVAL_MS;
  });
}

function renderTrendingStores(stores) {
  const statusEl = document.getElementById('trending-stores-status');
  const listEl = document.getElementById('trending-stores-list');

  if (stores.length === 0) {
    statusEl.textContent = 'No stores yet.';
    return;
  }

  statusEl.textContent = '';
  listEl.innerHTML = stores.map(renderLogoCarouselItem).join('');
}
