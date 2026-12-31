#!/bin/sh
# Compila fuente/ y deja la app lista. «sh fuente/publica.sh» actualiza la app; con «prueba» arma una copia aparte en prueba/, con sus propios datos
set -e; cd "$(dirname "$0")/.."; D=.; N=planos; [ "$1" = prueba ] && { D=prueba; N=prueba-planos; mkdir -p prueba; cp delaunator.min.js libredwg.wasm icono.png lector.js prueba/; }
T=$(mktemp -d); cp fuente/*.js "$T"; sed -e '/^\/\/@comandos.js/{r fuente/comandos.js' -e 'd;}' fuente/app.js > "$T/app.js"
for f in app geo motor topo dxf ejemplo plantilla lector; do npx --yes esbuild@0.28.2 "$T/$f.js" --target=safari16 --charset=utf8 --log-level=warning --outfile="$D/$f.js" --allow-overwrite; done; rm -r "$T"
if [ "$D" = prueba ]; then
  sed -e 's#<title>.*</title>#<title>Planos prueba</title><script>window.__prueba=true</script>#' -e 's#content="Planos"#content="Planos prueba"#' -e 's#var antes=navigator.serviceWorker.controller;#var antes=navigator.serviceWorker.controller;if(antes\&\&antes.scriptURL.indexOf("/prueba/")<0)antes=null;#' index.html > prueba/index.html
  sed -e 's#"name":"Planos","short_name":"Planos"#"name":"Planos prueba","short_name":"Planos prueba"#' app.webmanifest > prueba/app.webmanifest
fi
V=$(cd "$D" && cat index.html app.js geo.js motor.js topo.js ejemplo.js dxf.js plantilla.js lector.js libredwg.wasm | sha256sum | cut -c1-12)
sed -e "s#^const V = '[^']*'#const V = '$N-$V'#" -e "s#startsWith('[a-z-]*')#startsWith('$N-')#" sw.js > "$D/sw.nuevo"; mv "$D/sw.nuevo" "$D/sw.js"; echo "Listo: $D ($N-$V)"
