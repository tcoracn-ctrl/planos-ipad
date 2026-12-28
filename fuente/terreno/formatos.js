// Lee y escribe capas: shape, GeoPackage, KML/KMZ, GeoJSON y CSV
import proj4 from 'proj4';
import { register } from 'ol/proj/proj4';
import { get as proyDe } from 'ol/proj';
import GeoJSON from 'ol/format/GeoJSON';
import KML from 'ol/format/KML';
import WKB from 'ol/format/WKB';
import Feature from 'ol/Feature';
import { Point, LineString, Polygon, MultiPoint, MultiLineString, MultiPolygon } from 'ol/geom';
import { unzipSync, zipSync, strToU8 } from 'fflate';
import initSql from 'sql.js/dist/sql-wasm.js';

// ---------- Sistemas de coordenadas
const utm = (z, s, x) => `+proj=utm +zone=${z}${s ? ' +south' : ''} ${x} +units=m +no_defs`;
const DEF = {
  'EPSG:32718': utm(18, 1, '+datum=WGS84'), 'EPSG:32719': utm(19, 1, '+datum=WGS84'), 'EPSG:5361': utm(19, 1, '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0'), 'EPSG:5362': utm(18, 1, '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0'),
  'EPSG:31978': utm(18, 1, '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0'), 'EPSG:31979': utm(19, 1, '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0')
};
for (const k in DEF) proj4.defs(k, DEF[k]); register(proj4);
for (const k in DEF) { const p = proyDe(k); p.setExtent([100000, 0, 900000, 10000000]); const z = /18|5362|31978/.test(k.slice(5)) && !/5361/.test(k) ? 18 : 19; p.setWorldExtent([z * 6 - 186, -80, z * 6 - 180, 0]); }
export const NOMBRE = { 'EPSG:32718': 'WGS84 / UTM 18 Sur', 'EPSG:32719': 'WGS84 / UTM 19 Sur', 'EPSG:4326': 'Latitud y longitud (WGS84)', 'EPSG:3857': 'Web Mercator', 'EPSG:5361': 'SIRGAS-Chile / UTM 19 Sur', 'EPSG:5362': 'SIRGAS-Chile / UTM 18 Sur' };
export function sistema(auth, def) { // asegura que exista; devuelve el código o null
  if (auth && proyDe(auth)) return auth; const z = /^EPSG:32([67])(\d\d)$/.exec(auth || ''); if (!def && z && +z[2] > 0 && +z[2] < 61) def = utm(+z[2], z[1] === '7', '+datum=WGS84'); if (!def) return null; const k = auth || 'RACN:' + def.length + '_' + [...def].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); try { proj4.defs(k, def); proj4(k, 'EPSG:4326').forward([500000, 5700000]); register(proj4); return proyDe(k) ? k : null; } catch { return null; }
}
export function dePrj(t) { // reconoce los .prj habituales; si no, lo interpreta completo
  const s = t.replace(/\s+/g, ' '), z = s.match(/UTM[_ ]zone[_ ](\d+)([NS])/i); if (z && /WGS[_ ]?(19)?84/i.test(s) && z[2].toUpperCase() === 'S' && (z[1] === '18' || z[1] === '19')) return 'EPSG:327' + z[1]; if (/^GEOGCS/i.test(s.trim()) && /WGS[_ ]?(19)?84/i.test(s)) return 'EPSG:4326'; if (/Mercator_Auxiliary_Sphere|Pseudo-Mercator/i.test(s)) return 'EPSG:3857'; return sistema(null, t.trim());
}
const GEO84 = 'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';
const PRJ = { 'EPSG:4326': GEO84, ...Object.fromEntries([18, 19].map(z => ['EPSG:327' + z, `PROJCS["WGS_1984_UTM_Zone_${z}S",${GEO84},PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",10000000.0],PARAMETER["Central_Meridian",${z * 6 - 183}.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0],AUTHORITY["EPSG","327${z}"]]`])) };

