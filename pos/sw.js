// Service worker for the old standalone Mwakete POS (pos/). Retired Dec 2026.
//
// The POS is now its own app on Firebase (mwakete-pos.web.app). This page
// (pos/index.html) is a redirect to it. The worker's only remaining job is to
// make sure a copy that was already installed on a phone picks up that redirect
// and lands on the new POS - online or offline. So it caches just the redirect
// shell and drops every old POS script/style it used to hold.
//
// Bump CACHE on any change here. Only caches named mwakete-pos-* are this
// worker's; the site's main worker (../sw.js) leaves them alone.
var CACHE = 'mwakete-pos-v6';
var SHELL = ['./', 'index.html'];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(SHELL.map(function (url) { return cache.add(url).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  // Drop every earlier mwakete-pos-* cache (the old app shell) and take control
  // so the next open serves the redirect.
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (key) {
      return key.indexOf('mwakete-pos-') === 0 && key !== CACHE ? caches.delete(key) : null;
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // the new POS and everything else: network only
  // Any navigation here now lands on the redirect page: network first (so a
  // freshly deployed redirect wins), falling back to the cached copy offline.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put('index.html', copy); });
      return res;
    }).catch(function () {
      return caches.match('index.html').then(function (hit) { return hit || caches.match('./'); });
    }));
  }
});
