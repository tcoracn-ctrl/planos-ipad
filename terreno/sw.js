// Guarda Terreno en el iPad para abrirla sin internet. Las imágenes en línea sí necesitan internet.
const V = 'terreno-8146b9e7f9ae', F = ['./', 'index.html', 'app.js', 'sql-wasm.wasm', 'app.webmanifest', 'icono.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('terreno-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
