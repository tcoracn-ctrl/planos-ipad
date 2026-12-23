#!/bin/sh
# Compila Terreno en terreno/ (o en la carpeta que se indique). Librerías: npm i en la carpeta LIB
set -e; cd "$(dirname "$0")"; D=${1:-../../terreno}; L=${LIB:?indica LIB, la carpeta con node_modules}; mkdir -p "$D"
NODE_PATH="$L/node_modules" npx --yes esbuild@0.28.2 app.js --bundle --minify --format=iife --target=safari16 --charset=utf8 --log-level=warning --define:process.env.NODE_ENV=\"production\" --external:fs --external:path --external:crypto --external:node:fs --external:node:crypto --outfile="$D/app.js" --allow-overwrite
cp index.html app.webmanifest LICENCIAS.txt "$D/"; cp "$L/node_modules/sql.js/dist/sql-wasm.wasm" "$D/"; [ -f icono.png ] && cp icono.png "$D/" || cp ../../icono.png "$D/"
V=$(cd "$D" && cat index.html app.js sql-wasm.wasm icono.png | sha256sum | cut -c1-12); sed "s#'terreno-0'#'terreno-$V'#" sw.js > "$D/sw.js"; echo "Listo: $D (terreno-$V)"