// ---------- Utilidades
export const baseDe = n => decodeURIComponent(String(n).replace(/%(?![0-9a-f]{2})/gi, '%25')).split(/[\\/]/).pop();
export const extDe = n => (baseDe(n).match(/\.([^.]+)$/)?.[1] || '').toLowerCase(), sinExt = n => baseDe(n).replace(/\.[^.]+$/, '');
const sinRaro = s => { if (!/[ÃÂ]/.test(s)) return s; try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, c => { const k = c.charCodeAt(0); if (k > 255) throw 0; return k; })); } catch { return s; } }; // «2Â°» vuelve a ser «2°»
export const clave = n => sinRaro(baseDe(n)).normalize('NFC').toLowerCase();
export const descomprime = u => { const o = []; const z = unzipSync(u, { filter: f => !/(^|\/)(__MACOSX|\.)/.test(f.name) && !f.name.endsWith('/') }); for (const n in z) o.push({ nombre: n, u: z[n] }); return o; };
const texto = (u, cod) => { try { return new TextDecoder(cod || 'utf-8', { fatal: !cod }).decode(u); } catch { return new TextDecoder('windows-1252').decode(u); } };
export const tipoGeo = t => /Polygon/i.test(t) ? 'Polygon' : /Line/i.test(t) ? 'LineString' : 'Point';
const num = v => { const x = typeof v === 'number' ? v : parseFloat(String(v).trim().replace(',', '.')); return isFinite(x) ? x : null; };
export function valorDe(v, t) { if (v == null || v === '') return null; if (t === 'entero') { const x = num(v); return x == null ? null : Math.round(x); } if (t === 'decimal') return num(v); return String(v); }
function campos(fs) { // deduce los campos y sus tipos
  const m = new Map(); for (const f of fs) for (const [k, v] of Object.entries(f.getProperties())) { if (k === 'geometry' || k[0] === '_') continue; if (typeof v === 'object' && v !== null) { f.unset(k, true); continue; } let t = m.get(k); if (v == null || v === '') { if (!t) m.set(k, null); continue; } const n = typeof v === 'number' ? (Number.isInteger(v) ? 'entero' : 'decimal') : 'texto'; m.set(k, !t ? n : t === n ? t : t !== 'texto' && n !== 'texto' ? 'decimal' : 'texto'); }
  return [...m].map(([n, t]) => ({ n, t: t || 'texto' }));
}
const capa = (nombre, fs, crs, extra) => { const g = {}; for (const f of fs) { const q = f.getGeometry(); if (!q) continue; if (q.getType() === 'GeometryCollection') continue; (g[tipoGeo(q.getType())] ||= []).push(f); } const n = Object.keys(g).length; return Object.entries(g).map(([t, l]) => ({ nombre: n > 1 ? `${nombre} (${{ Point: 'puntos', LineString: 'líneas', Polygon: 'polígonos' }[t]})` : nombre, geom: t, crs, fs: l, campos: extra?.campos || campos(l) })); };

