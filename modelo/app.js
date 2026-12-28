// Modelo: app 3D hermana de Planos y Terreno. Dibuja, levanta y saca cantidades.
'use strict';
(function () {
const $ = id => document.getElementById(id);
const CL = n => '$' + Math.round(n).toLocaleString('es-CL');
const f2 = n => (Math.round(n * 100) / 100).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CLAVE = 'modelo-proyecto';

// ---------- materiales con precio (editables en Cantidades) ----------
const MATS0 = {
  pino2x6: { n: 'Pino estructural 2x6"', u: 'ml', p: 5198, c: '#c08a4f' },
  pino2x8: { n: 'Pino estructural 2x8"', u: 'ml', p: 6190, c: '#b97f45' },
  pino4x4: { n: 'Pino cepillado 4x4"', u: 'ml', p: 5138, c: '#c8925a' },
  polin: { n: 'Polín impregnado', u: 'ml', p: 3900, c: '#7b6443' },
  pino2x2: { n: 'Pino 2x2"', u: 'ml', p: 940, c: '#c79a62' },
  h20: { n: 'Hormigón H20', u: 'm3', p: 110000, c: '#a7aaae' },
  h25: { n: 'Hormigón H25', u: 'm3', p: 130000, c: '#9ea2a6' },
  zinc: { n: 'Zinc acanalado 0,35', u: 'm2', p: 3089, c: '#9aa3ad' },
  teja: { n: 'Teja asfáltica', u: 'm2', p: 8403, c: '#2b2d31' },
  terciado: { n: 'Terciado ranurado 9 mm', u: 'm2', p: 6941, c: '#d9b27c' },
  membrana: { n: 'Membrana hidrófuga', u: 'm2', p: 806, c: '#3a5fc8' },
  acero: { n: 'Acero / malla', u: 'ml', p: 2500, c: '#6c757d' },
  led: { n: 'Foco LED 12 W', u: 'un', p: 7590, c: '#ffd27a' },
  excav: { n: 'Excavación', u: 'm3', p: 15000, c: '#e5484d' },
  dxf: { n: 'Contorno del DXF', u: 'm2', p: 0, c: '#5fb3ff' },
  muro: { n: 'Muro existente', u: 'm2', p: 0, c: '#8fa58a' },
  casa: { n: 'Casa existente', u: 'un', p: 0, c: '#e2b84c' },
  tejado: { n: 'Techo existente', u: 'un', p: 0, c: '#3d4249' },
  agua: { n: 'Agua', u: 'm3', p: 0, c: '#4aa8ff' }
};
const UN = { ml: 'm', m2: 'm²', m3: 'm³', un: 'un' };

// ---------- estado ----------
let S = nuevo('Proyecto nuevo');
let sel = null, herr = 'elegir', pasado = [], futuro = [];
function nuevo(nombre) { return { v: 1, nombre, elems: [], mats: JSON.parse(JSON.stringify(MATS0)), cota: 0, paso: 0.05, suelo: { cota: 0, modo: 0 }, origen: [0, 0] }; }
let nid = 1;
const id = () => 'e' + (nid++) + Math.random().toString(36).slice(2, 5);
function guarda() { try { localStorage.setItem(CLAVE, JSON.stringify(S)); } catch (e) { } }
function snap() { pasado.push(JSON.stringify(S)); if (pasado.length > 80) pasado.shift(); futuro = []; botones(); }
function botones() { $('bAtras').disabled = !pasado.length; $('bRehacer').disabled = !futuro.length; }
function cambia() { construye(); guarda(); panel(); botones(); }

// ---------- escena ----------
const lienzo = $('lienzo');
const R = new THREE.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; lienzo.prepend(R.domElement);
const E = new THREE.Scene(), C = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x556655, 0.75); E.add(hemi);
const sol = new THREE.DirectionalLight(0xfff4e0, 0.8); sol.position.set(30, 50, 20); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03; Object.assign(sol.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 200 }); E.add(sol); E.add(sol.target);
const V = (x, y, z) => new THREE.Vector3(x, z, -y);
const grupo = new THREE.Group(); E.add(grupo);
const ayuda = new THREE.Group(); E.add(ayuda);
let suelo, grilla;
function fondo() { const claro = document.documentElement.classList.contains('claro'); R.setClearColor(claro ? 0xe9eef2 : 0x171a19); }
fondo();

