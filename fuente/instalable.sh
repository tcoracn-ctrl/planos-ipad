#!/bin/sh
# Arma en app/ la versión instalable (PWA), independiente de Claude
cd "$(dirname "$0")"; mkdir -p app/fuente; cp *.js libredwg.wasm app/; cp fuente/*.js app/fuente/
sed -e 's#<link rel="stylesheet" href="https://fonts#<link rel="manifest" href="app.webmanifest"><link rel="apple-touch-icon" href="icono.png"><link rel="icon" href="icono.png"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="theme-color" content="\#262a28">\n&#' -e 's#<claude-header></claude-header>##' -e '/claude:search/d' -e 's#</body></html>#<script>if("serviceWorker" in navigator){var antes=navigator.serviceWorker.controller;navigator.serviceWorker.register("sw.js").catch(function(){});navigator.serviceWorker.addEventListener("controllerchange",function(){if(antes\&\&window.aviso)aviso("Hay una versión nueva. Cierra la app y vuelve a abrirla.")})}</script>\n&#' index.html > app/index.html
V=$(cat app/index.html app/app.js app/geo.js app/motor.js app/topo.js app/ejemplo.js app/dxf.js app/lector.js app/libredwg.wasm | sha256sum | cut -c1-12)
cat > app/sw.js <<J
// Guarda la app en el iPad para abrirla sin internet
const V = 'planos-$V', F = ['./', 'index.html', 'app.js', 'geo.js', 'motor.js', 'topo.js', 'dxf.js', 'plantilla.js', 'ejemplo.js', 'delaunator.min.js', 'lector.js', 'libredwg.wasm', 'app.webmanifest', 'icono.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('planos-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
J
echo '{"name":"Planos","short_name":"Planos","lang":"es","start_url":"./","scope":"./","display":"standalone","background_color":"#171a19","theme_color":"#262a28","icons":[{"src":"icono.png","sizes":"512x512","type":"image/png"}]}' > app/app.webmanifest