// ---------- Shape
export function leeDbf(u, cpg) {
  const D = new DataView(u.buffer, u.byteOffset, u.byteLength), n = D.getUint32(4, true), cab = D.getUint16(8, true), an = D.getUint16(10, true), cs = []; for (let i = 32; i < cab - 1 && u[i] !== 13; i += 32) { let k = i; while (k < i + 11 && u[k]) k++; cs.push({ n: texto(u.subarray(i, k), cpg), c: String.fromCharCode(u[i + 11]), l: u[i + 16], d: u[i + 17] }); }
  const filas = []; for (let r = 0; r < n; r++) { let p = cab + r * an; if (p + an > u.length + 1) break; const borr = u[p] === 42; p++; const o = {}; for (const c of cs) { const s = texto(u.subarray(p, p + c.l), cpg).replace(/\0/g, '').trim(); p += c.l; o[c.n] = s === '' || /^\*+$/.test(s) ? null : c.c === 'N' || c.c === 'F' ? num(s) : c.c === 'L' ? (/[TtYyJj]/.test(s) ? 'Sí' : /[FfNn]/.test(s) ? 'No' : null) : c.c === 'D' ? s.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') : s; } filas.push(borr ? null : o); }
  return { campos: cs.map(c => ({ n: c.n, t: c.c === 'N' || c.c === 'F' ? (c.d || c.c === 'F' ? 'decimal' : 'entero') : c.c === 'D' ? 'fecha' : 'texto' })), filas };
}
export const areaA = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += (a[0] - r[0][0]) * (b[1] - r[0][1]) - (b[0] - r[0][0]) * (a[1] - r[0][1]); } return s / 2; };
export const dentro = (p, r) => { let s = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; };
export function leeShp(nombre, { shp, dbf, prj, cpg }, crs0) {
  const D = new DataView(shp.buffer, shp.byteOffset, shp.byteLength); if (shp.length < 100 || D.getInt32(0) !== 9994) throw new Error('No es un shape'); const cod = cpg ? texto(cpg).trim().replace(/^(utf-?8|65001)$/i, 'utf-8').replace(/^(\d{4})$/, 'windows-$1').replace(/^ISO-?8859-?(\d+)$/i, 'iso-8859-$1') : ''; let cc = cod; try { cc && new TextDecoder(cc); } catch { cc = ''; }
  const T = dbf ? leeDbf(dbf, cc) : { campos: [], filas: [] }, fs = []; let p = 100, r = 0;
  while (p + 8 < shp.length) {
    const l = D.getInt32(p + 4) * 2, q = p + 8; p = q + l; const i = r++; if (l < 4) continue; const t = D.getInt32(q, true), b = t % 10, z = t > 10 && t < 20, F = o => D.getFloat64(o, true); let g = null; if (T.filas[i] === null) continue;
    if (b === 1) g = new Point(z ? [F(q + 4), F(q + 12), F(q + 20)] : [F(q + 4), F(q + 12)], z ? 'XYZ' : 'XY');
    else if (b === 8) { const n = D.getInt32(q + 36, true), c = []; for (let k = 0; k < n; k++) c.push(z ? [F(q + 40 + k * 16), F(q + 48 + k * 16), F(q + 56 + n * 16 + k * 8)] : [F(q + 40 + k * 16), F(q + 48 + k * 16)]); g = new MultiPoint(c); }
    else if (b === 3 || b === 5) { const np = D.getInt32(q + 36, true), n = D.getInt32(q + 40, true), in0 = [], xy = q + 44 + np * 4, zz = xy + n * 16 + 16; for (let k = 0; k < np; k++) in0.push(D.getInt32(q + 44 + k * 4, true)); in0.push(n); const pt = []; for (let k = 0; k < np; k++) { const a = []; for (let j = in0[k]; j < in0[k + 1]; j++) a.push(z ? [F(xy + j * 16), F(xy + j * 16 + 8), F(zz + j * 8)] : [F(xy + j * 16), F(xy + j * 16 + 8)]); pt.push(a); }
      if (b === 3) g = np === 1 ? new LineString(pt[0]) : new MultiLineString(pt); else { const ex = pt.filter(a => areaA(a) <= 0), hu = pt.filter(a => areaA(a) > 0), P = (ex.length ? ex : hu.splice(0)).map(a => [a]); for (const h of hu) (P.find(q => dentro(h[0], q[0])) || P[0]).push(h); g = P.length === 1 ? new Polygon(P[0]) : new MultiPolygon(P); } }
    if (g) { const f = new Feature(g); f.setProperties(T.filas[i] || {}, true); fs.push(f); }
  }
  const t = tipoGeo({ 1: 'Point', 8: 'Point', 3: 'Line', 5: 'Polygon' }[D.getInt32(32, true) % 10] || 'Point'); return [{ nombre, geom: t, crs: (prj && dePrj(texto(prj))) || crs0 || null, fs, campos: T.campos }];
}
function escribeDbf(cs, filas) {
  const E = new TextEncoder(), us = new Set(), cols = cs.map(c => { let n = c.n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 10) || 'CAMPO', b = n, i = 1; while (us.has(n.toUpperCase())) n = b.slice(0, 10 - String(i).length) + i++; us.add(n.toUpperCase());
    const v = filas.map(f => f[c.n]); if (c.t === 'entero' && v.every(x => x == null || Math.abs(x) < 1e15)) return { n, c: 'N', l: Math.max(10, ...v.map(x => x == null ? 0 : String(Math.round(x)).length)), d: 0, f: x => x == null ? '' : String(Math.round(x)) }; if (c.t === 'decimal') { const g = x => { let s = x.toFixed(6); if (s.length > 24) s = x.toExponential(12); return s; }; return { n, c: 'N', l: 24, d: 6, f: x => x == null || !isFinite(x) ? '' : g(+x) }; }
    if (c.t === 'fecha' && v.every(x => !x || /^\d{4}-\d\d-\d\d$/.test(x))) return { n, c: 'D', l: 8, d: 0, f: x => (x || '').replace(/-/g, '') }; return { n, c: 'C', l: Math.min(254, Math.max(1, ...v.map(x => x == null ? 0 : E.encode(String(x)).length))), d: 0, f: x => x == null ? '' : String(x) }; });
  if (!cols.length) cols.push({ n: 'id', c: 'N', l: 10, d: 0, f: (_, i) => String(i + 1) }); const cab = 33 + cols.length * 32, an = 1 + cols.reduce((s, c) => s + c.l, 0), u = new Uint8Array(cab + an * filas.length + 1).fill(32), D = new DataView(u.buffer), h = new Date(); u.fill(0, 0, cab); u[0] = 3; u[1] = h.getFullYear() - 1900; u[2] = h.getMonth() + 1; u[3] = h.getDate(); D.setUint32(4, filas.length, true); D.setUint16(8, cab, true); D.setUint16(10, an, true);
  cols.forEach((c, i) => { const p = 32 + i * 32; u.set(E.encode(c.n), p); u[p + 11] = c.c.charCodeAt(0); u[p + 16] = c.l; u[p + 17] = c.d; }); u[cab - 1] = 13; let p = cab; filas.forEach((f, r) => { p++; cols.forEach((c, i) => { let b = E.encode(c.f(cs[i] ? f[cs[i].n] : null, r)); if (b.length > c.l) { let k = c.l; while (k > 0 && (b[k] & 0xc0) === 0x80) k--; b = b.subarray(0, k); } u.set(b, c.c === 'N' ? p + c.l - b.length : p); p += c.l; }); }); u[p] = 26; return u;
}
export function escribeShp(fs, geom, cs, crs) { // fs con geometría ya en el sistema de salida
  const base = { Point: 1, LineString: 3, Polygon: 5 }[geom], z = fs.some(f => { const g = f.getGeometry(); return g.getStride() > 2 && (g.getFlatCoordinates?.() || []).some((c, i) => i % g.getStride() === 2 && c); }), tipo = base + (z ? 10 : 0), rec = []; let B = [Infinity, Infinity, -Infinity, -Infinity], ZB = [Infinity, -Infinity]; const filas = [];
  const pon = (f, bytes) => { rec.push(bytes); const p = f.getProperties(); filas.push(p); }, amp = c => { B = [Math.min(B[0], c[0]), Math.min(B[1], c[1]), Math.max(B[2], c[0]), Math.max(B[3], c[1])]; if (z) ZB = [Math.min(ZB[0], c[2] || 0), Math.max(ZB[1], c[2] || 0)]; };
  for (const f of fs) { const g = f.getGeometry(), t = g.getType();
    if (base === 1) { for (const c of t === 'MultiPoint' ? g.getCoordinates() : [g.getCoordinates()]) { const u = new DataView(new ArrayBuffer(z ? 36 : 20)); u.setInt32(0, tipo, true); u.setFloat64(4, c[0], true); u.setFloat64(12, c[1], true); if (z) u.setFloat64(20, c[2] || 0, true); amp(c); pon(f, u); } continue; }
    const cc = g.getCoordinates(); let pt = t === 'LineString' ? [cc] : t === 'MultiLineString' ? cc : (t === 'Polygon' ? [cc] : cc).flatMap(P => P.map((r, i) => { let q = r; const a = q[0], b = q[q.length - 1]; if (a[0] !== b[0] || a[1] !== b[1]) q = [...q, a]; return (areaA(q) > 0) === (i > 0) ? q : [...q].reverse(); })); pt = pt.filter(p => p.length > 1); if (!pt.length) continue; const n = pt.reduce((s, p) => s + p.length, 0), u = new DataView(new ArrayBuffer(44 + pt.length * 4 + n * 16 + (z ? 32 + n * 16 : 0))), al = pt.flat(), b = al.reduce((r, c) => [Math.min(r[0], c[0]), Math.min(r[1], c[1]), Math.max(r[2], c[0]), Math.max(r[3], c[1])], [Infinity, Infinity, -Infinity, -Infinity]);
    u.setInt32(0, tipo, true); b.forEach((v, i) => u.setFloat64(4 + i * 8, v, true)); u.setInt32(36, pt.length, true); u.setInt32(40, n, true); let k = 0; pt.forEach((p, i) => { u.setInt32(44 + i * 4, k, true); k += p.length; }); let o = 44 + pt.length * 4; for (const c of al) { u.setFloat64(o, c[0], true); u.setFloat64(o + 8, c[1], true); o += 16; amp(c); } if (z) { const zs = al.map(c => c[2] || 0); u.setFloat64(o, zs.reduce((a, b) => Math.min(a, b)), true); u.setFloat64(o + 8, zs.reduce((a, b) => Math.max(a, b)), true); o += 16; for (const v of zs) { u.setFloat64(o, v, true); o += 8; } } pon(f, u); }
  const tot = 100 + rec.reduce((s, r) => s + 8 + r.byteLength, 0), S = new Uint8Array(tot), X = new Uint8Array(100 + rec.length * 8), ds = new DataView(S.buffer), dx = new DataView(X.buffer); if (!rec.length) { B = [0, 0, 0, 0]; ZB = [0, 0]; } for (const [d, l] of [[ds, tot], [dx, X.length]]) { d.setInt32(0, 9994); d.setInt32(24, l / 2); d.setInt32(28, 1000, true); d.setInt32(32, tipo, true); B.forEach((v, i) => d.setFloat64(36 + i * 8, v, true)); if (z) { d.setFloat64(68, ZB[0], true); d.setFloat64(76, ZB[1], true); } }
  let p = 100; rec.forEach((r, i) => { ds.setInt32(p, i + 1); ds.setInt32(p + 4, r.byteLength / 2); S.set(new Uint8Array(r.buffer), p + 8); dx.setInt32(100 + i * 8, p / 2); dx.setInt32(104 + i * 8, r.byteLength / 2); p += 8 + r.byteLength; });
  return { shp: S, shx: X, dbf: escribeDbf(cs, filas), cpg: strToU8('UTF-8'), ...(PRJ[crs] ? { prj: strToU8(PRJ[crs]) } : {}) };
}
export const TIENE_PRJ = c => !!PRJ[c];
export const comprime = arch => zipSync(arch, { level: 6 });

