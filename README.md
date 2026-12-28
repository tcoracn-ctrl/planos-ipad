# Planos para iPad

Editor de planos DWG y DXF para iPad, con puntos topográficos, curvas de nivel, perfiles y secciones. Los planos se quedan en el iPad: no se suben a ningún sitio.

Para instalarla: abre la página en Safari, toca Compartir y luego Añadir a pantalla de inicio.

El código legible está en `fuente/`. Los archivos `.js` de la raíz son los que usa la página.

Licencia GPL-3. Lee los DWG con [LibreDWG](https://github.com/LibreDWG/libredwg), a través de [@mlightcad/libredwg-web](https://www.npmjs.com/package/@mlightcad/libredwg-web), y triangula con [Delaunator](https://github.com/mapbox/delaunator) (ISC).

**Terreno** (carpeta `terreno/`): app hermana para proyectos de QGIS, KMZ, shape y GeoPackage. Código en `fuente/terreno/`; se compila con `LIB=<carpeta con node_modules> sh fuente/terreno/compila.sh`.

**Modelo** (carpeta `modelo/`): app hermana para modelar en 3D. Dibuja cajas, cilindros, vigas y polilíneas, las levanta con el dedo, abre DXF, muestra lo enterrado con el suelo transparente, saca cantidades y presupuesto por material, y exporta GLB y OBJ. Usa [three.js](https://threejs.org) r128 (MIT). No necesita compilarse.
