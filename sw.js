// Service worker for the Mwakete PWA.
//
// This site is a static shell (HTML/CSS/JS/icons) whose data all comes from a
// remote Google Apps Script backend. The two must be treated very differently:
//
//   - Static shell  -> safe and good to cache (fast repeat loads, offline shell).
//   - Backend / API -> must NEVER be cached: orders, chat, and bookings depend
//     on fresh reads. Anything cross-origin (the Apps Script /macros/s/... URL,
//     Cloudinary images, m.me, etc.) is left entirely to the network.
//
// Because the app is meant to always reflect the live hosted site, HTML
// navigations are network-first (newest page wins), with cache and then a
// minimal offline page as fallbacks. Static assets are stale-while-revalidate
// so they load instantly but still refresh in the background.

// Bump this on any release that changes a file in PRECACHE or any other
// cached CSS/JS. Static assets are stale-while-revalidate (see the fetch
// handler), so without a bump the first load after a deploy still serves the
// PREVIOUS stylesheet and only refreshes it in the background - the change
// appears one load late, which reads as "my fix didn't ship". Renaming the
// cache makes activate() drop the old one, so the next load fetches fresh.
var CACHE = 'mwakete-v292';

// Separate cache for cross-origin product/logo photos. Cache-first is safe here
// because every uploaded image has a unique URL (Drive file id / Cloudinary
// public id both include a timestamp - see apps-script/Images.gs), so a replaced
// photo gets a brand-new URL and this never serves a stale image. Kept apart
// from the shell cache so it can be size-capped independently.
var IMG_CACHE = 'mwakete-img-v1';
var IMG_CACHE_MAX = 80;
var IMAGE_HOSTS = ['res.cloudinary.com', 'lh3.googleusercontent.com'];