// ---------- GeoPackage
let SQL = null; const sql = async () => SQL ||= await initSql({ locateFile: () => 'sql-wasm.wasm' });
export async function leeGpkg(nombre, u) {
  const S = await sql(), db = new S.Database(u), fil = (q, p) => { const s = db.prepare(q); if (p) s.bind(p); const o = []; while (s.step()) o.push(s.getAsObject()); s.free(); return o; }, out = [], F = new WKB();
  try {
    for (const c of fil("select c.table_name t,c.identifier i,g.column_name g,g.geometry_type_name gt,g.srs_id s from gpkg_contents c join gpkg_geometry_columns g on g.table_name=c.table_name where c.data_type='features'")) {
      const r = fil('select organization o,organization_coordsys_id n,definition d from gpkg_spatial_ref_sys where srs_id=?', [c.s])[0], crs = r ? sistema(`${r.o}:${r.n}`.toUpperCase(), r.d) : null, info = fil(`pragma table_info("${c.t.replace(/"/g, '""')}")`), cs = info.filter(x => x.name !== c.g && !/BLOB/i.test(x.type) && !(x.pk === 1 && /^fid$/i.test(x.name))).map(x => ({ n: x.name, t: /INT|BOOL/i.test(x.type) ? 'entero' : /REAL|DOUBLE|FLOAT|NUM/i.test(x.type) ? 'decimal' : /^DATE$/i.test(x.type) ? 'fecha' : 'texto' })), fs = [];
      for (const o of fil(`select * from "${c.t.replace(/"/g, '""')}"`)) { const b = o[c.g]; if (!b || b[0] !== 71 || b[1] !== 80) continue; const fl = b[3]; if (fl & 16) continue; const sob = [0, 32, 48, 48, 64][fl >> 1 & 7] || 0, g = F.readGeometry(b.slice(8 + sob)); if (!g) continue; const f = new Feature(g); for (const k of cs) f.set(k.n, o[k.n], true); fs.push(f); }
      const gt = c.gt && !/^GEOMETRY/i.test(c.gt) ? tipoGeo(c.gt) : null; if (gt || !fs.length) out.push({ nombre: c.t, capa: c.t, geom: gt || 'Polygon', crs, fs, campos: cs }); else out.push(...capa(c.t, fs, crs, { campos: cs }).map(q => ({ ...q, capa: c.t })));
    }
    try { const E = fil('select f_table_name t, styleQML q, useAsDefault d from layer_styles'); for (const o of out) { const l = E.filter(e => e.t === o.capa && e.q); const e = l.find(e => +e.d) || l[0]; if (e) o.qml = typeof e.q === 'string' ? e.q : new TextDecoder().decode(e.q); } } catch {}
  } finally { db.close(); } return out;
}

