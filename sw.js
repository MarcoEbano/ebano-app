// Guarda la app en el celu para que abra sin señal. La planilla siempre se consulta por internet.
const CACHE = 'ebano-app-v8';
const ARCHIVOS = ['./', 'index.html', 'style.css', 'produccion.js', 'app.js', 'manifest.webmanifest', 'wordmark.png', 'icon-192.png', 'icon-512.png', 'remito-logo.png', 'remito-isotipo.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  // Primero intenta la versión nueva; si no hay señal, usa la guardada.
  e.respondWith(fetch(e.request).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; }).catch(() => caches.match(e.request)));
});
