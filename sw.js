// Guarda la app en el iPad para abrirla sin internet
const V = 'planos-674b09f95154', F = ['./', 'index.html', 'app.js', 'geo.js', 'motor.js', 'topo.js', 'dxf.js', 'plantilla.js', 'ejemplo.js', 'delaunator.min.js', 'lector.js', 'libredwg.wasm', 'app.webmanifest', 'icono.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('planos-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
