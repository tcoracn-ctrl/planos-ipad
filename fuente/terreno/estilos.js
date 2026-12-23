// Estilos RACN: por nombre de capa, igual que racn_estilos.py y la plantilla de QGIS
import { CAT } from './catalogo.js';
const MM = 3.78, G = { P: 'Point', L: 'LineString' }; const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const alfa = (c, a) => `rgba(${[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join(',')},${a.toFixed(3)})`, raya = a => [5, 3].map(v => v * Math.max(1, a));
export const geoCat = c => c[2] === 'P' && c[0] ? (c[5].tipo === 'marker' ? 'Point' : 'Polygon') : G[c[2]];
function simb(e) { const c = e.color, a = Math.max(1.2, (e.ancho || .5) * MM);
  switch (e.tipo) {
    case 'marker': return { marca: 'circle', tam: 9.5, relleno: c, borde: '#ffffff', ancho: 1 }; case 'fill': return { relleno: alfa(c, e.alpha / 255), borde: alfa(c, .86), ancho: 1.2 }; case 'fill_outline': return { borde: c, ancho: e.borde * MM, raya: e.dash ? raya(e.borde * MM) : undefined };
    case 'cerco': return { borde: c, ancho: 1.2, postes: { m: 'square', t: 6.8, c, cada: 15 } }; case 'cerco_vivo': return { borde: c, ancho: 1.5, postes: { m: 'circle', t: 8.3, c, b: '#1b5e20', cada: 19 } };
    case 'road': return { borde: c, ancho: a, casco: { c: '#333333', a: e.ancho_ext * MM } }; case 'hatch': return { borde: c, ancho: 1.9, trama: { c, ang: e.angulo, d: e.dist * MM, a: 1.2 } }; default: return { borde: c, ancho: a, raya: e.dash ? raya(a) : undefined };
  } }
const unidad = n => /\(m2\)/i.test(n) ? [1, ' m²'] : /\(m3\)/i.test(n) ? [2, ' m³'] : /\(m\)$/i.test(n) ? [2, ' m'] : null;
export const etiqueta = (n, c = '#1a1a1a', t = 13) => { const u = unidad(n); return { e: u ? `if("${n}" IS NOT NULL, round("${n}", ${u[0]}) || '${u[1]}', '')` : `"${n}"`, n, c, t, h: /^#f{3,6}$/i.test(c) ? 'rgba(0,0,0,.8)' : '#ffffff' }; };
const COLO = { agua: '#5B9BD5' }, li = (c, a, r) => ({ borde: c, ancho: Math.max(1.2, a * MM), raya: r ? raya(a * MM) : undefined }), ma = (c, t, m = 'circle', b = '#000000') => ({ marca: m, tam: t * MM, relleno: c, borde: b, ancho: 1.1 });
const REG = [ // en el mismo orden de racn_estilos.py
  [/vertice|(^|_)pr(_|$)|puntos?_(de_)?control/, 'Point', () => ma('#FF0000', 3.5, 'square', '#FFFF00')], [/arranque/, 'Point', () => ma('#00B0F0', 2)], [/estanque/, 'Point', () => ma('#70AD47', 4, 'square')], [/sondaje|captacion/, 'Point', () => ma('#FFC000', 4, 'diamond')],
  [/(^|_)ejes?(_|\d|$)/, 'LineString', () => li('#FFFF00', .8)], [/red_ap/, 'LineString', () => li(COLO.agua, .6)], [/impuls|aducc/, 'LineString', () => li('#2E75B6', .6)], [/secc|transv|muestre/, 'LineString', () => li('#00FFFF', .4, 1)], [/camino|vialidad/, 'LineString', () => li('#C55A11', .5)], [/cierro|deslinde/, 'LineString', () => li('#7F7F7F', .4, 1)],
  [/area_de_serv|cobertura/, 'Polygon', () => ({ borde: '#ED7D31', ancho: 4.5 })], [/expla|fondo|corte|relleno/, 'Polygon', () => ({ relleno: alfa('#70AD47', .235), borde: '#70AD47', ancho: 3 })], [/cobertura/, 'LineString', () => li('#ED7D31', .7)]
];
export function estiloRacn(nombre, geom, campos = []) { // devuelve { est, rot } o null
  const n = plano(nombre), hay = c => campos.find(q => plano(q.n) === plano(c))?.n;
  if (geom === 'Point' && /expla_punto|transv_punto/.test(n) && hay('tipo')) return { est: { t: 'cat', campo: hay('tipo'), cl: [['borde', 'Borde fondo', ma('#5B9BD5', 2.5)], ['pie_talud', 'Pie de talud', ma('#ED7D31', 3, 'triangle')], ['', 'Punto', ma('#FFFFFF', 2)]].map(([v, t, s]) => ({ v, n: t, s })) } };
  const c = CAT.find(c => geoCat(c) === geom && plano(c[1]) === n) || CAT.find(c => geoCat(c) === geom && c[1].length > 5 && n.includes(plano(c[1]))); if (c) { const k = c[6] && hay(c[6]); return { est: { t: 'uno', s: simb(c[5]) }, ...(k ? { rot: [etiqueta(k, c[7])] } : {}) }; }
  const r = REG.find(r => r[1] === geom && r[0].test(n)); return r ? { est: { t: 'uno', s: r[2]() } } : null;
}
export const capaCat = i => { const c = CAT[i], T = { t: 'texto', d: 'decimal', e: 'entero' }; return { nombre: c[1], geom: geoCat(c), campos: [...c[3].map(([n, t]) => ({ n, t: T[t] })), ...c[4].map(([n]) => ({ n, t: 'decimal' }))], virt: c[4].length ? Object.fromEntries(c[4]) : undefined, est: { t: 'uno', s: simb(c[5]) }, rot: c[6] ? [etiqueta(c[6], c[7])] : null }; };
export { CAT };