// ---------- pointer: va antes que OrbitControls para poder arrastrar piezas ----------
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let baja = null, arrastre = null;
function rayo(e) { const r = R.domElement.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ptr, C); }
function toca(e) { rayo(e); const h = ray.intersectObjects(grupo.children, true).filter(i => i.object.userData.id); return h[0] || null; }
function enPlano(e, z) { rayo(e); const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -z), p) ? { x: p.x, y: -p.z } : null; }
const SN = v => Math.round(v / (S.paso || 0.05)) * (S.paso || 0.05);
R.domElement.addEventListener('pointerdown', e => {
  baja = { x: e.clientX, y: e.clientY, t: performance.now() };
  if ((herr === 'mover' || herr === 'levantar') && sel) {
    const h = toca(e);
    if (h && h.object.userData.id === sel) {
      const el = buscar(sel); if (!el) return;
      ctl.enabled = false; snap();
      const base = herr === 'mover' ? enPlano(e, baseZ(el)) : null;
      arrastre = { el, orig: JSON.parse(JSON.stringify(el)), base, y0: e.clientY, z: baseZ(el) };
      R.domElement.setPointerCapture(e.pointerId);
    }
  }
});
R.domElement.addEventListener('pointermove', e => {
  if (!arrastre) return;
  const a = arrastre;
  if (herr === 'mover' && a.base) {
    const p = enPlano(e, a.z); if (!p) return;
    Object.assign(a.el, JSON.parse(JSON.stringify(a.orig))); desplaza(a.el, SN(p.x - a.base.x), SN(p.y - a.base.y), 0);
  } else if (herr === 'levantar') {
    const d = C.position.distanceTo(ctl.target), k = d / R.domElement.clientHeight * 1.4;
    const dz = (a.y0 - e.clientY) * k;
    Object.assign(a.el, JSON.parse(JSON.stringify(a.orig))); levanta(a.el, dz);
  }
  construye(); aviso(medidaTxt(a.el));
});
R.domElement.addEventListener('pointerup', e => {
  if (arrastre) { arrastre = null; ctl.enabled = true; cambia(); return; }
  if (baja && Math.hypot(e.clientX - baja.x, e.clientY - baja.y) < 9 && performance.now() - baja.t < 450) tap(e);
  baja = null;
});
const ctl = new THREE.OrbitControls(C, R.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.499; ctl.screenSpacePanning = true;
ctl.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

// ---------- geometría de cada tipo ----------
function baseZ(el) { if (el.t === 'viga') return Math.min(el.p1[2], el.p2[2]); if (el.t === 'losa') return el.z; if (el.t === 'linea') return el.pts[0] ? (el.pts[0][2] || 0) : 0; return el.z || 0; }
function zLosa(el, x, y) { const a = (el.dir || 0) * Math.PI / 180; return el.z + (el.pend || 0) / 100 * (x * Math.cos(a) + y * Math.sin(a)); }
function areaPl(p) { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s / 2; }
function largoV(el) { return Math.hypot(el.p2[0] - el.p1[0], el.p2[1] - el.p1[1], el.p2[2] - el.p1[2]); }
function volumen(el) {
  switch (el.t) {
    case 'caja': return el.L * el.A * el.H;
    case 'cil': return Math.PI * el.D * el.D / 4 * el.H;
    case 'viga': return el.b * el.h * largoV(el);
    case 'losa': return Math.abs(areaPl(el.pts)) * el.e;
    case 'techo2': return el.L * el.A * el.hc / 2;
    default: return 0;
  }
}
function cantidad(el) {
  const u = (S.mats[el.mat] || {}).u || 'un';
  if (u === 'm3') return volumen(el);
  if (u === 'un') return 1;
  if (u === 'ml') { if (el.t === 'viga') return largoV(el); if (el.t === 'caja') return Math.max(el.L, el.A, el.H); if (el.t === 'cil') return el.H; if (el.t === 'linea') return el.pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - el.pts[i - 1][0], p[1] - el.pts[i - 1][1]) : 0, 0); return 0; }
  if (u === 'm2') { if (el.t === 'losa') { const pe = (el.pend || 0) / 100; return Math.abs(areaPl(el.pts)) * Math.sqrt(1 + pe * pe); } if (el.t === 'caja') { const d = [el.L, el.A, el.H].sort((a, b) => b - a); return d[0] * d[1]; } if (el.t === 'cil') return Math.PI * el.D * el.H; if (el.t === 'viga') return largoV(el) * el.h; }
  return 0;
}
function desplaza(el, dx, dy, dz) {
  if (el.t === 'viga') { for (const p of [el.p1, el.p2]) { p[0] += dx; p[1] += dy; p[2] += dz; } }
  else if (el.t === 'losa') { el.pts.forEach(p => { p[0] += dx; p[1] += dy; }); const a = (el.dir || 0) * Math.PI / 180; el.z += dz - (el.pend || 0) / 100 * (dx * Math.cos(a) + dy * Math.sin(a)); }
  else if (el.t === 'linea') { el.pts.forEach(p => { p[0] += dx; p[1] += dy; p[2] = (p[2] || 0) + dz; }); }
  else { el.x += dx; el.y += dy; el.z += dz; }
}
function levanta(el, dz) {
  const q = v => Math.max(0.01, SN(v));
  if (el.t === 'caja') el.H = q(el.H + dz); else if (el.t === 'cil') el.H = q(el.H + dz);
  else if (el.t === 'losa') el.e = q(el.e + dz); else if (el.t === 'techo2') el.hc = q(el.hc + dz);
  else if (el.t === 'viga') { el.p1[2] = SN(el.p1[2] + dz); el.p2[2] = SN(el.p2[2] + dz); }
}
function medidaTxt(el) {
  if (el.t === 'caja') return `${f2(el.L)} × ${f2(el.A)} × alto ${f2(el.H)} m · cota ${f2(el.z)}`;
  if (el.t === 'cil') return `Ø ${f2(el.D)} × alto ${f2(el.H)} m · cota ${f2(el.z)}`;
  if (el.t === 'viga') return `Largo ${f2(largoV(el))} m · cotas ${f2(el.p1[2])} a ${f2(el.p2[2])}`;
  if (el.t === 'losa') return `Área ${f2(Math.abs(areaPl(el.pts)))} m² · espesor ${f2(el.e)} m · cota ${f2(el.z)}`;
  if (el.t === 'techo2') return `${f2(el.L)} × ${f2(el.A)} · cumbrera ${f2(el.hc)} m`;
  return '';
}

