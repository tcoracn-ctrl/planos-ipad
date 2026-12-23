// Imán (vértice, medio, cruce y línea) y lupa para dibujar fino
import Interaction from 'ol/interaction/Interaction'; import { reconoce, vueltaDe } from './forma.js';
export const NOM = { v: 'Vértice', x: 'Cruce', m: 'Punto medio', l: 'Sobre la línea', p: 'Perpendicular', o: 'Orto' };
const tramos = (g, f) => { const t = g.getType(), c = g.getCoordinates(); if (t === 'Point') f([c]); else if (t === 'MultiPoint') c.forEach(p => f([p])); else if (t === 'LineString') f(c); else if (t === 'MultiLineString' || t === 'Polygon') c.forEach(f); else if (t === 'MultiPolygon') c.forEach(p => p.forEach(f)); };
export function busca(fuentes, p, tol, op, salvo, ult) { // punto más conveniente cerca de p, en unidades del mapa
  const E = [p[0] - tol, p[1] - tol, p[0] + tol, p[1] + tol], S = [], d = q => Math.hypot(q[0] - p[0], q[1] - p[1]); let b = null, bd = tol; const prueba = (q, t) => { const k = d(q); if (k < bd) { bd = k; b = { c: [q[0], q[1]], t }; } };
  for (const s of fuentes) s.forEachFeatureInExtent(E, f => { if (f === salvo || salvo?.has?.(f)) return; tramos(f.getGeometry(), l => { if (op.v) for (const q of l) if (Math.abs(q[0] - p[0]) < tol && Math.abs(q[1] - p[1]) < tol) prueba(q, 'v'); for (let i = 1; i < l.length; i++) { const a = l[i - 1], c = l[i]; if (Math.max(a[0], c[0]) < E[0] || Math.min(a[0], c[0]) > E[2] || Math.max(a[1], c[1]) < E[1] || Math.min(a[1], c[1]) > E[3]) continue; const x = c[0] - a[0], y = c[1] - a[1], n = x * x + y * y; if (!n) continue; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / n)), q = [a[0] + t * x, a[1] + t * y]; if (d(q) < tol && S.length < 80) S.push([a, c, q]); } }); });
  if (op.x) for (let i = 0; i < S.length; i++) for (let j = 0; j < i; j++) { const [a, b2] = S[i], [c, e] = S[j], x1 = b2[0] - a[0], y1 = b2[1] - a[1], x2 = e[0] - c[0], y2 = e[1] - c[1], D = x1 * y2 - y1 * x2; if (Math.abs(D) < 1e-12) continue; const t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / D, u = ((c[0] - a[0]) * y1 - (c[1] - a[1]) * x1) / D; if (t > 1e-9 && t < 1 - 1e-9 && u > -1e-9 && u < 1 + 1e-9 || u > 1e-9 && u < 1 - 1e-9 && t > -1e-9 && t < 1 + 1e-9) prueba([a[0] + t * x1, a[1] + t * y1], 'x'); }
  if (op.m) for (const [a, c] of S) prueba([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], 'm');
  if (op.p && ult) for (const [a, c] of S) { const x = c[0] - a[0], y = c[1] - a[1], t = ((ult[0] - a[0]) * x + (ult[1] - a[1]) * y) / (x * x + y * y); if (t < 0 || t > 1) continue; const q = [a[0] + t * x, a[1] + t * y]; if (Math.hypot(q[0] - ult[0], q[1] - ult[1]) > tol / 4) prueba(q, 'p'); }
  if (!b && op.l) for (const [, , q] of S) prueba(q, 'l'); return b;
}
export class Guia extends Interaction { // va al final de la lista: corrige el punto antes de que lo reciba el dibujo
  constructor(o) { super(); this.o = o; this.pren = false; this.abajo = false; }
  handleEvent(e) { const o = this.o, oe = e.originalEvent, tp = oe?.pointerType; if (!/^(pointer(down|up|move|drag)|click|singleclick)$/.test(e.type)) return true; if (e.type === 'pointerdown' && !(e.activePointers?.length > 1)) this.multi = false; if (e.activePointers?.length > 1) this.multi = true; if (this.multi || (tp === 'touch' && o.lapiz())) { this.apaga(); return true; }
    if (e.type === 'pointerdown') { this.abajo = true; clearTimeout(this.t); if (tp !== 'mouse') this.t = setTimeout(() => { if (this.abajo) { this.pren = true; o.ve(this.ult); } }, 90); }
    const px = e.pixel, u = o.ultimo(); let h = busca2(e, o, this.abajo, u); if (!h && u && o.orto()) { const [x, y] = e.coordinate; h = { c: Math.abs(x - u[0]) > Math.abs(y - u[1]) ? [x, u[1]] : [u[0], y], t: 'o' }; } if (h) { e.coordinate = h.c.slice(); e.pixel = e.map.getPixelFromCoordinate(h.c); } this.ult = { c: e.coordinate.slice(0, 2), t: h?.t, px }; o.marca(h?.t === 'o' ? null : h);
    if (e.type === 'pointerdrag') { if (this.pren) o.ve(this.ult); } if (e.type === 'pointerup') this.apaga(tp !== 'mouse'); return true; }
  apaga(m = true) { clearTimeout(this.t); this.abajo = this.pren = false; this.o.oculta(); if (m) this.o.marca(null); }
  setMap(m) { if (!m) this.apaga(); super.setMap(m); }
}
const busca2 = (e, o, abajo, u) => { const op = o.opciones(); return op ? busca(o.fuentes(), e.coordinate, 16 * e.map.getView().getResolution(), op, abajo && e.type !== 'pointerdown' ? o.salvo() : null, u) : null; };
export function pintaLupa(mapa, caja, u, z = 3) { // copia el mapa ya dibujado, ampliado
  const c = caja.querySelector('canvas'), L = 156, k = Math.min(3, devicePixelRatio || 1); if (c.width !== L * k) c.width = c.height = L * k; const x = c.getContext('2d'), p = mapa.getPixelFromCoordinate(u.c); if (!p) return; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.fillStyle = '#171a19'; x.fillRect(0, 0, c.width, c.height);
  mapa.getViewport().querySelectorAll('.ol-layers canvas').forEach(q => { if (!q.width) return; const o = q.parentNode.style.opacity || q.style.opacity; x.globalAlpha = o === '' ? 1 : +o; const m = /matrix\(([^)]+)\)/.exec(q.style.transform), a = m ? m[1].split(',').map(Number) : [(parseFloat(q.style.width) || q.offsetWidth) / q.width, 0, 0, (parseFloat(q.style.height) || q.offsetHeight) / q.height, 0, 0]; x.setTransform(z * k, 0, 0, z * k, (L / 2 - p[0] * z) * k, (L / 2 - p[1] * z) * k); x.transform(...a); try { x.drawImage(q, 0, 0); } catch {} });
  x.globalAlpha = 1; x.setTransform(k, 0, 0, k, 0, 0); for (const [col, w] of [['rgba(0,0,0,.7)', 3], ['#fff', 1.2]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (const [a, b] of [[22, 68], [88, 134]]) { x.moveTo(a, 78); x.lineTo(b, 78); x.moveTo(78, a); x.lineTo(78, b); } x.stroke(); }
  caja.querySelector('span').textContent = u.t ? NOM[u.t] : ''; caja.querySelector('span').hidden = !u.t; const [W] = mapa.getSize(); let l = u.px[0] - 78, t = u.px[1] - 78 - 128; if (t < 128) { t = Math.max(62, u.px[1] - 78); l = u.px[0] - 78 - 140; if (l < 84) l = u.px[0] + 62; } caja.style.left = Math.max(84, Math.min(W - 164, l)) + 'px'; caja.style.top = t + 'px'; caja.hidden = false;
}
export class Cuadro extends Interaction { // rectángulo: arrastrar de esquina a esquina, o tocar las dos
  constructor(o) { super(); this.o = o; this.a = null; this.toca = false; }
  handleEvent(e) { const o = this.o, t = e.type, tp = e.originalEvent?.pointerType; if (!/^pointer(down|up|move|drag)$/.test(t)) return !/^(click|singleclick|dblclick)$/.test(t); if (tp === 'touch' && o.lapiz()) return true; if (e.activePointers?.length > 1) { this.toca = false; return true; } const c = e.coordinate.slice(0, 2);
    if (t === 'pointerdown') { if (e.originalEvent.button > 0) return true; this.toca = true; if (!this.a) { this.a = c; this.pa = e.pixel; this.nuevo = true; } else this.nuevo = false; o.muestra(this.a, c); return false; }
    if (t === 'pointerup') { if (!this.toca) return true; this.toca = false; const w = Math.min(Math.abs(e.pixel[0] - this.pa[0]), Math.abs(e.pixel[1] - this.pa[1])); if (w > (this.nuevo ? 10 : 3)) { const a = this.a; this.a = null; o.fin(a, c); } else o.muestra(this.a, c); return false; }
    if (this.a && (this.toca || t === 'pointermove')) o.muestra(this.a, c); return !this.toca; }
}
const lejos = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), ASA = 62;
export class Trazo extends Interaction { // el último punto queda suelto: se afina con su asa hasta que se pone el siguiente
  constructor(tipo, o) { super(); this.tipo = tipo; this.o = o; this.pts = []; this.cur = null; this.modo = null; this.dedo = false; }
  get min() { return this.tipo === 'Polygon' ? 3 : this.tipo === 'LineString' ? 2 : 1; }
  px(c) { return this.getMap().getPixelFromCoordinate(c); }
  lado() { const p = this.pts.length && this.px(this.pts.at(-1)); return p && p[1] > this.getMap().getSize()[1] - 130 ? -1 : 1; } // el asa va abajo, o arriba si no cabe
  asa() { const p = this.dedo && this.pts.length ? this.px(this.pts.at(-1)) : null; return p && [p[0], p[1] + ASA * this.lado()]; }
  iman(px, ult) { const o = this.o, m = this.getMap(), c = m.getCoordinateFromPixel(px), op = o.opciones(); let h = op ? busca(o.fuentes(), c, 16 * m.getView().getResolution(), op, null, ult) : null; if (!h && ult && o.orto()) h = { c: Math.abs(c[0] - ult[0]) > Math.abs(c[1] - ult[1]) ? [c[0], ult[1]] : [ult[0], c[1]], t: 'o' }; return h || { c: c.slice(0, 2) }; }
  mira(h) { this.o.marca(h && h.t && h.t !== 'o' ? h : null); if (h && this.dedo) this.o.ve({ c: h.c, t: h.t, px: this.px(h.c) }); }
  suelta() { this.modo = null; this.o.oculta(); this.o.marca(null); }
  handleEvent(e) { const t = e.type, tp = e.originalEvent?.pointerType, o = this.o, n = this.pts.length; if (/^(click|singleclick|dblclick)$/.test(t)) return false; if (!/^pointer(down|up|move|drag)$/.test(t)) return true; if (tp === 'touch' && o.lapiz()) return true;
    if (e.activePointers?.length > 1) { if (this.modo) { this.pts = this.antes; this.suelta(); o.cambio(); } this.multi = true; return true; } if (t === 'pointerdown') this.multi = false; if (this.multi) return true;
    if (t === 'pointerdown') { if (e.originalEvent.button > 0) return true; this.dedo = tp !== 'mouse'; this.antes = this.pts.map(p => p.slice()); this.cur = null; const p = e.pixel;
      const a = this.asa(); let k = a && lejos(p, a) < 34 ? n - 1 : -1; if (k < 0) { let md = this.dedo ? 24 : 10; this.pts.forEach((c, i) => { const d = lejos(p, this.px(c)); if (d <= md) { md = d; k = i; } }); }
      if (k >= 0) { const u = this.px(this.pts[k]); this.k = k; this.modo = 'mueve'; this.cie = k === 0 && this.tipo === 'Polygon' && n > 2; this.des = [u[0] - p[0], u[1] - p[1]]; this.p0 = p; this.quieto = true; if (!this.cie) this.mira({ c: this.pts[k] }); return false; }
      if (this.tipo === 'Point') this.pts = []; this.modo = 'nuevo'; const h = this.iman(p, this.pts.at(-1)); this.pts.push(h.c); this.k = this.pts.length - 1; this.mira(h); o.cambio(); return false; }
    if (t === 'pointermove') { if (!this.modo && tp === 'mouse') { const h = this.iman(e.pixel, this.pts.at(-1)); this.cur = n && this.tipo !== 'Point' ? h.c : null; o.marca(h.t && h.t !== 'o' ? h : null); if (this.cur) o.cambio(); } return true; }
    if (!this.modo) return true;
    if (t === 'pointerdrag') { if (this.modo === 'mueve' && this.quieto) { if (lejos(e.pixel, this.p0) < (this.cie ? 8 : 3)) return false; this.quieto = false; }
      const q = this.modo === 'mueve' ? [e.pixel[0] + this.des[0], e.pixel[1] + this.des[1]] : e.pixel, h = this.iman(q, this.pts[this.k - 1]); this.pts[this.k] = h.c; this.mira(h); o.cambio(); return false; }
    const cie = this.cie && this.quieto && this.modo === 'mueve'; this.cie = false; this.suelta(); if (cie) { this.termina(); return false; } if (this.tipo === 'Point' && !this.dedo) { this.termina(); return false; } o.cambio(); return false; }
  agrega(c) { if (this.tipo === 'Point') this.pts = []; this.pts.push(c.slice(0, 2)); this.cur = null; this.o.cambio(); }
  quita() { this.pts.pop(); this.cur = null; this.o.cambio(); } anula() { this.pts = []; this.cur = null; this.suelta(); this.o.cambio(); }
  termina() { const P = this.pts.filter((p, i) => !i || lejos(p, this.pts[i - 1]) > 1e-6); if (P.length < this.min) return; this.pts = []; this.cur = null; this.suelta(); this.o.fin(P); }
  setMap(m) { if (!m && this.getMap()) this.suelta(); super.setMap(m); }
}
export { ASA };
// Lápiz: trazo a mano que se ordena solo; la última figura queda con sus puntos y medidas a mano
export class Lapiz extends Interaction {
  constructor(o) { super(); this.o = o; this.fig = null; this.modo = null; this.raya = null; }
  px(c) { return this.getMap().getPixelFromCoordinate(c); }
  asas() { const f = this.fig; return !f ? [] : f.t === 'Punto' ? [f.p[0]] : f.r ? [f.c, [f.c[0] + f.r, f.c[1]]] : f.p.length <= 40 ? f.p : []; }
  fuera(k) { const f = this.fig, n = f?.p?.length; if (!f || f.r || f.cerrada || f.t === 'Punto' || (k !== 0 && k !== n - 1)) return null; const a = this.px(f.p[k]), b = this.px(f.p[k ? n - 2 : 1]), d = lejos(a, b) || 1; return [(a[0] - b[0]) / d, (a[1] - b[1]) / d]; } // las puntas se mueven con un tirador aparte: tocar la punta misma sigue con otra línea
  lados() { const f = this.fig; if (!f || f.suelta || f.t === 'Punto') return []; if (f.r) return [{ i: 0, c: [f.c[0] + f.r / 2, f.c[1]], v: f.r, t: 'R ' }]; const n = f.p.length, o = []; if (n > 13) return o; for (let i = 0; i < (f.cerrada ? n : n - 1); i++) { const a = f.p[i], b = f.p[(i + 1) % n]; o.push({ i, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a, b, t: '' }); } return o; }
  anillo() { const f = this.fig; return f.r ? vueltaDe(f.c, f.r) : f.p; }
  olvida() { this.fig = null; this.raya = null; this.modo = null; this.o.oculta(); this.o.marca(null); this.o.cambio(); }
  pega(px, ult) { const o = this.o, m = this.getMap(), op = o.opciones(), c = m.getCoordinateFromPixel(px); return op ? busca(o.fuentes(), c, 16 * m.getView().getResolution(), op, this.fig?.f, ult) : null; }
  mueve(k, c) { const f = this.fig; if (f.r) { if (k === 0) f.c = c; else f.r = Math.max(1e-3, lejos(c, f.c)); } else if (f.t === 'Rectángulo') { const n = f.p, q = n[(k + 2) % 4], a = n[(k + 1) % 4], l = lejos(a, q) || 1, u = [(a[0] - q[0]) / l, (a[1] - q[1]) / l], x = (c[0] - q[0]) * u[0] + (c[1] - q[1]) * u[1], w = [c[0] - q[0] - x * u[0], c[1] - q[1] - x * u[1]]; if (Math.abs(x) < 1e-3 || Math.hypot(...w) < 1e-3) return; n[k] = c; n[(k + 1) % 4] = [q[0] + x * u[0], q[1] + x * u[1]]; n[(k + 3) % 4] = [q[0] + w[0], q[1] + w[1]]; } else f.p[k] = c; }
  handleEvent(e) { const t = e.type, oe = e.originalEvent, tp = oe?.pointerType, o = this.o; if (/^(click|singleclick|dblclick)$/.test(t)) return false; if (!/^pointer(down|up|drag)$/.test(t)) return true; if (tp === 'touch' && o.lapiz()) return true;
    if (e.activePointers?.length > 1) { if (this.modo === 'asa' && this.antes) { Object.assign(this.fig, this.antes); o.vivo(this.fig); } this.raya = null; if (this.modo) { this.modo = null; o.oculta(); o.marca(null); o.cambio(); } this.multi = true; return true; } if (t === 'pointerdown') this.multi = false; if (this.multi) return true;
    if (t === 'pointerdown') { if (oe.button > 0) return true; const p = e.pixel; let k = -1, md = tp === 'mouse' ? 11 : 25; let punta = Infinity; this.asas().forEach((c, i) => { const u = this.px(c), v = this.fuera(i), d = lejos(p, v ? [u[0] + v[0] * 40, u[1] + v[1] * 40] : u); if (v) punta = Math.min(punta, lejos(p, u)); if (d <= md) { md = d; k = i; } }); if (punta < md) k = -1; if (k >= 0) { const u = this.px(this.asas()[k]); this.k = k; this.modo = 'asa'; this.p0 = p; this.des = [u[0] - p[0], u[1] - p[1]]; this.quieto = true; const f = this.fig; this.antes = { p: f.p?.map(q => q.slice()), c: f.c?.slice(), r: f.r }; this.foto = o.foto(f); this.dedo = tp !== 'mouse'; return false; } this.modo = 'raya'; this.raya = [p]; return false; }
    if (!this.modo) return true;
    if (t === 'pointerdrag') { if (this.modo === 'raya') { const ev = oe.getCoalescedEvents?.() || []; const b = this.getMap().getViewport().getBoundingClientRect(); for (const q of ev.length ? ev.map(v => [v.clientX - b.left, v.clientY - b.top]) : [e.pixel]) if (lejos(q, this.raya.at(-1)) >= 2) this.raya.push(q); o.cambio(); return false; }
      if (this.quieto) { if (lejos(e.pixel, this.p0) < 4) return false; this.quieto = false; } const q = [e.pixel[0] + this.des[0], e.pixel[1] + this.des[1]], f = this.fig, h = f.r && this.k ? null : this.pega(q, f.r ? null : f.p[this.k - 1]), c = h?.c || this.getMap().getCoordinateFromPixel(q).slice(0, 2); this.mueve(this.k, c); o.marca(h); if (this.dedo) o.ve({ c, t: h?.t, px: q }); o.vivo(f); return false; }
    const md = this.modo; this.modo = null; o.oculta(); o.marca(null); if (md === 'asa') { if (!this.quieto) o.guarda(this.fig, this.foto); else o.cambio(); return false; }
    const R = this.raya, m = this.getMap(); this.raya = null; const g = reconoce(R, o.listo()); if (!g) { const l = this.lados().map(l => ({ l, d: lejos(R[0], this.px(l.c)) })).sort((a, b) => a.d - b.d)[0]; if (l && l.d < 28) { o.cambio(); o.medida(this.fig, l.l.i); return false; } if (!o.listo()) { o.cambio(); return false; } const f = { t: 'Punto', p: [this.pega(R.at(-1))?.c || m.getCoordinateFromPixel(R.at(-1)).slice(0, 2)] }; this.fig = f; o.nueva(f); return false; }
    const junta = p => { const l = o.puntas().map(c => ({ c, d: lejos(p, this.px(c)) })).sort((a, b) => a.d - b.d)[0]; return l && l.d < 24 ? l.c.slice(0, 2) : null; }, cc = p => m.getCoordinateFromPixel(p).slice(0, 2), f = { t: g.t, cerrada: !!g.cerrada, suelta: /Curva|Trazo|Contorno/.test(g.t) }; this.fig = null; if (g.r) { f.c = this.pega(g.c)?.c || cc(g.c); f.r = g.r * m.getView().getResolution(); } else { f.p = g.p.map(cc); const n = f.p.length; if (!f.cerrada) { f.p[0] = junta(g.p[0]) || this.pega(g.p[0])?.c || f.p[0]; f.p[n - 1] = junta(g.p[n - 1]) || this.pega(g.p[n - 1], n === 2 ? f.p[0] : null)?.c || f.p[n - 1]; } else if (!f.suelta && f.t !== 'Rectángulo') f.p = f.p.map((c, i) => this.pega(g.p[i])?.c || c); } this.fig = f; o.nueva(f); return false; }
  setMap(m) { if (!m && this.getMap()) { this.o.oculta(); this.o.marca(null); } super.setMap(m); }
}
// Varios: toques que suman o quitan, ventana al arrastrar, y mover el grupo tomado de un vértice
export class Grupo extends Interaction {
  constructor(o) { super(); this.o = o; this.a = null; }
  corta() { if (this.mov) this.o.vuelve(); this.base0 = null; this.a = null; this.mov = this.van = false; this.o.oculta(); this.o.marca(null); this.o.marco(null); }
  handleEvent(e) { const o = this.o, t = e.type, tp = e.originalEvent?.pointerType, p = e.pixel; if (t === 'click' && tp === 'touch' && o.lapiz() && !o.mueve()) { o.toca(p); return false; } if (/^(click|singleclick|dblclick)$/.test(t)) return false; if (!/^pointer(down|up|drag)$/.test(t) || (tp === 'touch' && o.lapiz())) return true;
    if (e.activePointers?.length > 1) { if (this.a) this.corta(); this.multi = true; return true; } if (t === 'pointerdown') this.multi = false; if (this.multi) return true; const m = this.getMap();
    if (t === 'pointerdown') { if (e.originalEvent.button > 0) return true; this.a = p; this.mov = this.van = false; this.dedo = tp !== 'mouse'; return false; } if (!this.a) return true;
    if (o.mueve()) { if (t === 'pointerdrag') { if (!this.mov) { if (lejos(p, this.a) < 5) return false; this.mov = true; this.base = o.empieza(this.a, this.dedo ? 26 : 12) || m.getCoordinateFromPixel(this.a); } const b = m.getPixelFromCoordinate(this.base0 ||= this.base), q = [b[0] + p[0] - this.a[0], b[1] + p[1] - this.a[1]], op = o.opciones(), c0 = m.getCoordinateFromPixel(q), h = op ? busca(o.fuentes(), c0, 14 * m.getView().getResolution(), op, o.salvo()) : null, c = h?.c || c0; o.lleva(c[0] - this.base0[0], c[1] - this.base0[1]); o.marca(h); if (this.dedo) o.ve({ c, t: h?.t, px: q }); return false; }
      const mv = this.mov; this.a = null; this.mov = false; this.base0 = null; o.oculta(); o.marca(null); if (mv) o.deja(); return false; }
    if (t === 'pointerdrag') { if (this.van || lejos(p, this.a) > 9) { this.van = true; o.marco(this.a, p); } return false; }
    const a = this.a, v = this.van; this.a = null; this.van = false; o.marco(null); v ? o.ventana(a, p) : o.toca(p); return false; }
  setMap(m) { if (!m && this.getMap()) this.corta(); super.setMap(m); }
}
// Dos dedos: mueven y acercan el mapa con cualquier herramienta, sin tocar el dibujo
export class DosDedos extends Interaction {
  handleEvent(e) { if (!/^pointer(down|up|drag)$/.test(e.type)) return true; const P = (e.activePointers || []).filter(p => p.pointerType !== 'mouse'), v = this.getMap().getView();
    if (P.length < 2) { if (this.s) { this.s = null; v.endInteraction(); } return true; } if (e.type === 'pointerup') return true; const b = this.getMap().getViewport().getBoundingClientRect(), [p, q] = P.map(p => [p.clientX - b.left, p.clientY - b.top]), c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d = Math.max(20, lejos(p, q)), k = P[0].pointerId + '-' + P[1].pointerId, [W, H] = this.getMap().getSize();
    if (!this.s || this.s.k !== k) { if (!this.s) { v.cancelAnimations(); v.beginInteraction(); } const r = v.getResolution(), o = v.getCenter(); this.s = { k, d, r, z: false, m: [o[0] + (c[0] - W / 2) * r, o[1] - (c[1] - H / 2) * r] }; return true; }
    const s = this.s; let r = s.r; if (!s.z && Math.abs(d / s.d - 1) > .08) { s.z = true; s.d = d; } if (s.z) { r = v.getConstrainedResolution(s.r * s.d / d) || s.r * s.d / d; v.setResolution(r); r = v.getResolution(); } v.setCenter([s.m[0] - (c[0] - W / 2) * r, s.m[1] + (c[1] - H / 2) * r]); return e.type !== 'pointerdrag'; }
}
// Nodos del corte: se arrastran, los chicos crean uno nuevo, y tomando la línea se desliza entera
export class Nodos extends Interaction {
  constructor(o) { super(); this.o = o; this.k = null; this.modo = null; }
  px(c) { return this.getMap().getPixelFromCoordinate(c); }
  medios() { const p = this.o.pts(); return p.slice(1).map((b, i) => [(p[i][0] + b[0]) / 2, (p[i][1] + b[1]) / 2]).map((c, i) => lejos(this.px(p[i]), this.px(p[i + 1])) > 70 ? c : null); }
  fin(v) { const m = this.modo; this.modo = null; this.o.oculta(); this.o.marca(null); if (m) this.o.fin(v && m === 'mueve' ? this.antes : null); }
  handleEvent(e) { const o = this.o, t = e.type, tp = e.originalEvent?.pointerType, p = e.pixel; if (/^(click|singleclick|dblclick)$/.test(t)) return true; if (!/^pointer(down|up|drag)$/.test(t) || (tp === 'touch' && o.lapiz())) return true;
    if (e.activePointers?.length > 1) { if (this.modo) { o.pon(this.antes); this.modo = null; this.o.oculta(); this.o.marca(null); o.fin(null); } return true; } const P = o.pts(), m = this.getMap();
    if (t === 'pointerdown') { if (e.originalEvent.button > 0) return true; const tol = tp === 'mouse' ? 12 : 26; let md = tol, k = -1; P.forEach((c, i) => { const d = lejos(p, this.px(c)); if (d < md) { md = d; k = i; } }); let mid = -1; if (k < 0) this.medios().forEach((c, i) => { const d = c ? lejos(p, this.px(c)) : 99; if (d < Math.min(md, 22)) { md = d; mid = i; } }); let lin = false; if (k < 0 && mid < 0) for (let i = 1; i < P.length; i++) { const a = this.px(P[i - 1]), b = this.px(P[i]), x = b[0] - a[0], y = b[1] - a[1], s = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); if (lejos(p, [a[0] + s * x, a[1] + s * y]) < (tp === 'mouse' ? 7 : 14)) lin = true; }
      if (k < 0 && mid < 0 && !lin) return true; this.antes = P.map(c => c.slice()); this.a = p; this.modo = 'toma'; this.lin = lin; this.mid = mid; this.k = lin ? null : k; this.dedo = tp !== 'mouse'; return false; }
    if (!this.modo) return true;
    if (t === 'pointerdrag') { if (this.modo === 'toma') { if (lejos(p, this.a) < 4) return false; this.modo = 'mueve'; if (this.mid >= 0) { const c = this.medios()[this.mid]; P.splice(this.mid + 1, 0, c); this.k = this.mid + 1; this.base = this.px(c); } else if (!this.lin) this.base = this.px(P[this.k]); }
      const r = m.getView().getResolution(), dx = p[0] - this.a[0], dy = p[1] - this.a[1]; if (this.lin) { o.pon(this.antes.map(c => [c[0] + dx * r, c[1] - dy * r])); return false; } const q = [this.base[0] + dx, this.base[1] + dy], c0 = m.getCoordinateFromPixel(q), op = o.opciones(), h = op ? busca(o.fuentes(), c0, 14 * r, op, null) : null, c = (h?.c || c0).slice(0, 2); P[this.k] = c; o.pon(P); o.marca(h); if (this.dedo) o.ve({ c, t: h?.t, px: q }); return false; }
    this.fin(true); return false; }
  setMap(m) { if (!m && this.getMap()) { this.modo = null; this.o.oculta(); this.o.marca(null); } super.setMap(m); }
}