// ---------- KML, GeoJSON, CSV
const CHIN = { 'ylw': '#ffd60a', 'red': '#ff3b30', 'ltblu': '#5ac8fa', 'blu': '#0a84ff', 'grn': '#30c050', 'pink': '#ff5cab', 'purple': '#bf5af2', 'orange': '#ff9500', 'wht': '#ffffff' }; // chinches de Google Earth
const limpiaHtml = h => { const d = new DOMParser().parseFromString(h.replace(/<(br|\/tr|\/p|\/div|\/li)[^>]*>/gi, '\n').replace(/<\/t[dh]>/gi, ' '), 'text/html'); d.querySelectorAll('style,script').forEach(e => e.remove()); return d.body.textContent.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n\s*/g, '\n').trim(); };
const kmlF = new KML({ extractStyles: true, showPointNames: false });
export function leeKml(nombre, u, soloCapa) { // cada carpeta con objetos es una capa, igual que en QGIS
  let t = texto(u); if (/\.kmz$/i.test(nombre) || (u[0] === 80 && u[1] === 75)) { const k = descomprime(u).filter(f => /\.kml$/i.test(f.nombre)); const o = k.flatMap(f => leeKml(sinExt(nombre), f.u)); return Object.assign(o, { fotos: k.reduce((a, f) => a + (texto(f.u).match(/<GroundOverlay/g) || []).length, 0) }); }
  const x = new DOMParser().parseFromString(t, 'text/xml'), out = [], hijo = (e, n) => [...e.children].find(c => c.localName === n)?.textContent.trim(); const raiz = x.documentElement, est = [...x.getElementsByTagNameNS('*', 'Style'), ...x.getElementsByTagNameNS('*', 'StyleMap')].filter(s => s.parentNode.localName !== 'Placemark');
  for (const c of [raiz, ...x.getElementsByTagNameNS('*', 'Document'), ...x.getElementsByTagNameNS('*', 'Folder')]) { const pm = [...c.children].filter(q => q.localName === 'Placemark'); if (!pm.length) continue; const d = document.implementation.createDocument(raiz.namespaceURI, 'kml'), D = d.createElementNS(raiz.namespaceURI, 'Document'); d.documentElement.append(D); est.forEach(s => D.append(d.importNode(s, true))); pm.forEach(q => D.append(d.importNode(q, true)));
    let fs = kmlF.readFeatures(d).filter(f => f.getGeometry()); for (const f of fs) { try { const s = [].concat(f.getStyleFunction()?.(f, 1) || []), h = q => Array.isArray(q) ? `rgba(${q.slice(0, 3).map(Math.round)},${+(q[3] ?? 1).toFixed(3)})` : q, l = s.find(q => q.getStroke?.() || q.getFill?.()), im = s.map(q => q.getImage?.()).find(Boolean), e = {}; const b = h(l?.getStroke()?.getColor()), r = h(l?.getFill()?.getColor()), B = 'rgba(255,255,255,1)';
      if (l && !(!f.get('styleUrl') && b === B && r === B)) { e.b = b ?? null; e.a = Math.min(8, Math.max(1.2, l.getStroke()?.getWidth() || 1.5)); e.r = r ?? null; } if (im) { const src = im.getSrc?.() || '', c = h(im.getColor?.()), k = Object.entries(CHIN).find(([n]) => src.toLowerCase().includes(n)); e.p = c && c !== B ? c : k ? k[1] : null; if (/placemark_circle|shaded_dot|donut/.test(src)) e.m = 'circle'; } if (Object.values(e).some(v => v != null)) f.set('_e', e, true); } catch {} f.setStyle(undefined); for (const k of ['styleUrl', 'open', 'visibility', 'address', 'phoneNumber']) f.unset(k, true); const D = f.get('description'); if (typeof D === 'string' && /<\w+[^>]*>/.test(D)) f.set('description', limpiaHtml(D), true); }
    fs = fs.flatMap(f => { const g = f.getGeometry(); if (g.getType() !== 'GeometryCollection') return [f]; const m = {}; const abre = q => q.getType() === 'GeometryCollection' ? q.getGeometries().forEach(abre) : (m[tipoGeo(q.getType())] ||= []).push(q); abre(g); return Object.entries(m).map(([t, l]) => { const c = new Feature({ ...f.getProperties() }), partes = l.flatMap(q => q.getPoints?.() || q.getLineStrings?.() || q.getPolygons?.() || [q]).map(q => q.getCoordinates()); c.setGeometry(partes.length === 1 ? new ({ Point, LineString, Polygon })[t](partes[0]) : new ({ Point: MultiPoint, LineString: MultiLineString, Polygon: MultiPolygon })[t](partes)); return c; }); });
    const n = hijo(c, 'name') || sinExt(nombre); out.push(...capa(n, fs, 'EPSG:4326').map(q => ({ ...q, capa: n }))); }
  return out;
}
export function leeJson(nombre, u) { const j = JSON.parse(texto(u)), c = String(j.crs?.properties?.name || '').match(/EPSG:+(\d+)/), crs = c ? sistema('EPSG:' + c[1]) : 'EPSG:4326'; return capa(sinExt(nombre), new GeoJSON().readFeatures(j), crs || 'EPSG:4326'); }
export function leeCsv(nombre, u, op = {}) {
  const t = texto(u).replace(/^\ufeff/, ''), l0 = t.split(/\r?\n/)[0], sep = op.sep || [';', '\t', ','].reduce((a, b) => l0.split(b).length > l0.split(a).length ? b : a, ','), fil = []; let c = '', f = [], q = false; for (let i = 0; i < t.length; i++) { const k = t[i]; if (q) { if (k === '"') { if (t[i + 1] === '"') { c += k; i++; } else q = false; } else c += k; } else if (k === '"') q = true; else if (k === sep) { f.push(c); c = ''; } else if (k === '\n' || k === '\r') { if (k === '\r' && t[i + 1] === '\n') i++; f.push(c); c = ''; if (f.some(x => x.trim())) fil.push(f); f = []; } else c += k; } f.push(c); if (f.some(x => x.trim())) fil.push(f);
  const cab = fil.shift().map(s => s.trim()), ix = (r, n) => n ? cab.indexOf(n) : cab.findIndex(s => r.test(s)), ex = ix(/^(e|este|x|easting|coord.*este|longitud|lon|lng)$/i, op.x), ny = ix(/^(n|norte|y|northing|coord.*norte|latitud|lat)$/i, op.y), zc = cab.findIndex(s => /^(z|cota|elev|elevacion|elevación|altura)$/i.test(s)); if (ex < 0 || ny < 0) throw new Error('El CSV necesita columnas Norte y Este con ese nombre');
  const fs = []; for (const r of fil) { const x = num(r[ex]), y = num(r[ny]); if (x == null || y == null) continue; const z = zc >= 0 ? num(r[zc]) : null, g = new Point(z == null ? [x, y] : [x, y, z]), o = new Feature(g); cab.forEach((n, i) => { if (n) { const v = (r[i] ?? '').trim(), k = /^-?\d+([.,]\d+)?$/.test(v) && !/^0\d/.test(v) ? num(v) : null; o.set(n, v === '' ? null : k ?? v, true); } }); fs.push(o); }
  const g = fs[0]?.getGeometry().getCoordinates(), geo = g && Math.abs(g[0]) <= 180 && Math.abs(g[1]) <= 90; return capa(sinExt(nombre), fs, op.crs || (geo ? 'EPSG:4326' : null));
}
export function tablaCsv(u) { // tabla suelta, sin coordenadas
  let t = new TextDecoder().decode(u); if (t.includes('\ufffd')) t = new TextDecoder('windows-1252').decode(u); t = t.replace(/^\ufeff/, ''); const l1 = t.split(/\r?\n/)[0], s = [';', '\t', ','].map(c => [c, l1.split(c).length]).sort((a, b) => b[1] - a[1])[0][0], F = [[]]; let c = '', q = false; for (let i = 0; i < t.length; i++) { const z = t[i]; if (q) { if (z === '"') { if (t[i + 1] === '"') { c += z; i++; } else q = false; } else c += z; } else if (z === '"') q = true; else if (z === s) { F.at(-1).push(c); c = ''; } else if (z === '\n') { F.at(-1).push(c); c = ''; F.push([]); } else if (z !== '\r') c += z; } if (c || F.at(-1).length) F.at(-1).push(c); const cab = F.shift().map(x => x.trim()); return { campos: cab.filter(Boolean).map(n => ({ n, t: 'texto' })), filas: F.filter(f => f.some(x => x.trim())).slice(0, 2000).map(f => Object.fromEntries(cab.map((n, i) => [n, (f[i] ?? '').trim()]))) };
}
export const aCsv = (cs, filas) => { const q = v => v == null ? '' : /[",\n;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v); return '\ufeff' + [cs.map(q), ...filas.map(f => f.map(q))].map(r => r.join(',')).join('\r\n') + '\r\n'; };

// ---------- Escribir GeoPackage: todas las capas en un archivo, para abrir en QGIS sin cortar nombres
const WKT84 = 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563,AUTHORITY["EPSG","7030"]],AUTHORITY["EPSG","6326"]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433],AUTHORITY["EPSG","4326"]]';
export const wktDe = c => { const n = +String(c).split(':')[1], z = /^EPSG:327(\d\d)$/.exec(c)?.[1] || { 'EPSG:5361': 19, 'EPSG:5362': 18, 'EPSG:31978': 18, 'EPSG:31979': 19 }[c]; if (c === 'EPSG:4326') return WKT84; if (c === 'EPSG:3857') return 'PROJCS["WGS 84 / Pseudo-Mercator",' + WKT84 + ',PROJECTION["Mercator_1SP"],PARAMETER["central_meridian",0],PARAMETER["scale_factor",1],PARAMETER["false_easting",0],PARAMETER["false_northing",0],UNIT["metre",1],AUTHORITY["EPSG","3857"]]'; if (!z) return 'undefined'; const s = /^EPSG:327/.test(c), g = s ? WKT84 : 'GEOGCS["SIRGAS",DATUM["SIRGAS",SPHEROID["GRS 1980",6378137,298.257222101],TOWGS84[0,0,0,0,0,0,0]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'; return `PROJCS["${NOMBRE[c] || c}",${g},PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",${z * 6 - 183}],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",10000000],UNIT["metre",1],AXIS["Easting",EAST],AXIS["Northing",NORTH],AUTHORITY["EPSG","${n}"]]`; };
export const srsId = c => /^EPSG:\d+$/.test(c || '') ? +c.slice(5) : 100000;
// capas: [{ tabla, geom, campos:[{n,t}], fs:[Feature] }] en el sistema crs; devuelve los bytes del .gpkg
export async function escribeGpkg(capas, crs) {
  const S = await sql(), db = new S.Database(), id = srsId(crs), W = new WKB({ hex: false, ewkb: false, littleEndian: true }), q = s => '"' + String(s).replace(/"/g, '""') + '"', T = { texto: 'TEXT', entero: 'INTEGER', decimal: 'REAL', fecha: 'DATE', 'si/no': 'TEXT' }, ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  db.run('PRAGMA application_id = 1196444487; PRAGMA user_version = 10400;');
  db.run('CREATE TABLE gpkg_spatial_ref_sys (srs_name TEXT NOT NULL, srs_id INTEGER PRIMARY KEY, organization TEXT NOT NULL, organization_coordsys_id INTEGER NOT NULL, definition TEXT NOT NULL, description TEXT)');
  db.run('CREATE TABLE gpkg_contents (table_name TEXT NOT NULL PRIMARY KEY, data_type TEXT NOT NULL, identifier TEXT UNIQUE, description TEXT DEFAULT \'\', last_change DATETIME NOT NULL DEFAULT (strftime(\'%Y-%m-%dT%H:%M:%fZ\',\'now\')), min_x DOUBLE, min_y DOUBLE, max_x DOUBLE, max_y DOUBLE, srs_id INTEGER)');
  db.run('CREATE TABLE gpkg_geometry_columns (table_name TEXT NOT NULL, column_name TEXT NOT NULL, geometry_type_name TEXT NOT NULL, srs_id INTEGER NOT NULL, z TINYINT NOT NULL, m TINYINT NOT NULL, CONSTRAINT pk_geom_cols PRIMARY KEY (table_name, column_name))');
  const srs = db.prepare('INSERT INTO gpkg_spatial_ref_sys VALUES (?,?,?,?,?,?)'); srs.run(['Undefined cartesian SRS', -1, 'NONE', -1, 'undefined', '']); srs.run(['Undefined geographic SRS', 0, 'NONE', 0, 'undefined', '']); srs.run(['WGS 84 geodetic', 4326, 'EPSG', 4326, WKT84, '']); if (id !== 4326) srs.run([NOMBRE[crs] || crs, id, id === 100000 ? 'NONE' : 'EPSG', id, id === 100000 ? (proj4.defs(crs) ? 'undefined' : 'undefined') : wktDe(crs), '']); srs.free();
  for (const L of capas) { const fs = L.fs.filter(f => f.getGeometry()), multi = fs.some(f => /^Multi/.test(f.getGeometry().getType())), conZ = fs.length > 0 && fs.every(f => /Z/.test(f.getGeometry().getLayout())), tipo = (multi ? 'MULTI' : '') + { Point: 'POINT', LineString: 'LINESTRING', Polygon: 'POLYGON' }[L.geom], cs = L.campos.filter(c => !/^fid$/i.test(c.n));
    db.run(`CREATE TABLE ${q(L.tabla)} (fid INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, geom ${tipo}${cs.map(c => ', ' + q(c.n) + ' ' + (T[c.t] || 'TEXT')).join('')})`);
    const e = [Infinity, Infinity, -Infinity, -Infinity], ins = db.prepare(`INSERT INTO ${q(L.tabla)} (geom${cs.map(c => ', ' + q(c.n)).join('')}) VALUES (?${cs.map(() => ',?').join('')})`);
    for (const f of fs) { let g = f.getGeometry(); if (multi && !/^Multi/.test(g.getType())) g = g.getType() === 'Point' ? new MultiPoint([g.getCoordinates()]) : g.getType() === 'LineString' ? new MultiLineString([g.getCoordinates()]) : new MultiPolygon([g.getCoordinates()]); const x = g.getExtent(), w = new Uint8Array(W.writeGeometry(g, { geometryLayout: conZ ? 'XYZ' : 'XY' })), b = new Uint8Array(40 + w.length), v = new DataView(b.buffer); b[0] = 71; b[1] = 80; b[2] = 0; b[3] = 3; v.setInt32(4, id, true); [x[0], x[2], x[1], x[3]].forEach((n, i) => v.setFloat64(8 + i * 8, n, true)); b.set(w, 40); e[0] = Math.min(e[0], x[0]); e[1] = Math.min(e[1], x[1]); e[2] = Math.max(e[2], x[2]); e[3] = Math.max(e[3], x[3]);
      ins.run([b, ...cs.map(c => { const k = f.get(c.n); return k == null || k === '' ? null : typeof k === 'object' ? JSON.stringify(k) : typeof k === 'boolean' ? +k : k; })]); }
    ins.free(); const ok = isFinite(e[0]);
    db.run('INSERT INTO gpkg_contents (table_name, data_type, identifier, last_change, min_x, min_y, max_x, max_y, srs_id) VALUES (?,?,?,?,?,?,?,?,?)', [L.tabla, 'features', L.tabla, ahora, ok ? e[0] : null, ok ? e[1] : null, ok ? e[2] : null, ok ? e[3] : null, id]);
    db.run('INSERT INTO gpkg_geometry_columns VALUES (?,?,?,?,?,?)', [L.tabla, 'geom', tipo, id, conZ ? 1 : 0, 0]); }
  const out = db.export(); db.close(); return out;
}