const matsCache = {};
function material(el, elegido) {
  const m = S.mats[el.mat] || { c: '#bbbbbb' };
  const k = (el.hueco ? 'H' : '') + (elegido ? 'S' : '') + m.c + (el.mat === 'led' ? 'L' : '') + (S.suelo.modo === 1 ? 'T' : '');
  if (matsCache[k]) return matsCache[k];
  let mt;
  if (el.hueco) mt = new THREE.MeshStandardMaterial({ color: 0xe5484d, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  else mt = new THREE.MeshStandardMaterial({ color: m.c, roughness: 0.8, metalness: el.mat === 'zinc' ? 0.4 : 0, side: THREE.DoubleSide, emissive: el.mat === 'led' ? 0xffb030 : (elegido ? 0x3a2600 : 0x000000), emissiveIntensity: el.mat === 'led' ? 0.9 : 1 });
  return (matsCache[k] = mt);
}
function geoLosa(el) {
  let pts = el.pts.map(p => [p[0], p[1]]); if (areaPl(pts) < 0) pts = pts.reverse();
  const tri = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
  const n = pts.length, pos = [], idx = [];
  pts.forEach(p => { const z = zLosa(el, p[0], p[1]); pos.push(p[0], z + el.e, -p[1]); });
  pts.forEach(p => { const z = zLosa(el, p[0], p[1]); pos.push(p[0], z, -p[1]); });
  tri.forEach(t => { idx.push(t[0], t[1], t[2]); idx.push(n + t[2], n + t[1], n + t[0]); });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, n + i, j, j, n + i, n + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function geoTecho2(el) {
  const L = el.L / 2, A = el.A / 2, h = el.hc;
  const v = [[-L, -A, 0], [L, -A, 0], [L, A, 0], [-L, A, 0], [-L, 0, h], [L, 0, h]];
  const pos = v.flatMap(p => [p[0], p[2], -p[1]]);
  const idx = [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 0, 4, 3, 1, 2, 5, 0, 3, 2, 0, 2, 1];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function malla(el) {
  const elegido = el.id === sel; let m;
  if (el.t === 'linea') {
    const g = new THREE.BufferGeometry().setFromPoints(el.pts.map(p => V(p[0], p[1], (p[2] || 0) + 0.01)));
    m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: elegido ? 0xffb02e : (S.mats[el.mat] || {}).c || '#5fb3ff' }));
  } else {
    let g;
    if (el.t === 'caja') g = new THREE.BoxGeometry(el.L, el.H, el.A);
    else if (el.t === 'cil') g = new THREE.CylinderGeometry(el.D / 2, el.D / 2, el.H, 40);
    else if (el.t === 'viga') g = new THREE.BoxGeometry(el.b, el.h, largoV(el));
    else if (el.t === 'losa') g = geoLosa(el);
    else if (el.t === 'techo2') g = geoTecho2(el);
    m = new THREE.Mesh(g, material(el, elegido)); m.castShadow = !el.hueco; m.receiveShadow = true;
    if (el.t === 'caja' || el.t === 'cil') { m.position.copy(V(el.x, el.y, el.z + el.H / 2)); m.rotation.y = (el.giro || 0) * Math.PI / 180; }
    else if (el.t === 'techo2') { m.position.copy(V(el.x, el.y, el.z)); m.rotation.y = (el.giro || 0) * Math.PI / 180; }
    else if (el.t === 'viga') { const a = V(...el.p1), b = V(...el.p2); m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); }
    if (elegido) { const ed = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: 0xffb02e })); m.add(ed); }
  }
  m.userData.id = el.id; return m;
}
function construye() {
  grupo.children.slice().forEach(o => { grupo.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); }); });
  S.elems.forEach(el => { if (el.oculto) return; try { grupo.add(malla(el)); } catch (e) { console.warn(e); } });
  // suelo: 0 opaco, 1 transparente (para ver lo enterrado), 2 oculto
  if (suelo) E.remove(suelo); if (grilla) E.remove(grilla);
  const b = limites(), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, tam = Math.max(40, (b[2] - b[0]) * 2.5, (b[3] - b[1]) * 2.5);
  suelo = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), new THREE.MeshStandardMaterial({ color: 0x7f9f5e, roughness: 1, transparent: S.suelo.modo === 1, opacity: S.suelo.modo === 1 ? 0.35 : 1, depthWrite: S.suelo.modo !== 1 }));
  suelo.rotation.x = -Math.PI / 2; suelo.position.copy(V(cx, cy, S.suelo.cota - 0.002)); suelo.receiveShadow = true; suelo.visible = S.suelo.modo !== 2; E.add(suelo);
  grilla = new THREE.GridHelper(Math.ceil(tam), Math.ceil(tam), 0x55605a, 0x3f4a44); grilla.position.copy(V(Math.round(cx), Math.round(cy), S.suelo.cota + 0.003)); grilla.material.transparent = true; grilla.material.opacity = 0.35; E.add(grilla);
  sol.target.position.copy(V(cx, cy, 0)); sol.position.copy(V(cx + 25, cy - 20, 45));
}
function limites() {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  const ad = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
  S.elems.forEach(el => { if (el.pts) el.pts.forEach(p => ad(p[0], p[1])); else if (el.p1) { ad(el.p1[0], el.p1[1]); ad(el.p2[0], el.p2[1]); } else { const r = Math.max(el.L || el.D || 1, el.A || el.D || 1) / 2; ad(el.x - r, el.y - r); ad(el.x + r, el.y + r); } });
  if (!isFinite(b[0])) b = [-5, -5, 5, 5]; return b;
}
function encuadra(v) {
  const b = limites(), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, d = Math.max(8, b[2] - b[0], b[3] - b[1]);
  const t = V(cx, cy, 1); ctl.target.copy(t);
  const o = { '3d': [d * 0.9, -d * 0.9, d * 0.75], planta: [0, -0.01, d * 1.5], frente: [0, -d * 1.4, d * 0.25], lado: [d * 1.4, 0, d * 0.25] }[v || '3d'];
  C.position.copy(V(cx + o[0], cy + o[1], 1 + o[2])); ctl.update();
}

// ---------- tocar en el lienzo según la herramienta ----------
let puntos = [], marca = null, medida = null;
function puntoSnap(p) {
  let best = null, bd = 0.3;
  S.elems.forEach(el => { const L = el.pts || (el.p1 ? [el.p1, el.p2] : []); L.forEach(q => { const d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d < bd) { bd = d; best = q; } }); });
  return best ? { x: best[0], y: best[1], z: best[2], imantado: true } : { x: SN(p.x), y: SN(p.y) };
}
function tap(e) {
  if (herr === 'elegir' || herr === 'mover' || herr === 'levantar') { const h = toca(e); sel = h ? h.object.userData.id : null; construye(); panel(); if (h) aviso(medidaTxt(buscar(sel))); return; }
  if (herr === 'medir') {
    const h = toca(e); let p; if (h) p = { x: h.point.x, y: -h.point.z, z: h.point.y }; else { const q = enPlano(e, S.cota); if (!q) return; p = { ...puntoSnap(q), z: S.cota }; }
    puntos.push(p); dibujaPuntos();
    if (puntos.length === 2) { const [a, b] = puntos, dh = Math.hypot(b.x - a.x, b.y - a.y), dz = b.z - a.z; medida = { a, b, txt: `${f2(Math.hypot(dh, dz))} m` }; aviso(`Distancia ${f2(Math.hypot(dh, dz))} m · horizontal ${f2(dh)} m · desnivel ${f2(dz)} m`); puntos = []; }
    return;
  }
  const q = enPlano(e, S.cota); if (!q) return; const p = puntoSnap(q);
  if (herr === 'caja' || herr === 'hueco') { snap(); const el = herr === 'hueco' ? { id: id(), t: 'caja', nombre: 'Excavación', mat: 'excav', hueco: true, x: p.x, y: p.y, z: S.cota - 1.5, L: 2, A: 2, H: 1.5, giro: 0 } : { id: id(), t: 'caja', nombre: 'Caja', mat: 'h20', x: p.x, y: p.y, z: S.cota, L: 1, A: 1, H: 1, giro: 0 }; S.elems.push(el); sel = el.id; herramienta('levantar'); cambia(); aviso('Arrastre la pieza hacia arriba o abajo para darle altura.'); return; }
  if (herr === 'cil') { snap(); const el = { id: id(), t: 'cil', nombre: 'Cilindro', mat: 'h20', x: p.x, y: p.y, z: S.cota, D: 1, H: 1 }; S.elems.push(el); sel = el.id; herramienta('levantar'); cambia(); return; }
  if (herr === 'viga') {
    puntos.push({ x: p.x, y: p.y, z: p.z != null ? p.z : S.cota }); dibujaPuntos();
    if (puntos.length === 2) { snap(); const [a, b] = puntos; const el = { id: id(), t: 'viga', nombre: 'Viga', mat: 'pino2x6', p1: [a.x, a.y, a.z], p2: [b.x, b.y, b.z], b: 0.045, h: 0.14 }; S.elems.push(el); sel = el.id; puntos = []; dibujaPuntos(); cambia(); aviso(`Viga de ${f2(largoV(el))} m. Toque dos puntos para otra.`); }
    else aviso('Toque el segundo punto de la viga.');
    return;
  }
  if (herr === 'losa') {
    if (puntos.length >= 3 && Math.hypot(p.x - puntos[0].x, p.y - puntos[0].y) < 0.3) { cierraLosa(); return; }
    puntos.push({ x: p.x, y: p.y }); dibujaPuntos(); aviso(`${puntos.length} puntos. Toque el primero para cerrar, o escriba C.`);
  }
}
function cierraLosa() {
  if (puntos.length < 3) return; snap();
  const el = { id: id(), t: 'losa', nombre: 'Losa', mat: 'h25', pts: puntos.map(p => [p.x, p.y]), z: S.cota, e: 0.1, pend: 0, dir: 0 };
  S.elems.push(el); sel = el.id; puntos = []; dibujaPuntos(); herramienta('levantar'); cambia(); aviso('Listo. Arrastre hacia arriba para levantarla.');
}
function dibujaPuntos() {
  ayuda.children.slice().forEach(o => ayuda.remove(o));
  const pts = puntos.map(p => V(p.x, p.y, (p.z != null ? p.z : S.cota) + 0.02));
  if (medida) pts.length || ayuda.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(medida.a.x, medida.a.y, medida.a.z), V(medida.b.x, medida.b.y, medida.b.z)]), new THREE.LineBasicMaterial({ color: 0xffb02e })));
  if (pts.length > 1) ayuda.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffb02e })));
  pts.forEach(p => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb02e })); m.position.copy(p); ayuda.add(m); });
}
function etiquetas() {
  const cont = $('etq'); if (!medida) { cont.innerHTML = ''; return; }
  const m = V((medida.a.x + medida.b.x) / 2, (medida.a.y + medida.b.y) / 2, (medida.a.z + medida.b.z) / 2).project(C);
  if (m.z > 1) { cont.innerHTML = ''; return; }
  cont.innerHTML = `<span style="left:${(m.x + 1) / 2 * lienzo.clientWidth}px;top:${(1 - m.y) / 2 * lienzo.clientHeight}px">${esc(medida.txt)}</span>`;
}

