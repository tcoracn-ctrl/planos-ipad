// Guarda Modelo en el iPad para abrirla sin internet
const V = 'modelo-bda35e0d5026', F = ['./', 'index.html', 'app.js', 'three.min.js', 'OrbitControls.js', 'GLTFExporter.js', 'OBJExporter.js', 'app.webmanifest', 'icono.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('modelo-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
