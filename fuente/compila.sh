#!/bin/sh
# Convierte el código de fuente/ a JavaScript que entiende Safari 16 o posterior; comandos.js va dentro de app.js
cd "$(dirname "$0")"; T=$(mktemp -d); cp fuente/*.js "$T"; sed -e '/^\/\/@comandos.js/{r fuente/comandos.js' -e 'd;}' fuente/app.js > "$T/app.js"
for f in app geo motor topo dxf ejemplo plantilla lector; do "${ESB:-npx esbuild}" "$T/$f.js" --target=safari16 --charset=utf8 --log-level=warning --outfile=$f.js --allow-overwrite; done; rm -r "$T"