// ---------- herramientas, vistas y avisos ----------
const AYUDA = { elegir: 'Toque una pieza para verla y editarla. Un dedo gira, dos dedos acercan y desplazan.', mover: 'Toque una pieza y arrástrela por el suelo.', levantar: 'Toque una pieza y arrastre hacia arriba o abajo, como PULSARTIRAR.', caja: 'Toque el suelo donde va la caja.', cil: 'Toque el suelo donde va el cilindro.', viga: 'Toque el primer punto de la viga. Se imanta a los vértices.', losa: 'Toque los vértices de la polilínea. Toque el primero para cerrarla.', hueco: 'Toque donde va la excavación. Se muestra en rojo y suma metros cúbicos.', medir: 'Toque dos puntos para medir la distancia y el desnivel.', suelo: '' };
function herramienta(h) {
  if (h === 'suelo') { S.suelo.modo = (S.suelo.modo + 1) % 3; cambia(); aviso(['Suelo normal', 'Suelo transparente: se ve lo enterrado', 'Suelo oculto'][S.suelo.modo]); return; }
  herr = h; puntos = []; medida = h === 'medir' ? null : medida; dibujaPuntos();
  document.querySelectorAll('#herr [data-h]').forEach(b => b.setAttribute('aria-pressed', b.dataset.h === h));
  aviso(AYUDA[h]);
}
document.querySelectorAll('#herr [data-h]').forEach(b => b.addEventListener('click', () => herramienta(b.dataset.h)));
document.querySelectorAll('#vistas [data-v]').forEach(b => b.addEventListener('click', () => encuadra(b.dataset.v)));
let tAviso; function aviso(t) { const a = $('aviso'); a.textContent = t || ''; a.hidden = !t; clearTimeout(tAviso); tAviso = setTimeout(() => { a.hidden = true; }, 5000); }
const buscar = i => S.elems.find(e => e.id === i);

