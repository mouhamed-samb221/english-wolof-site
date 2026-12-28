/* English Wolof service worker — makes the site a real installable
   app (PWA): Chrome/Android offers "Install app", the home-screen
   icon opens the lessons full-screen, and the lessons still open
   with no internet.

   PUBLISHING (Netlify): publish these together, every time —
     index.html
     assets/            (manifest.json, icons, welcome.webp, sw.js)
     sw.js              (a copy of THIS file, next to index.html)
   NEVER publish index.html alone as one single file: the manifest
   and icons become data: links, Chrome on Android refuses those, and
   tapping Install downloads nothing. Publish real files, together.
   The copy at the site root is the important one: a service worker
   can only control pages at or below its own folder, so from the
   root it controls the whole site — that is what lets Chrome offer
   the real Install dialog and lets the app open offline. The copy
   inside assets/ alone can only control assets/, which is not
   enough. This same file works from both places: it checks its own
   address and adjusts its paths.

   Bump CACHE when the lessons change so phones pick up the new
   version. */
"use strict";

var CACHE = "english-wolof-v6";
var IN_ASSETS = /\/assets\/sw\.js$/.test(self.location.pathname);
var PAGE = IN_ASSETS ? "../index.html" : "index.html";
var HOME = IN_ASSETS ? "../" : "./";
var ASSETS = IN_ASSETS ? "" : "assets/";
var CORE = [
  HOME,
  PAGE,
  ASSETS + "welcome.webp",
  ASSETS + "icon-192.png",
  ASSETS + "icon-512.png",
  ASSETS + "icon-maskable-512.png",
  ASSETS + "apple-touch-icon.png",
  ASSETS + "manifest.json"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      /* Cache each file on its own so one missing file cannot stop
         the whole install. */
      return Promise.all(CORE.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  /* Never touch form submissions (join / progress reports). */
  if (request.method !== "GET") return;
  if (request.url.indexOf("http") !== 0) return;

  /* Pages: fresh copy first, saved copy when there is no network,
     so students always get the newest lessons but the app still
     opens offline. */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(PAGE, copy); });
        }
        return response;
      }).catch(function () {
        return caches.match(PAGE).then(function (saved) {
          return saved || caches.match(HOME);
        });
      })
    );
    return;
  }

  /* Pictures, icons, fonts: saved copy first for speed, refreshed
     in the background. */
  event.respondWith(
    caches.match(request).then(function (saved) {
      var network = fetch(request).then(function (response) {
        if (response && (response.ok || response.type === "opaque")) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () { return saved; });
      return saved || network;
    })
  );
});

self.addEventListener("push", function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : "" }; }
  var title = data.title || "English Wolof";
  var options = { body: data.body || "New message from Mouhamed", icon: ASSETS + "icon-192.png", badge: ASSETS + "icon-192.png", data: { url: data.url || HOME } };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || HOME;
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ("focus" in list[i]) return list[i].focus(); }
    if (clients.openWindow) return clients.openWindow(url);
  }));
});
