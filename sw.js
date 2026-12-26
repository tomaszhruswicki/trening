// Sieć najpierw (nowa wersja od razu), pamięć podręczna tylko bez sieci. Zapytań do intervals.icu nie dotykamy i nie zapisujemy.
const V = "trening-v3";
const SHELL = ["./", "index.html", "app.css", "manifest.webmanifest", "js/app.js", "js/util.js", "js/store.js", "js/api.js", "js/readiness.js", "js/model.js", "js/charts.js", "js/workout.js", "js/today.js", "js/activity.js", "js/week.js", "js/form.js", "js/settings.js", "js/demo.js", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("trening-") && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (new URL(e.request.url).origin !== location.origin || e.request.method !== "GET") return;
  e.respondWith(fetch(e.request, { cache: "no-store" }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(V).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => await caches.match(e.request, { ignoreSearch: true }) || Response.error()));
});