// ---------- panel de propiedades ----------
const TIPOS = { caja: 'Caja', cil: 'Cilindro', viga: 'Viga', losa: 'Polilínea levantada', techo2: 'Techo a dos aguas', linea: 'Línea del DXF' };
function campo(lbl, key, val, paso) { return `<div class="fila"><label for="f_${key}">${lbl}</label><input id="f_${key}" data-k="${key}" type="number" step="${paso || 0.01}" inputmode="decimal" value="${Math.round(val * 1000) / 1000}"></div>`; }
function panel() {
  const p = $('panel'), el = sel && buscar(sel);
  if (!el) {
    p.hidden = false;
    p.innerHTML = `<h2>${esc(S.nombre)}</h2>
<div class="fila"><label for="f_nombre">Nombre</label><input id="f_nombre" data-g="nombre" type="text" value="${esc(S.nombre)}" style="font-size:16px"></div>
${campo('Cota de trabajo', 'cota', S.cota)}${campo('Cota del suelo', 'sueloc', S.suelo.cota)}${campo('Paso (imán)', 'paso', S.paso)}
<p style="color:var(--sua);font-size:14px;margin:8px 0 0">${S.elems.length} piezas. Las piezas nuevas se dibujan en la cota de trabajo.${S.origen[0] || S.origen[1] ? `<br>Origen de coordenadas: E ${f2(S.origen[0])} · N ${f2(S.origen[1])}` : ''}</p>`;
    p.querySelector('#f_nombre').addEventListener('change', e => { snap(); S.nombre = e.target.value || 'Proyecto'; cambia(); });
    p.querySelectorAll('input[data-k]').forEach(i => i.addEventListener('change', () => { const v = parseFloat(i.value); if (!isFinite(v)) return; snap(); if (i.dataset.k === 'cota') S.cota = v; if (i.dataset.k === 'sueloc') S.suelo.cota = v; if (i.dataset.k === 'paso') S.paso = Math.max(0.001, v); cambia(); }));
    return;
  }
  const mOpts = Object.entries(S.mats).map(([k, m]) => `<option value="${k}"${k === el.mat ? ' selected' : ''}>${esc(m.n)}</option>`).join('');
  let f = '';
  if (el.t === 'caja') f = `<div class="dos">${campo('X', 'x', el.x)}${campo('Y', 'y', el.y)}${campo('Cota', 'z', el.z)}</div>` + campo('Largo', 'L', el.L) + campo('Ancho', 'A', el.A) + campo('Alto', 'H', el.H) + campo('Giro °', 'giro', el.giro || 0, 1);
  if (el.t === 'cil') f = `<div class="dos">${campo('X', 'x', el.x)}${campo('Y', 'y', el.y)}${campo('Cota', 'z', el.z)}</div>` + campo('Diámetro', 'D', el.D) + campo('Alto', 'H', el.H);
  if (el.t === 'techo2') f = `<div class="dos">${campo('X', 'x', el.x)}${campo('Y', 'y', el.y)}${campo('Cota', 'z', el.z)}</div>` + campo('Largo', 'L', el.L) + campo('Ancho', 'A', el.A) + campo('Cumbrera', 'hc', el.hc) + campo('Giro °', 'giro', el.giro || 0, 1);
  if (el.t === 'viga') f = `<div class="dos">${campo('X1', 'p1.0', el.p1[0])}${campo('Y1', 'p1.1', el.p1[1])}${campo('Z1', 'p1.2', el.p1[2])}</div><div class="dos">${campo('X2', 'p2.0', el.p2[0])}${campo('Y2', 'p2.1', el.p2[1])}${campo('Z2', 'p2.2', el.p2[2])}</div>` + campo('Ancho', 'b', el.b, 0.005) + campo('Alto', 'h', el.h, 0.005);
  if (el.t === 'losa') f = campo('Cota', 'z', el.z) + campo('Espesor', 'e', el.e) + campo('Pendiente %', 'pend', el.pend || 0, 0.5) + campo('Dirección °', 'dir', el.dir || 0, 5);
  const q = cantidad(el), m = S.mats[el.mat] || { u: 'un', p: 0 };
  p.hidden = false;
  p.innerHTML = `<h2><span>${esc(TIPOS[el.t] || el.t)}</span><button class="sec" id="pCerrar" aria-label="Cerrar">✕</button></h2>
<div class="fila"><label for="f_nom">Nombre</label><input id="f_nom" type="text" value="${esc(el.nombre || '')}"></div>
${el.t !== 'linea' ? `<div class="fila"><label for="f_mat">Material</label><select id="f_mat">${mOpts}</select></div>` : ''}
${f}
<p style="margin:8px 0 0;color:var(--sua);font-size:14px">${esc(medidaTxt(el))}${el.t !== 'linea' ? `<br>Cantidad: <b style="color:var(--ink)">${f2(q)} ${UN[m.u]}</b> · ${CL(q * m.p)}` : ''}</p>
<div class="acc">${el.t === 'linea' && el.pts.length > 2 ? '<button class="pri" id="aLosa">Convertir en polilínea</button>' : ''}<button class="sec" id="aDup">Duplicar</button>${['caja', 'techo2'].includes(el.t) ? '<button class="sec" id="aGir">Girar 90°</button>' : ''}<button class="sec" id="aHue">${el.hueco ? 'Quitar hueco' : 'Hacer hueco'}</button><button class="sec" id="aBor">Borrar</button></div>`;
  $('pCerrar').addEventListener('click', () => { sel = null; construye(); panel(); });
  $('f_nom').addEventListener('change', e => { snap(); el.nombre = e.target.value; cambia(); });
  if ($('f_mat')) $('f_mat').addEventListener('change', e => { snap(); el.mat = e.target.value; cambia(); });
  p.querySelectorAll('input[data-k]').forEach(i => i.addEventListener('change', () => {
    const v = parseFloat(i.value); if (!isFinite(v)) return; snap(); const k = i.dataset.k;
    if (k.includes('.')) { const [a, j] = k.split('.'); el[a][+j] = v; } else el[k] = ['L', 'A', 'H', 'D', 'e', 'b', 'h', 'hc'].includes(k) ? Math.max(0.005, v) : v;
    cambia();
  }));
  $('aDup').addEventListener('click', () => duplica(el, 0.5, 0.5));
  $('aBor').addEventListener('click', () => { snap(); S.elems = S.elems.filter(x => x !== el); sel = null; cambia(); });
  $('aHue').addEventListener('click', () => { snap(); el.hueco = !el.hueco; if (el.hueco) el.mat = 'excav'; cambia(); });
  if ($('aGir')) $('aGir').addEventListener('click', () => { snap(); el.giro = ((el.giro || 0) + 90) % 360; cambia(); });
  if ($('aLosa')) $('aLosa').addEventListener('click', () => { snap(); el.t = 'losa'; el.z = el.pts[0][2] || S.cota; el.pts = el.pts.map(p => [p[0], p[1]]); if (Math.hypot(el.pts[0][0] - el.pts[el.pts.length - 1][0], el.pts[0][1] - el.pts[el.pts.length - 1][1]) < 0.05) el.pts.pop(); el.e = 0.1; el.pend = 0; el.dir = 0; el.mat = 'h25'; herramienta('levantar'); cambia(); });
}
function duplica(el, dx, dy) { snap(); const c = JSON.parse(JSON.stringify(el)); c.id = id(); desplaza(c, dx, dy, 0); S.elems.push(c); sel = c.id; cambia(); }

// ---------- cantidades y presupuesto ----------
function cantidades() {
  const g = {};
  S.elems.forEach(el => { if (el.t === 'linea') return; const k = el.hueco ? 'excav' : el.mat; const q = el.hueco ? volumen(el) : cantidad(el); (g[k] = g[k] || { q: 0, n: 0 }).q += q; g[k].n++; });
  const filas = Object.entries(g).map(([k, v]) => ({ k, m: S.mats[k] || { n: k, u: 'un', p: 0 }, ...v }));
  const tot = filas.reduce((s, f) => s + f.q * f.m.p, 0);
  const c = $('cant'); c.hidden = false;
  c.innerHTML = `<h2>Cantidades · ${esc(S.nombre)}<button class="sec" id="cCerrar">Cerrar</button></h2>
<p style="color:var(--sua);margin:0 0 8px">Se calculan solas desde el modelo. Puede cambiar el precio unitario; queda guardado en el proyecto.</p>
<div style="overflow-x:auto"><table><thead><tr><th>Material</th><th class="n">Piezas</th><th class="n">Cantidad</th><th class="n">Precio unitario</th><th class="n">Total</th></tr></thead><tbody>
${filas.map(f => `<tr><td>${esc(f.m.n)}</td><td class="n">${f.n}</td><td class="n">${f2(f.q)} ${UN[f.m.u]}</td><td class="n"><input type="number" inputmode="numeric" data-m="${f.k}" value="${f.m.p}"></td><td class="n">${CL(f.q * f.m.p)}</td></tr>`).join('')}
</tbody></table></div><div class="tot">Total materiales ${CL(tot)}</div>
<div class="acc"><button class="pri" id="cCsv">Descargar planilla (CSV)</button></div>
<p style="color:var(--sua);font-size:14px">Madera en metros lineales: divida por el largo de la pieza (3,20 o 4,00 m) y sume pérdida. Son cantidades de referencia.</p>`;
  $('cCerrar').addEventListener('click', () => { c.hidden = true; });
  c.querySelectorAll('input[data-m]').forEach(i => i.addEventListener('change', () => { const v = parseFloat(i.value); if (!isFinite(v)) return; snap(); S.mats[i.dataset.m].p = v; guarda(); cantidades(); panel(); }));
  $('cCsv').addEventListener('click', () => { const t = 'Material;Piezas;Cantidad;Unidad;Precio;Total\n' + filas.map(f => [f.m.n, f.n, f2(f.q), UN[f.m.u], f.m.p, Math.round(f.q * f.m.p)].join(';')).join('\n') + `\nTotal;;;;;${Math.round(tot)}`; baja2(new Blob(['\ufeff' + t], { type: 'text/csv' }), nombreArch('csv')); });
}
$('bCant').addEventListener('click', cantidades);