// The app shell we pre-cache on install so the very first offline load still
// has something to show. Paths are relative to the SW's scope (site root),
// which works whether the site is served from a domain root or a project
// subpath like /simple-kiri-shop/.
var PRECACHE = [
  './',
  'offline.html',
  'assets/css/styles.min.css',
  'assets/img/favicon.svg',

  // Every customer-facing page and the scripts it needs. The whole set is
  // ~150KB and fetched once, on install, while the shopper is reading the
  // page that installed it - after which moving between pages costs no
  // network at all. That matters here more than the download does: the first
  // tap from the homepage to a store used to fetch eight scripts it had never
  // seen, over a mobile link, before anything could render.
  //
  // Owner pages are deliberately left out. There are a handful of vendors on
  // better connections, and precaching their bundle would make every shopper
  // pay for it.
  'index.html',
  'store.html',
  'product.html',
  'stores.html',
  'categories.html',
  'my-carts.html',
  'cart.html',
  'checkout.html',
  'customer-tips.html',
  'customer-login.html',
  'customer-dashboard.html',
  'customer-messages.html',
  'privacy.html',
  'terms.html',
  'help.html',
  'recent.html',
  'free-pos.html',

  'assets/js/config.min.js',
  'assets/js/api.min.js',
  'assets/js/helpers.min.js',
  'assets/js/auth.min.js',
  'assets/js/customer-auth.min.js',
  'assets/js/cookie-consent.min.js',
  'assets/js/bottom-nav.min.js',
  'assets/js/header-cart.min.js',
  'assets/js/register-sw.min.js',
  'assets/js/cart.min.js',
  'assets/js/card-cart.min.js',
  'assets/js/product-card.min.js',
  'assets/js/badges.min.js',
  'assets/js/chat-window.min.js',
  'assets/js/kiribati-locations.min.js',
  'assets/js/home.min.js',
  'assets/js/sticky-search.min.js',
  'assets/js/header-menu.min.js',
  'assets/js/store.min.js',
  'assets/js/store-engage.min.js',
  'assets/js/product-page.min.js',
  'assets/js/directory.min.js',
  'assets/js/categories.min.js',
  'assets/js/my-carts.min.js',
  'assets/js/fab-drag.min.js',
  'assets/js/fab-fold.min.js',
  'assets/js/search-intent.min.js',
  'assets/js/cart-page.min.js',
  'assets/js/checkout.min.js',
  'assets/js/customer-login.min.js',
  'assets/js/welcome.min.js',
  'assets/js/google-signin.min.js',
  'assets/js/facebook-signin.min.js',
  'assets/js/unsaved-guard.min.js',
  'assets/js/customer-dashboard.min.js',
  'assets/js/customer-security.min.js',
  'assets/js/customer-messages.min.js',
  'assets/js/customer-tips.min.js',
  'assets/js/help-content.min.js',
  'assets/js/help-icons.min.js',
  'assets/js/help-search.min.js',
  'assets/js/help.min.js',
  'assets/js/recent-views.min.js',
  'assets/js/recent.min.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // Don't let one missing/renamed asset abort the whole install.
      return Promise.all(
        PRECACHE.map(function (url) {
          return cache.add(url).catch(function () {});
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          // mwakete-pos-* belongs to the standalone till's own worker (pos/sw.js): never ours to delete.
          return (key === CACHE || key === IMG_CACHE || key.indexOf('mwakete-pos-') === 0) ? null : caches.delete(key);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

// Keep the image cache from growing without bound: once it exceeds the cap,
// drop the oldest entries (cache.keys() preserves insertion order).
function trimImageCache() {
  return caches.open(IMG_CACHE).then(function (cache) {
    return cache.keys().then(function (keys) {
      if (keys.length <= IMG_CACHE_MAX) return;
      return Promise.all(
        keys.slice(0, keys.length - IMG_CACHE_MAX).map(function (k) { return cache.delete(k); })
      );
    });
  });
}

/**
 * Answers "which build are you?" so the account page can show it.
 *
 * The SERVICE WORKER is asked rather than the page, deliberately. An installed
 * app can be running a service worker several releases older than the HTML a
 * fresh browser would fetch - which is exactly the situation someone reporting a
 * problem is in. Asking the page would report what the newest build says it is;
 * asking the worker reports what the phone in their hand is actually running.
 */
self.addEventListener('message', function (event) {
  if (event.origin !== self.location.origin) return;
  if (!event.data || event.data.type !== 'MWAKETE_GET_VERSION') return;
  var reply = { type: 'MWAKETE_VERSION', version: CACHE };
  if (event.ports && event.ports[0]) event.ports[0].postMessage(reply);
  else if (event.source) event.source.postMessage(reply);
});

self.addEventListener('fetch', function (event) {
  var req = event.request;

  if (req.method !== 'GET') return;

  // Cross-origin product/logo photos: cache-first (see IMG_CACHE note above).
  // The Apps Script backend is a different host and is NOT in IMAGE_HOSTS, so it
  // stays fully bypassed below - backend freshness is never touched.
  var host = new URL(req.url).hostname;
  if (IMAGE_HOSTS.indexOf(host) !== -1) {
    event.respondWith(
      caches.open(IMG_CACHE).then(function (cache) {
        return cache.match(req).then(function (cached) {
          if (cached) return cached;
          return fetch(req).then(function (res) {
            // Cache successful and opaque (no-cors <img>) responses alike.
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone());
              trimImageCache();
            }
            return res;
          });
        });
      })
    );
    return;
  }

  // Everything else: only handle same-origin requests. Cross-origin (the Apps
  // Script backend, other hosts) and POSTs go straight to the network untouched,
  // so backend freshness is never compromised by the cache.
  if (new URL(req.url).origin !== self.location.origin) return;

  // Videos (the sign-in welcome video) go straight to the network: browsers
  // fetch them in byte ranges, which the cache below would answer with the
  // whole file and break playback in Safari.
  if (req.destination === 'video' || req.headers.has('range') || /\.(mp4|webm)$/i.test(new URL(req.url).pathname)) return;

  // HTML navigations: stale-while-revalidate, the same strategy the CSS/JS
  // below already use, because these pages are the same kind of thing - a
  // static shell. Not one byte of store, product, price or message data lives
  // in the HTML; it is all fetched at runtime from the backend, which this
  // worker never caches. So serving the shell from cache cannot show anyone a
  // stale price, and it turns every tap between pages from "wait for a round
  // trip to GitHub Pages" into an instant render.
  //
  // This was network-first before. On a fast connection the difference is
  // invisible; on a Kiribati mobile link it was the whole feel of the site.
  //
  // The cost is that a release reaches an already-installed device one
  // navigation late. That is the tradeoff already accepted for CSS and JS, and
  // it is bounded the same way: bump CACHE on release, and activate() drops
  // the old one (skipWaiting + clients.claim are already in place above), so
  // the load after that is fresh.
  if (req.mode === 'navigate') {
    event.respondWith(
      // One saved copy per page, whatever follows the "?": store.html?store=a
      // and store.html?store=b are the same file, and the page reads the
      // address itself. Matched with the "?" part, a store or product nobody
      // had opened yet was never found here: a network wait on every first
      // visit, and the offline page instead of the store's own when offline.
      caches.match(req, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(req)
          .then(function (res) {
            if (res && res.status === 200) {
              var copy = res.clone();
              caches.open(CACHE).then(function (cache) { cache.put(req.url.split(/[?#]/)[0], copy); });
            }
            return res;
          })
          .catch(function () {
            return cached || caches.match('offline.html');
          });
        return cached || network;
      })
    );
    return;
  }

  // Static assets (CSS/JS/icons): stale-while-revalidate - serve cache
  // immediately for speed, refresh the cache in the background.
  event.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req)
        .then(function (res) {
          if (res && res.status === 200) {
            var copy = res.clone();
            caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        })
        .catch(function () { return cached; });
      return cached || network;
    })
  );
});