// ---------- abrir, guardar, exportar ----------
function nombreArch(ext) { return (S.nombre || 'modelo').replace(/[^\wáéíóúñÁÉÍÓÚÑ -]/g, '').trim().replace(/\s+/g, '_') + '.' + ext; }
function baja2(blob, nombre) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
$('bGuardar').addEventListener('click', () => baja2(new Blob([JSON.stringify(S)], { type: 'application/json' }), nombreArch('modelo.json')));
$('bAbrir').addEventListener('click', () => $('archivo').click());
$('archivo').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; const t = await f.text(); e.target.value = '';
  try {
    if (/\.dxf$/i.test(f.name)) { snap(); const n = leeDxf(t, f.name.replace(/\.dxf$/i, '')); cambia(); encuadra('planta'); aviso(`${n} contornos y líneas del DXF. Toque uno cerrado y use Convertir en polilínea, luego Levantar.`); }
    else { const o = JSON.parse(t); if (!o.elems) throw 0; snap(); S = Object.assign(nuevo(o.nombre), o); S.mats = Object.assign(JSON.parse(JSON.stringify(MATS0)), o.mats || {}); sel = null; cambia(); encuadra('3d'); }
  } catch (err) { aviso('No se pudo abrir ese archivo.'); }
});
function menu(items) { const m = $('menu'); m.innerHTML = items.map((it, i) => `<button data-i="${i}">${esc(it[0])}</button>`).join(''); m.hidden = false; m.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { m.hidden = true; items[+b.dataset.i][1](); })); }
document.addEventListener('pointerdown', e => { const m = $('menu'); if (!m.hidden && !m.contains(e.target) && !e.target.closest('#bExportar,#bEjemplos')) m.hidden = true; }, true);
$('bExportar').addEventListener('click', () => menu([
  ['GLB (ver en el celular, Blender, visores web)', () => new THREE.GLTFExporter().parse(grupo, r => baja2(new Blob([r], { type: 'model/gltf-binary' }), nombreArch('glb')), { binary: true })],
  ['OBJ (Tinkercad, SketchUp, casi cualquier programa)', () => baja2(new Blob([new THREE.OBJExporter().parse(grupo)], { type: 'text/plain' }), nombreArch('obj'))],
  ['Proyecto de Modelo (.json)', () => $('bGuardar').click()],
  ['Imagen de la vista (PNG)', () => { R.render(E, C); R.domElement.toBlob(b => baja2(b, nombreArch('png'))); }]
]));
$('bEjemplos').addEventListener('click', () => menu([['Cobertizo de la tía', () => carga(ejCobertizo())], ['Estanque semienterrado', () => carga(ejEstanque())], ['Proyecto vacío', () => carga(nuevo('Proyecto nuevo'))]]));
function carga(o) { snap(); S = o; sel = null; cambia(); encuadra('3d'); }
$('bAtras').addEventListener('click', () => { if (!pasado.length) return; futuro.push(JSON.stringify(S)); S = JSON.parse(pasado.pop()); sel = null; cambia(); });
$('bRehacer').addEventListener('click', () => { if (!futuro.length) return; pasado.push(JSON.stringify(S)); S = JSON.parse(futuro.pop()); sel = null; cambia(); });
$('bTema').addEventListener('click', () => { document.documentElement.classList.toggle('claro'); try { localStorage.setItem('modelo-tema', document.documentElement.classList.contains('claro') ? 'claro' : ''); } catch (e) { } fondo(); });
try { if (localStorage.getItem('modelo-tema') === 'claro') { document.documentElement.classList.add('claro'); fondo(); } } catch (e) { }

// ---------- lector DXF (LINE, LWPOLYLINE, POLYLINE) ----------
function leeDxf(txt, nombre) {
  const L = txt.split(/\r?\n/), segs = [], polys = []; let i = 0;
  const par = () => { const c = parseInt(L[i]); const v = (L[i + 1] || '').trim(); i += 2; return [c, v]; };
  while (i < L.length - 1) {
    const [c, v] = par(); if (c !== 0) continue;
    if (v === 'LINE') { const o = {}; while (i < L.length - 1 && parseInt(L[i]) !== 0) { const [k, w] = par(); o[k] = parseFloat(w); } segs.push([[o[10], o[20], o[30] || 0], [o[11], o[21], o[31] || 0]]); }
    else if (v === 'LWPOLYLINE') { const pts = []; let cerr = false, el = 0; while (i < L.length - 1 && parseInt(L[i]) !== 0) { const [k, w] = par(); if (k === 10) pts.push([parseFloat(w), 0, 0]); if (k === 20) pts[pts.length - 1][1] = parseFloat(w); if (k === 70) cerr = (parseInt(w) & 1) === 1; if (k === 38) el = parseFloat(w); } pts.forEach(p => p[2] = el); polys.push({ pts, cerr }); }
    else if (v === 'POLYLINE') { const pts = []; let cerr = false; while (i < L.length - 1 && parseInt(L[i]) !== 0) { const [k, w] = par(); if (k === 70) cerr = (parseInt(w) & 1) === 1; } while (i < L.length - 1) { const [c2, v2] = par(); if (c2 === 0 && v2 === 'VERTEX') { const p = [0, 0, 0]; while (i < L.length - 1 && parseInt(L[i]) !== 0) { const [k, w] = par(); if (k === 10) p[0] = parseFloat(w); if (k === 20) p[1] = parseFloat(w); if (k === 30) p[2] = parseFloat(w); } pts.push(p); } else if (c2 === 0 && v2 === 'SEQEND') break; } polys.push({ pts, cerr }); }
  }
  // une líneas sueltas en cadenas (CamToPlan exporta líneas)
  const tol = 0.03, cad = []; const usados = new Set();
  const igual = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;
  segs.forEach((s, k) => {
    if (usados.has(k)) return; usados.add(k); let ch = [s[0], s[1]], crece = true;
    while (crece) { crece = false; segs.forEach((t, j) => { if (usados.has(j)) return; const fin = ch[ch.length - 1], ini = ch[0]; if (igual(fin, t[0])) { ch.push(t[1]); usados.add(j); crece = true; } else if (igual(fin, t[1])) { ch.push(t[0]); usados.add(j); crece = true; } else if (igual(ini, t[1])) { ch.unshift(t[0]); usados.add(j); crece = true; } else if (igual(ini, t[0])) { ch.unshift(t[1]); usados.add(j); crece = true; } }); }
    const cerr = ch.length > 3 && igual(ch[0], ch[ch.length - 1]); if (cerr) ch.pop(); cad.push({ pts: ch, cerr });
  });
  const todas = polys.concat(cad).filter(p => p.pts.length > 1);
  // coordenadas grandes (UTM): se trasladan a un origen local y se guarda el origen
  let mx = Infinity, my = Infinity; todas.forEach(p => p.pts.forEach(q => { mx = Math.min(mx, q[0]); my = Math.min(my, q[1]); }));
  let ox = 0, oy = 0; if (Math.abs(mx) > 5000 || Math.abs(my) > 5000) { ox = Math.floor(mx); oy = Math.floor(my); S.origen = [ox, oy]; }
  const z0 = Math.min(...todas.flatMap(p => p.pts.map(q => q[2] || 0)));
  todas.forEach((p, k) => S.elems.push({ id: id(), t: 'linea', nombre: `${nombre} ${p.cerr ? 'contorno' : 'línea'} ${k + 1}`, mat: 'dxf', pts: (p.cerr ? p.pts.concat([p.pts[0]]) : p.pts).map(q => [q[0] - ox, q[1] - oy, S.cota + (Math.abs(z0) < 3 ? 0 : (q[2] || 0) - z0)]) }));
  return todas.length;
}

// ---------- comandos (como en Planos) ----------
function comando(txt) {
  const t = txt.trim().toUpperCase().split(/\s+/), c = t[0], n = t.slice(1).map(x => parseFloat(x.replace(',', '.'))), el = sel && buscar(sel);
  const ok = v => v.every(isFinite);
  if (['CA', 'CAJA'].includes(c)) { if (n.length >= 3 && ok(n)) { snap(); const k = { id: id(), t: 'caja', nombre: 'Caja', mat: 'h20', x: SN(ctl.target.x), y: SN(-ctl.target.z), z: S.cota, L: n[0], A: n[1], H: n[2], giro: 0 }; S.elems.push(k); sel = k.id; cambia(); } else herramienta('caja'); return; }
  if (['CI', 'CIL'].includes(c)) { if (n.length >= 2 && ok(n)) { snap(); const k = { id: id(), t: 'cil', nombre: 'Cilindro', mat: 'h20', x: SN(ctl.target.x), y: SN(-ctl.target.z), z: S.cota, D: n[0], H: n[1] }; S.elems.push(k); sel = k.id; cambia(); } else herramienta('cil'); return; }
  if (['VI', 'VIGA'].includes(c)) return herramienta('viga');
  if (['PL', 'POL'].includes(c)) return herramienta('losa');
  if (c === 'C' && herr === 'losa') return cierraLosa();
  if (['ME', 'MEDIR'].includes(c)) return herramienta('medir');
  if (['HU', 'HUECO'].includes(c)) return herramienta('hueco');
  if (!el && ['LE', 'LEV', 'MOV', 'M', 'COTA', 'Z', 'CO', 'COPIA', 'BO', 'BORRA', 'GI', 'GIRA'].includes(c)) return aviso('Primero toque una pieza.');
  if (['LE', 'LEV'].includes(c)) { if (n.length && ok(n)) { snap(); const h = n[0]; if (el.t === 'caja' || el.t === 'cil') el.H = h; else if (el.t === 'losa') el.e = h; else if (el.t === 'techo2') el.hc = h; else if (el.t === 'viga') { el.h = h; } cambia(); } else herramienta('levantar'); return; }
  if (['M', 'MOV'].includes(c)) { if (n.length >= 2 && ok(n)) { snap(); desplaza(el, n[0], n[1], n[2] || 0); cambia(); } else herramienta('mover'); return; }
  if (['Z', 'COTA'].includes(c) && n.length && ok(n)) { snap(); desplaza(el, 0, 0, n[0] - baseZ(el)); cambia(); return; }
  if (['CO', 'COPIA'].includes(c)) return duplica(el, ok(n) && n.length >= 2 ? n[0] : 1, ok(n) && n.length >= 2 ? n[1] : 0);
  if (['BO', 'BORRA'].includes(c)) { snap(); S.elems = S.elems.filter(x => x !== el); sel = null; cambia(); return; }
  if (['GI', 'GIRA'].includes(c) && n.length && ok(n)) { snap(); el.giro = ((el.giro || 0) + n[0]) % 360; cambia(); return; }
  aviso('Comandos: CAJA L A H · CIL D H · VIGA · PL · LEV h · MOV dx dy · COTA z · COPIA dx dy · GIRA ° · BORRA · MEDIR · HUECO');
}
$('cmdOk').addEventListener('click', () => { comando($('cmdIn').value); $('cmdIn').value = ''; });
$('cmdIn').addEventListener('keydown', e => { if (e.key === 'Enter') { comando(e.target.value); e.target.value = ''; } });
document.querySelectorAll('#cmd [data-c]').forEach(b => b.addEventListener('click', () => comando(b.dataset.c)));
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); $(e.shiftKey ? 'bRehacer' : 'bAtras').click(); } if (e.key === 'Escape') { puntos = []; dibujaPuntos(); herramienta('elegir'); } if ((e.key === 'Delete' || e.key === 'Backspace') && sel) comando('BORRA'); });

// ---------- ejemplos ----------
function ejCobertizo() {
  const o = nuevo('Cobertizo de la tía'), A = o.elems, P = [[0, 0], [0, 4.52], [2.0, 4.52], [2.0, 1.95], [5.55, 1.95], [5.55, 3.32], [8.9, 3.32], [8.9, 3.5], [11.84, 3.47], [11.48, 0.31]];
  const RAD = [[5.55, 0.15], [5.55, 3.32], [8.9, 3.32], [8.9, 3.5], [11.84, 3.47], [11.48, 0.31]];
  const hR = y => 2.52 + 0.10 * y, FT = 3.05, FB = 2.25, ad = e => A.push(Object.assign({ id: id() }, e));
  ad({ t: 'caja', nombre: 'Muro del vecino', mat: 'muro', x: 6.15, y: -0.14, z: 0, L: 13.5, A: 0.25, H: 2.45, giro: 0 });
  ad({ t: 'caja', nombre: 'Casa', mat: 'casa', x: 5.45, y: 6.16, z: 0, L: 6.9, A: 5.68, H: 3.2, giro: 0 });
  ad({ t: 'caja', nombre: 'Casa, parte de atrás', mat: 'casa', x: 3.775, y: 2.635, z: 0, L: 3.55, A: 1.37, H: 3.0, giro: 0 });
  ad({ t: 'techo2', nombre: 'Techo de la casa', mat: 'tejado', x: 5.45, y: 6.16, z: 3.2, L: 7.4, A: 6.4, hc: 2.8, giro: 0 });
  [[11.48, 0.31, 1], [11.84, 3.47, 1], [0, 4.52, 0], [0, 2.26, 0]].forEach(([x, y, f], k) => {
    ad({ t: 'caja', nombre: `Dado ${k + 1}`, mat: 'h20', x, y, z: -0.48, L: 0.4, A: 0.4, H: 0.6, giro: 0 });
    const top = hR(y) - 0.19; ad(f ? { t: 'caja', nombre: `Pilar frente ${k + 1}`, mat: 'pino4x4', x, y, z: 0.12, L: 0.09, A: 0.09, H: top - 0.12, giro: 0 } : { t: 'cil', nombre: `Polín patio ${k - 1}`, mat: 'polin', x, y, z: 0.12, D: 0.12, H: top - 0.12 });
  });
  const viga = (p, q, nom, mat, b, h, dz) => ad({ t: 'viga', nombre: nom, mat, p1: [p[0], p[1], hR(p[1]) + dz], p2: [q[0], q[1], hR(q[1]) + dz], b, h });
  P.forEach((p, k) => viga(p, P[(k + 1) % P.length], `Viga contorno ${k + 1}`, 'pino2x8', 0.045, 0.19, -0.095));
  viga([0, 2.26], [2, 2.26], 'Viga intermedia patio', 'pino2x8', 0.045, 0.19, -0.095);
  const yr = x => { const ys = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if ((p[0] - x) * (q[0] - x) < 0) ys.push(p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])); }); return ys.sort((a, b) => a - b); };
  let n = 1; for (let x = 0.6; x < 11.8; x += 0.6) { const ys = yr(x); for (let j = 0; j + 1 < ys.length; j += 2) viga([x, ys[j]], [x, ys[j + 1]], `Viga de techo ${n++}`, 'pino2x6', 0.045, 0.14, -0.07); }
  ad({ t: 'losa', nombre: 'Membrana hidrófuga', mat: 'membrana', pts: P.map(p => p.slice()), z: 2.52 + 0.005, e: 0.002, pend: 10, dir: 90 });
  ad({ t: 'losa', nombre: 'Zinc', mat: 'zinc', pts: P.map(p => p.slice()), z: 2.52 + 0.03, e: 0.02, pend: 10, dir: 90 });
  ad({ t: 'losa', nombre: 'Cielo terciado ranurado', mat: 'terciado', pts: RAD.map(p => p.slice()), z: 2.52 - 0.17, e: 0.009, pend: 10, dir: 90 });
  // frente con teja: caras inclinadas con el borde de arriba horizontal
  const faldon = (p, q, nom) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L, o = 0.3; /* normal hacia afuera para este orden de puntos */ const pts = [[p[0], p[1]], [q[0], q[1]], [q[0] + nx * o, q[1] + ny * o], [p[0] + nx * o, p[1] + ny * o]]; const pend = (FT - FB) / o * 100, dir = Math.atan2(-ny, -nx) * 180 / Math.PI; const a = dir * Math.PI / 180; const z = FB - pend / 100 * (pts[3][0] * Math.cos(a) + pts[3][1] * Math.sin(a)); ad({ t: 'losa', nombre: nom, mat: 'teja', pts, z, e: 0.03, pend, dir }); };
  faldon([11.84, 3.47], [11.48, 0.31], 'Frente con teja'); faldon([8.9, 3.5], [11.84, 3.47], 'Frente con teja, costado');
  [[6.7, 1.0], [6.7, 2.5], [9.9, 1.0], [9.9, 2.6]].forEach(([x, y], k) => ad({ t: 'cil', nombre: `Foco LED ${k + 1}`, mat: 'led', x, y, z: hR(y) - 0.19, D: 0.17, H: 0.02 }));
  ad({ t: 'losa', nombre: 'Radier (etapa 2)', mat: 'h25', pts: RAD.map(p => p.slice()), z: 0, e: 0.1, pend: 0, dir: 0 });
  o.cota = 0; return o;
}
function ejEstanque() {
  const o = nuevo('Estanque semienterrado'), ad = e => o.elems.push(Object.assign({ id: id() }, e));
  ad({ t: 'cil', nombre: 'Excavación', mat: 'excav', hueco: true, x: 0, y: 0, z: -2.0, D: 7.2, H: 2.0 });
  ad({ t: 'cil', nombre: 'Radier de fundación', mat: 'h25', x: 0, y: 0, z: -2.0, D: 6.6, H: 0.2 });
  ad({ t: 'cil', nombre: 'Estanque 60 m³ (1,8 m enterrado)', mat: 'h25', x: 0, y: 0, z: -1.8, D: 6.2, H: 3.0 });
  ad({ t: 'cil', nombre: 'Agua (nivel máximo)', mat: 'agua', x: 0, y: 0, z: -1.6, D: 5.8, H: 2.3 });
  ad({ t: 'cil', nombre: 'Losa de tapa', mat: 'h25', x: 0, y: 0, z: 1.2, D: 6.4, H: 0.15 });
  ad({ t: 'caja', nombre: 'Escotilla', mat: 'acero', x: 1.6, y: 0, z: 1.35, L: 0.8, A: 0.8, H: 0.15, giro: 0 });
  const R = [[-8, -7], [8, -7], [8, 7], [-8, 7]];
  R.forEach((p, k) => { const q = R[(k + 1) % 4]; ad({ t: 'viga', nombre: `Cerco del recinto ${k + 1}`, mat: 'acero', p1: [p[0], p[1], 0.9], p2: [q[0], q[1], 0.9], b: 0.04, h: 1.8 }); });
  ad({ t: 'losa', nombre: 'Camino de acceso', mat: 'h20', pts: [[6, -1], [8, -1], [8, 1], [6, 1]], z: 0, e: 0.1, pend: 0, dir: 0 });
  o.suelo.modo = 1; return o;
}

// ---------- arranque ----------
try { const g = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (g && g.elems) { S = Object.assign(nuevo(g.nombre), g); S.mats = Object.assign(JSON.parse(JSON.stringify(MATS0)), g.mats || {}); } else S = ejCobertizo(); } catch (e) { S = ejCobertizo(); }
construye(); panel(); botones(); encuadra('3d'); aviso('Toque una pieza para editarla. Ejemplos trae el cobertizo y un estanque semienterrado.');
const rs = new ResizeObserver(() => { const w = lienzo.clientWidth, h = lienzo.clientHeight; R.setSize(w, h, false); C.aspect = w / h; C.updateProjectionMatrix(); }); rs.observe(lienzo);
(function bucle() { requestAnimationFrame(bucle); ctl.update(); R.render(E, C); etiquetas(); })();
window.__modelo = { get S() { return S; }, comando, carga, ejCobertizo, ejEstanque, leeDxf: (t, n) => { const r = leeDxf(t, n); cambia(); return r; }, cantidad, volumen };
})();
