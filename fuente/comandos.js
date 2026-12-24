// Línea de comandos al estilo de AutoCAD. Cada comando es un generador que pide datos con yield:
//   pt punto · ent objeto tocado · sel selección · num número · ang ángulo · txt texto
// La respuesta es { p, z } | { e, p } | { n } | { s } | { o: opción } | null (Enter)
const hazCmd = () => {
  let g = null, req = null, nom = '', ultimo = '', ult = [0, 0], fija = null, previa = [], luego = null, vistaAnt = null;
  const mem = { radio: 1, desfase: 1, empalme: 0, chaflan: 0, lados: 4, altura: 0, ...guard('cmdmem') }, hist = [], R = Math.PI / 180;
  const di = s => { hist.push(s); if (hist.length > 200) hist.shift(); pinta(); };
  const n4 = x => (+x).toFixed(4), xy = p => `X = ${n4(p[0])}   Y = ${n4(p[1])}`, rec = (k, x) => { mem[k] = x; guard('cmdmem', mem); };
  const az = () => conf.ang === 'azimut', aRad = a => az() ? (90 - a) * R : a * R, deRad = r => ((az() ? 90 - r / R : r / R) % 360 + 360) % 360, giro = a => (az() ? -a : a) * R;
  const dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), va = (p, d, r) => [p[0] + d * Math.cos(r), p[1] + d * Math.sin(r)];
  const gr = s => { const q = s.toUpperCase().replace(/D/g, '°'); return /^[+-]?[\d.\s°'"]+G?$/.test(q) ? angulo(q) : null; };
  const rumbo = s => { const q = s.toUpperCase(); if (/^[NS].*\d.*[EWO]$/.test(q)) { const a = angulo(q); return a == null ? null : (90 - a) * R; } const a = gr(s); return a == null ? null : aRad(a); };
  const nume = s => /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : null;

  // ---- Coordenadas escritas: x,y  @dx,dy  @d<a  #x,y  #punto
  function coord(s, b) {
    let r; if (s === '@') return { p: [...ult] };
    if ((r = s.match(/^#([^,<]+)$/))) { const p = puntos.find(p => p.n.toUpperCase() === r[1].toUpperCase()); return p ? { p: [p.E, p.N], z: p.Z } : { mal: 'No survey point ' + r[1] }; }
    if ((r = s.match(/^([@#]?)([\d.+-]+)<(.+)$/))) { const d = nume(r[2]), a = rumbo(r[3]); if (d == null || a == null) return null; return { p: va(r[1] === '@' ? b || ult : [0, 0], d, a) }; }
    if ((r = s.match(/^([@#]?)([\d.+-]+),([\d.+-]+)(?:,([\d.+-]+))?$/))) { const x = nume(r[2]), y = nume(r[3]), z = r[4] ? nume(r[4]) : null; if (x == null || y == null) return null; const o = r[1] === '@' ? b || ult : [0, 0]; return { p: [o[0] + x, o[1] + y], z }; }
    return null;
  }
  const opciones = m => { const r = (m || '').match(/\[([^\]]+)\]/); return r ? r[1].split('/') : []; };
  const ESP = { c: 'Close', cerrar: 'Close', h: 'Undo', deshacer: 'Undo', s: 'Yes', si: 'Yes', r: 'Radius', t: 'All', todo: 'All' };
  const opcion = s => { const o = opciones(req.msg), q = s.toUpperCase(); return o.find(x => x.replace(/[^A-Z0-9]/g, '') === q) || o.find(x => q.length >= x.replace(/[^A-Z0-9]/g, '').length && x.toUpperCase().startsWith(q)) || o.find(x => x === ESP[s.toLowerCase()]); };

  // ---- Peticiones
  const pt = (msg, o) => ({ k: 'pt', msg, ...o }), ent = (msg, o) => ({ k: 'ent', msg, ...o }), num = (msg, o) => ({ k: 'num', msg, ...o }), txt = (msg, o) => ({ k: 'txt', msg, ...o });
  function* elegir(msg = 'Select objects:') { if (!grupo.length) for (;;) { const r = yield { k: 'sel', msg }; if (!r) break; } if (!grupo.length) return null; di(`${grupo.length} found`); previa = [...grupo]; return [...grupo]; }
  const seg = (a, b) => poli([a, b]), pon1 = (...l) => agrega(l.filter(Boolean).map(nueva)), circ = (c, r) => ({ type: 'CIRCLE', center: V2(c), radius: r });
  const cambiaPor = m => { cambia(); ponEnts(ents().flatMap(e => m.has(e) ? m.get(e) : [e])); };
  const centro3 = (a, b, c) => { const q = arco3(a, b, c); return q && circ([q.center.x, q.center.y], q.radius); };
  const poligono = (c, n, r, a) => Array.from({ length: n }, (_, i) => va(c, r, a + i * 2 * Math.PI / n));
  const reflejo = (a, b) => { const t = 2 * dir(a, b), c = Math.cos(t), s = Math.sin(t); return (x, y) => [a[0] + c * (x - a[0]) + s * (y - a[1]), a[1] + s * (x - a[0]) - c * (y - a[1])]; };
  function espejo(e, a, b) { // copia reflejada; los textos siguen legibles
    if (!Dxf.SIMPLES.has(e.type) || e.extrusionDirection?.z < -.5) return null; const F = reflejo(a, b), t = 2 * dir(a, b), P = q => { const [x, y] = F(q.x, q.y); return { ...q, x, y }; }, o = { ...e, handle: uid(), ed: { nueva: true } };
    for (const k of ['startPoint', 'endPoint', 'center', 'position']) if (o[k]) o[k] = P(o[k]); if (o.vertices) o.vertices = o.vertices.map(q => ({ ...P(q), bulge: -(q.bulge || 0) }));
    if (e.type === 'ARC') { const T = 2 * Math.PI, s0 = ((t - e.endAngle) % T + T) % T; o.endAngle = s0 + (((e.endAngle - e.startAngle) % T + T) % T || T); o.startAngle = s0; }
    if (e.type === 'TEXT') { const p = dib.hojas[0].prims.find(q => q.e === e && q.k !== 'r')?.b, g0 = e.rotation || 0; let g = t - g0; if (Math.cos(g) < -1e-9) g += Math.PI; o.rotation = Math.atan2(Math.sin(g), Math.cos(g)); if (Math.abs(o.rotation) < 1e-12) o.rotation = 0; if (p) { const c = F((p[0] + p[2]) / 2, (p[1] + p[3]) / 2), w = [(p[0] + p[2]) / 2 - e.startPoint.x, (p[1] + p[3]) / 2 - e.startPoint.y], d = g - g0, q = [c[0] - (w[0] * Math.cos(d) - w[1] * Math.sin(d)), c[1] - (w[0] * Math.sin(d) + w[1] * Math.cos(d))], dx = q[0] - e.startPoint.x, dy = q[1] - e.startPoint.y; o.startPoint = { ...e.startPoint, x: q[0], y: q[1] }; if (e.endPoint) o.endPoint = { ...e.endPoint, x: e.endPoint.x + dx, y: e.endPoint.y + dy }; } }
    return o;
  }
  function esquina(e1, p1, e2, p2, r, d1, d2) { // empalme o chaflán de dos líneas; devuelve [línea1, línea2, unión]
    if (e1.type !== 'LINE' || e2.type !== 'LINE') return 'FILLET and CHAMFER need two lines here. EXPLODE polylines first.'; if (e1 === e2) return 'Select two different lines.';
    const A = asas(e1), B = asas(e2), u = [A[1][0] - A[0][0], A[1][1] - A[0][1]], v = [B[1][0] - B[0][0], B[1][1] - B[0][1]], D = u[0] * v[1] - u[1] * v[0]; if (Math.abs(D) < 1e-9 * Math.hypot(...u) * Math.hypot(...v)) return 'Lines are parallel.';
    const t = ((B[0][0] - A[0][0]) * v[1] - (B[0][1] - A[0][1]) * v[0]) / D, X = [A[0][0] + t * u[0], A[0][1] + t * u[1]];
    const lado = (Q, w, p) => { const L = Math.hypot(...w), s = (p[0] - X[0]) * w[0] + (p[1] - X[1]) * w[1] >= 0 ? 1 : -1, k = [w[0] / L * s, w[1] / L * s], f = Q.map(q => (q[0] - X[0]) * k[0] + (q[1] - X[1]) * k[1]), i = f[0] > f[1] ? 0 : 1; return { k, i, max: f[i] }; }, a = lado(A, u, p1), b = lado(B, v, p2);
    const co = Math.max(-1, Math.min(1, a.k[0] * b.k[0] + a.k[1] * b.k[1])), an = Math.acos(co), t1 = d1 ?? (r ? r / Math.tan(an / 2) : 0), t2 = d2 ?? t1; if (t1 > a.max + 1e-9 || t2 > b.max + 1e-9) return d1 == null ? 'Radius is too large.' : 'Distance is too large.';
    const T1 = [X[0] + a.k[0] * t1, X[1] + a.k[1] * t1], T2 = [X[0] + b.k[0] * t2, X[1] + b.k[1] * t2], nu = (e, Q, l, T) => conGeo(e, Q.map((q, i) => i === l.i ? q : T));
    let un = null; if (d1 != null) un = t1 || t2 ? seg(T1, T2) : null; else if (r) { const h = r / Math.sin(an / 2), m = [a.k[0] + b.k[0], a.k[1] + b.k[1]], L = Math.hypot(...m), C = [X[0] + m[0] / L * h, X[1] + m[1] / L * h]; un = arco3(T1, [C[0] - m[0] / L * r, C[1] - m[1] / L * r], T2); }
    return [nu(e1, A, a, T1), nu(e2, B, b, T2), un && nueva({ ...un, layer: e1.layer, colorIndex: e1.colorIndex })];
  }

  // ---- Comandos
  const C = {
    *LINE() {
      let r = yield pt('Specify first point:'); const q = [r ? r.p : [...ult]];
      for (;;) { const b = q[q.length - 1]; r = yield pt('Specify next point' + (q.length > 2 ? ' or [Close/Undo]:' : q.length > 1 ? ' or [Undo]:' : ':'), { base: b }); if (!r) return; if (r.o === 'Undo') { vuelve(pila, rehace); q.pop(); continue; } if (r.o === 'Close') { pon1(seg(b, q[0])); return; } if (!dist(b, r.p)) continue; pon1(seg(b, r.p)); q.push(r.p); }
    },
    *PLINE() {
      let r = yield pt('Specify start point:'); if (!r) return; const q = [[...r.p, 0]], tan = []; let arco = false; // q[i][2] = curvatura del tramo que sale de i
      const comba = p => { const n = q.length - 1, t = tan[n - 1] ?? 0; let a = dir(q[n], p) - t; a = Math.atan2(Math.sin(a), Math.cos(a)); return [Math.tan(a / 2), t + 2 * a]; }, con = p => { const n = q.length - 1, l = q.map(x => [...x]); if (p) { if (arco) l[n][2] = comba(p)[0]; l.push([...p, 0]); } return l.length > 1 ? [poli(l.map(x => x), false)].map(e => e.type === 'LINE' ? { type: 'LWPOLYLINE', flag: 0, vertices: l.map(x => ({ x: x[0], y: x[1], bulge: x[2] })) } : e) : []; };
      const cierra = cer => { if (q.length < 2) return; if (!cer) { pon1(con(null)[0]); return; } const l = q.map(x => [...x]); if (arco) l[l.length - 1][2] = comba(q[0])[0]; pon1(poli(l, true)); };
      for (;;) {
        const n = q.length; r = yield pt(`Specify ${arco ? 'endpoint of arc' : 'next point'} or [${arco ? 'Line' : 'Arc'}${n > 2 ? '/Close' : ''}${n > 1 ? '/Undo' : ''}]:`, { base: q[n - 1], prev: con, recta: !arco }); if (!r) return cierra(false);
        if (r.o === 'Arc') arco = true; else if (r.o === 'Line') arco = false; else if (r.o === 'Undo') { q.pop(); tan.pop(); q[q.length - 1][2] = 0; } else if (r.o === 'Close') return cierra(true); else if (dist(q[n - 1], r.p)) { if (arco) { const [b, t] = comba(r.p); q[n - 1][2] = b; tan[n - 1] = t; } else tan[n - 1] = dir(q[n - 1], r.p); q.push([...r.p, 0]); }
      }
    },
    *CIRCLE() {
      let r = yield pt('Specify center point for circle or [3P/2P]:'); if (!r) return;
      if (r.o === '3P') { const a = yield pt('Specify first point on circle:'); if (!a) return; const b = yield pt('Specify second point on circle:', { base: a.p }); if (!b) return; const c = yield pt('Specify third point on circle:', { base: b.p, prev: v => v ? [centro3(a.p, b.p, v)] : [] }); if (!c) return; const o = centro3(a.p, b.p, c.p); if (!o) return di('Points are collinear.'); return pon1(o); }
      if (r.o === '2P') { const a = yield pt('Specify first end point of diameter:'); if (!a) return; const f = v => circ([(a.p[0] + v[0]) / 2, (a.p[1] + v[1]) / 2], dist(a.p, v) / 2), b = yield pt('Specify second end point of diameter:', { base: a.p, prev: v => v ? [f(v)] : [] }); if (b) pon1(f(b.p)); return; }
      const c = r.p; r = yield pt(`Specify radius of circle or [Diameter] <${n4(mem.radio)}>:`, { base: c, n: 1, prev: v => v ? [circ(c, dist(c, v))] : [] }); let R0 = !r ? mem.radio : r.n ?? (r.p ? dist(c, r.p) : null);
      if (r?.o) { r = yield num(`Specify diameter of circle <${n4(mem.radio * 2)}>:`); R0 = r ? r.n / 2 : mem.radio; } if (!(R0 > 0)) return di('Value must be positive and nonzero.'); rec('radio', R0); pon1(circ(c, R0));
    },
    *ARC() {
      let r = yield pt('Specify start point of arc or [Center]:'); if (!r) return;
      if (r.o) { const c = yield pt('Specify center point of arc:'); if (!c) return; const a = yield pt('Specify start point of arc:', { base: c.p }); if (!a) return; const f = v => ({ type: 'ARC', center: V2(c.p), radius: dist(c.p, a.p), startAngle: dir(c.p, a.p), endAngle: dir(c.p, v) + (dir(c.p, v) < dir(c.p, a.p) ? 2 * Math.PI : 0) }), b = yield pt('Specify end point of arc:', { base: c.p, prev: v => v ? [f(v)] : [] }); if (b) pon1(f(b.p)); return; }
      const a = r.p, b = yield pt('Specify second point of arc:', { base: a }); if (!b) return; const c = yield pt('Specify end point of arc:', { base: b.p, prev: v => v ? [arco3(a, b.p, v)] : [] }); if (!c) return; const o = arco3(a, b.p, c.p); if (!o) return di('Points are collinear.'); pon1(o);
    },
    *RECTANG() {
      const a = yield pt('Specify first corner point:'); if (!a) return; const f = v => poli([a.p, [v[0], a.p[1]], v, [a.p[0], v[1]]], true); let r = yield pt('Specify other corner point or [Dimensions]:', { base: a.p, recta: false, prev: v => v ? [f(v)] : [] }); if (!r) return;
      if (r.o) { const l = yield num('Specify length for rectangle:'); if (!l) return; const w = yield num('Specify width for rectangle:'); if (!w) return; return pon1(f([a.p[0] + l.n, a.p[1] + w.n])); } if (r.p[0] === a.p[0] || r.p[1] === a.p[1]) return di('Corners must be different.'); pon1(f(r.p));
    },
    *POLYGON() {
      let r = yield num(`Enter number of sides <${mem.lados}>:`); const n = r ? Math.round(r.n) : mem.lados; if (!(n >= 3 && n <= 1024)) return di('Requires an integer between 3 and 1024.'); rec('lados', n); const c = yield pt('Specify center of polygon:'); if (!c) return;
      r = yield txt('Enter an option [Inscribed in circle/Circumscribed about circle] <I>:', { solo: 1 }); const cir = r?.o?.startsWith('C'), k = cir ? 1 / Math.cos(Math.PI / n) : 1, f = v => poli(poligono(c.p, n, dist(c.p, v) * k, dir(c.p, v) + (cir ? Math.PI / n : 0)), true);
      r = yield pt('Specify radius of circle:', { base: c.p, n: 1, prev: v => v ? [f(v)] : [] }); if (!r) return; const rad = r.n; if (rad != null && !(rad > 0)) return di('Value must be positive and nonzero.'); pon1(r.p ? f(r.p) : poli(poligono(c.p, n, rad * k, -Math.PI / 2 - Math.PI / n), true));
    },
    *POINT() { for (;;) { const r = yield pt('Specify a point:'); if (!r) return; const p = { n: sigue(), E: r.p[0], N: r.p[1], Z: r.z ?? Topo.cota(terreno(), ...r.p), c: '' }; cambia(); puntos = [...puntos, p]; nuevosPuntos(); red(); di(`Survey point ${p.n}   ${xy(r.p)}${p.Z == null ? '' : '   Z = ' + n4(p.Z)}`); } },
    *TEXT() {
      const a = yield pt('Specify start point of text:'); if (!a) return; const h0 = mem.altura || altoTexto(); let r = yield pt(`Specify height <${n4(h0)}>:`, { base: a.p, n: 1 }); const al = !r ? h0 : r.n ?? dist(a.p, r.p); if (!(al > 0)) return di('Value must be positive and nonzero.'); rec('altura', al);
      r = yield { k: 'ang', msg: `Specify rotation angle of text <${az() ? 90 : 0}>:`, base: a.p }; const g = r ? r.r : 0; let p = a.p; for (;;) { r = yield txt('Enter text:'); if (!r) return; pon1(textoEnt(p, r.s, al, g)); p = va(p, al * 1.6, g - Math.PI / 2); }
    },
    *DIMALIGNED() { const a = yield pt('Specify first extension line origin:'); if (!a) return; const b = yield pt('Specify second extension line origin:', { base: a.p }); if (!b) return; const c = yield pt('Specify dimension line location:', { base: b.p, recta: false, prev: v => v ? cotaEnts(a.p, b.p, v) : [] }); if (!c) return; pon1(...cotaEnts(a.p, b.p, c.p)); di(`Dimension text = ${n4(m(dist(a.p, b.p)))}`); },
    *DIMLINEAR() {
      const a = yield pt('Specify first extension line origin:'); if (!a) return; const b = yield pt('Specify second extension line origin:', { base: a.p }); if (!b) return; let fz = null; const A = a.p, B = b.p, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
      const f = v => { const hor = fz ? fz === 'Horizontal' : Math.max(0, Math.abs(v[1] - my) - Math.abs(A[1] - B[1]) / 2) >= Math.max(0, Math.abs(v[0] - mx) - Math.abs(A[0] - B[0]) / 2), q = hor ? [B[0], A[1]] : [A[0], B[1]], l = cotaEnts(A, q, v); if (l.length) { const e = l[1].endPoint; l[1] = seg(B, [e.x, e.y]); } return l; };
      for (;;) { const c = yield pt('Specify dimension line location or [Horizontal/Vertical]:', { base: B, recta: false, prev: v => v ? f(v) : [] }); if (!c) return; if (c.o) { fz = c.o; continue; } const l = f(c.p); if (!l.length) return di('Points have no distance in that direction.'); pon1(...l); return; }
    },
    *MOVE() { if (!(yield* elegir())) return; let r = yield pt('Specify base point or [Displacement]:'); if (!r) return; if (r.o) { const d = yield pt('Specify displacement:'); if (d) aplicaM([1, 0, 0, 1, ...d.p]); return; } const b = r.p; r = yield pt('Specify second point or <use first point as displacement>:', { base: b, M: v => mueveM(b, v) }); aplicaM(r ? mueveM(b, r.p) : [1, 0, 0, 1, ...b]); },
    *COPY() { const o = yield* elegir(); if (!o) return; let r = yield pt('Specify base point or [Displacement]:'), n = 0; if (!r) return; if (r.o) { const d = yield pt('Specify displacement:'); if (d) aplicaM([1, 0, 0, 1, ...d.p], true); return; } const b = r.p; for (;;) { grupo = [...o]; r = yield pt(n ? 'Specify second point or [Exit/Undo] <Exit>:' : 'Specify second point or <use first point as displacement>:', { base: b, M: v => mueveM(b, v) }); if (r?.o === 'Undo') { vuelve(pila, rehace); n--; continue; } if (r?.o || (!r && n)) return; aplicaM(r ? mueveM(b, r.p) : [1, 0, 0, 1, ...b], true); if (!r) return; n++; } },
    *ROTATE() {
      if (!(yield* elegir())) return; const b = yield pt('Specify base point:'); if (!b) return; let cop = false, ref = 0;
      for (;;) { const r = yield { k: 'ang', msg: 'Specify rotation angle or [Copy/Reference]:', base: b.p, giro: 1, ref, M: v => sobre(b.p, dir(b.p, v) - ref) }; if (!r) return; if (r.o === 'Copy') { cop = true; continue; } if (r.o === 'Reference') { const q = yield { k: 'ang', msg: 'Specify the reference angle:', base: b.p }; if (!q) return; ref = q.r; const w = yield { k: 'ang', msg: 'Specify the new angle:', base: b.p, M: v => sobre(b.p, dir(b.p, v) - ref) }; if (w) aplicaM(sobre(b.p, w.r - ref), cop); return; } return aplicaM(sobre(b.p, r.r), cop); }
    },
    *SCALE() {
      if (!(yield* elegir())) return; const b = yield pt('Specify base point:'); if (!b) return; let cop = false;
      for (;;) { const r = yield num('Specify scale factor or [Copy/Reference]:'); if (!r) return; if (r.o === 'Copy') { cop = true; continue; } let k = r.n; if (r.o) { const a = yield num('Specify reference length <1.0000>:', { base: b.p }), c = yield num('Specify new length:', { base: b.p }); if (!c) return; k = c.n / (a ? a.n : 1); } if (!(k > 0) || !isFinite(k)) return di('Value must be positive and nonzero.'); return aplicaM(sobre(b.p, 0, k), cop); }
    },
    *MIRROR() {
      const o = yield* elegir(); if (!o) return; const a = yield pt('Specify first point of mirror line:'); if (!a) return; const b = yield pt('Specify second point of mirror line:', { base: a.p, prev: v => v && dist(a.p, v) ? o.slice(0, 200).map(e => espejo(e, a.p, v)) : [] }); if (!b || !dist(a.p, b.p)) return;
      const r = yield txt('Erase source objects? [Yes/No] <N>:', { solo: 1 }), l = o.map(e => espejo(e, a.p, b.p)), mal = l.filter(x => !x).length; if (mal) di(`${mal} objects cannot be mirrored here.`); if (mal === l.length) return; cambia(); const S = new Set(r?.o === 'Yes' ? o.filter((_, i) => l[i]) : []); ponEnts([...ents().filter(e => !S.has(e)), ...l.filter(Boolean)]); grupo = [];
    },
    *OFFSET() { let r = yield pt(`Specify offset distance <${n4(mem.desfase)}>:`, { n: 1 }); if (r?.p) { const b = yield pt('Specify second point:', { base: r.p }); if (!b) return; r = { n: dist(r.p, b.p) }; } const d = r ? r.n : mem.desfase; if (!(d > 0)) return di('Value must be positive and nonzero.'); rec('desfase', d); for (;;) { const e = yield ent('Select object to offset or [Exit]:'); if (!e || e.o) return; grupo = [e.e]; const s = yield pt('Specify point on side to offset:', { suelto: 1, prev: v => v ? [paralela(e.e, d, ...v)] : [] }); grupo = []; if (!s) return; const q = paralela(e.e, d, ...s.p); if (!q) { di('Cannot offset that object.'); continue; } cambia(); ponEnts([...ents(), q]); } },
    *TRIM() { for (;;) { const r = yield ent('Select object to trim or [Undo]:'); if (!r) return; if (r.o) { vuelve(pila, rehace); continue; } const l = recorta(r.e, ...r.p); typeof l === 'string' ? di(TRAD[l] || l) : cambiaPor(new Map([[r.e, l]])); } },
    *EXTEND() { for (;;) { const r = yield ent('Select object to extend or [Undo]:'); if (!r) return; if (r.o) { vuelve(pila, rehace); continue; } const l = extiende(r.e, ...r.p); typeof l === 'string' ? di(TRAD[l] || l) : cambiaPor(new Map([[r.e, l]])); } },
    *ERASE() { if (yield* elegir()) borraGrupo(); },
    *FILLET() { for (;;) { di(`Current settings: Radius = ${n4(mem.empalme)}`); const a = yield ent('Select first object or [Radius]:'); if (!a) return; if (a.o) { const r = yield num(`Specify fillet radius <${n4(mem.empalme)}>:`); if (r && r.n >= 0) rec('empalme', r.n); continue; } grupo = [a.e]; const b = yield ent('Select second object:'); grupo = []; if (!b) return; const l = esquina(a.e, a.p, b.e, b.p, mem.empalme); if (typeof l === 'string') return di(l); return cambiaPor(new Map([[a.e, [l[0]]], [b.e, [l[1], l[2]].filter(Boolean)]])); } },
    *CHAMFER() { for (;;) { di(`Current settings: Distance = ${n4(mem.chaflan)}`); const a = yield ent('Select first line or [Distance]:'); if (!a) return; if (a.o) { const r = yield num(`Specify chamfer distance <${n4(mem.chaflan)}>:`); if (r && r.n >= 0) rec('chaflan', r.n); continue; } grupo = [a.e]; const b = yield ent('Select second line:'); grupo = []; if (!b) return; const l = esquina(a.e, a.p, b.e, b.p, 0, mem.chaflan, mem.chaflan); if (typeof l === 'string') return di(l); return cambiaPor(new Map([[a.e, [l[0]]], [b.e, [l[1], l[2]].filter(Boolean)]])); } },
    *EXPLODE() { const o = yield* elegir(); if (!o) return; const M = new Map(o.map(e => [e, descompon(e)]).filter(x => x[1])); if (M.size < o.length) di(`${o.length - M.size} objects cannot be exploded here (only polylines).`); if (M.size) cambiaPor(M); grupo = []; },
    *JOIN() { const o = yield* elegir('Select objects to join:'); if (!o) return; const u = une([...o]); if (!u) return di('Objects cannot be joined: ends must touch.'); const S = new Set(o); cambia(); ponEnts([...ents().filter(e => !S.has(e)), u]); grupo = []; di(`${o.length} objects joined into 1 polyline`); },
    *MATCHPROP() { const a = yield ent('Select source object:'); if (!a) return; for (;;) { grupo = []; const b = yield ent('Select destination object(s):'); if (!b) return; grupo = [b.e]; edita(q => ({ ...q, layer: a.e.layer, colorIndex: a.e.colorIndex, color: a.e.color, ed: { ...q.ed, capa: true, col: true } })); } },
    *DIST() {
      const a = yield pt('Specify first point:'); if (!a) return; const b = yield pt('Specify second point:', { base: a.p }); if (!b) return; const A = a.p, B = b.p, r = dir(A, B), i = Topo.inverso(P3(A, { Z: a.z ?? null }), P3(B, { Z: b.z ?? null }));
      di(`Distance = ${n4(dist(A, B))},  Angle = ${cen() ? gon(deRad(r)) : deRad(r).toFixed(4) + '°'},  Azimuth = ${angT(i.z)}`); di(`Delta X = ${n4(B[0] - A[0])},  Delta Y = ${n4(B[1] - A[1])}` + (i.dz == null ? '' : `,  Delta Z = ${n4(i.dz)}`)); luego = () => dato(largo(dist(A, B)), textoTramo(P3(A, { Z: a.z ?? null }), P3(B, { Z: b.z ?? null })), [['Cerrar', ayuda]]);
    },
    *AREA() {
      const q = [], fin = (a, p) => { di(`Area = ${n4(a)},  Perimeter = ${n4(p)}`); luego = () => dato(sup2(a), `${(a * (UND[und]?.[1] || 1) ** 2 / 1e4).toFixed(4)} ha   Perímetro ${largo(p)}`, [['Cerrar', ayuda]]); };
      for (;;) { const n = q.length, r = yield pt(n ? `Specify next point${n > 1 ? ' or [Undo]' : ''}${n > 2 ? ' <Total>' : ''}:` : 'Specify first corner point or [Object]:', { base: q[n - 1], prev: v => { const l = v ? [...q, v] : q; return l.length > 1 ? [poli(l, l.length > 2)] : []; } }); if (!r) { if (n < 3) return; let p = 0; q.forEach((x, i) => p += dist(x, q[(i + 1) % n])); return fin(Topo.area(q), p); }
        if (r.o === 'Undo') { q.pop(); continue; } if (r.o) { const e = yield ent('Select objects:'); if (!e) return; if (e.e.type === 'CIRCLE') return fin(Math.PI * e.e.radius ** 2, 2 * Math.PI * e.e.radius); const s = dib.hojas[0].prims.find(x => x.e === e.e && x.k === 'l'), l = []; if (!s || s.p.length < 6) return di('Selected object does not have an area.'); for (let i = 0; i < s.p.length; i += 2) l.push([s.p[i], s.p[i + 1]]); let p = 0; for (let i = 1; i < l.length; i++) p += dist(l[i - 1], l[i]); if (dist(l[0], l[l.length - 1]) > 1e-9) p += dist(l[0], l[l.length - 1]); return fin(Topo.area(l), p); } q.push(r.p); }
    },
    *ID() {
      const r = yield pt('Specify point:'); if (!r) return; const z = r.z ?? Topo.cota(terreno(), ...r.p), q = geoDe(...r.p); di(`${xy(r.p)}   Z = ${z == null ? '-' : n4(z)}`); if (q) di(`UTM ${huso()}   ${Geo.texto(q)}`); luego = () => { sel = { id: 1, x: r.p[0], y: r.p[1], z }; abre('info'); red(); };
    },
    *LIST() { const o = yield* elegir(); if (!o) return; for (const e of o.slice(0, 20)) { const a = asas(e); di(`${e.type}  Layer: "${e.layer}"` + (e.radius ? `  center ${xy([e.center.x, e.center.y])}  radius ${n4(e.radius)}` : a.slice(0, 6).map(p => '  ' + n4(p[0]) + ',' + n4(p[1])).join(''))); } if (o.length === 1) luego = () => { grupo = o; sel = dib.hojas[0].prims.find(p => p.e === o[0]); if (sel) abre('info'); barra(); }; },
    *ZOOM() {
      const an = { ...v() }, r = yield pt('Specify corner of window, enter a scale factor (nX), or [All/Extents/Previous/Object]:', { x: 1, n: 1, suelto: 1 }); if (!r) return; const w = v(), ex = o => { const s = new Set(o), b = dib.hojas[0].prims.filter(p => s.has(p.e) && p.k !== 'r').reduce((q, p) => [Math.min(q[0], p.b[0]), Math.min(q[1], p.b[1]), Math.max(q[2], p.b[2]), Math.max(q[3], p.b[3])], [Infinity, Infinity, -Infinity, -Infinity]); encaja(b); };
      if (r.p) { const b = yield pt('Specify opposite corner:', { base: r.p, recta: false, suelto: 1, prev: q => q ? [poli([r.p, [q[0], r.p[1]], q, [r.p[0], q[1]]], true)] : [] }); if (!b) return; encaja([Math.min(r.p[0], b.p[0]), Math.min(r.p[1], b.p[1]), Math.max(r.p[0], b.p[0]), Math.max(r.p[1], b.p[1])], .02); } else if (r.n) w.k *= r.n; else if (r.o === 'Previous') { if (!vistaAnt) return di('No previous view saved.'); Object.assign(w, vistaAnt); } else if (r.o === 'Object') { const o = yield* elegir(); if (!o) return; ex(o); } else verTodo(); vistaAnt = an; redTodo();
    },
    *LAYER() { const r = yield txt('Enter layer name to make current, or press Enter to open the list:'); if (!r) { luego = () => abre('capas'); return; } const n = r.s.replace(/[<>\/\\":;?*|=`,]/g, '_'), k = dib.capas.find(k => k.nombre.toUpperCase() === n.toUpperCase()); if (!k) { dib.nuevaCapa(n, 7); di(`Layer "${n}" created.`); } ponCapa(k?.nombre || n); guardaLuego(); di(`Current layer: "${capaAct}"`); },
    *LAYOFF() { for (;;) { const r = yield ent('Select an object on the layer to be turned off or [Undo]:'); if (!r) return; if (r.o) { const c = C.LAYOFF.u?.pop(); if (c) { c.ve = true; redTodo(); guardaLuego(); } continue; } const c = dib.capas.find(c => c.nombre === r.e.layer); if (!c) continue; c.ve = false; (C.LAYOFF.u ||= []).push(c); redTodo(); guardaLuego(); di(`Layer "${c.nombre}" has been turned off.`); } },
    *LAYISO() { const o = yield* elegir('Select objects on the layer(s) to be isolated:'); if (!o) return; const s = new Set(o.map(e => e.layer)); dib.capas.forEach(c => c.ve = s.has(c.nombre)); grupo = []; redTodo(); guardaLuego(); di(`${s.size} layer(s) isolated. Use LAYON to turn all layers on.`); },
    *LAYON() { dib.capas.forEach(c => c.ve = true); redTodo(); guardaLuego(); di('All layers have been turned on.'); },
    *LAYMCUR() { const r = yield ent('Select object whose layer will become current:'); if (r) { ponCapa(r.e.layer); di(`Current layer: "${capaAct}"`); } },
    *U() { if (!pila.length) return di('Nothing to undo.'); vuelve(pila, rehace); }, *REDO() { if (!rehace.length) return di('Nothing to redo.'); vuelve(rehace, pila); },
    *ORTHO() { $('#orto').onclick(); di(orto ? '<Ortho on>' : '<Ortho off>'); }, *OSNAP() { $('#iman').onclick(); di(iman ? '<Osnap on>' : '<Osnap off>'); }, *REGEN() { redTodo(); di('Regenerating model.'); }, *PAN() { luego = () => elige('mano'); di('Drag with one finger to pan, two fingers to zoom.'); },
    *UNITS() { const r = yield txt(`Enter angle measurement [Autocad/Surveyor] <${az() ? 'Surveyor' : 'Autocad'}>:`, { solo: 1 }); if (r?.o) { conf.ang = r.o === 'Surveyor' ? 'azimut' : 'acad'; guardaConf(); } di(az() ? 'Angles: azimuth, 0° at North, clockwise.' : 'Angles: 0° at East, counterclockwise.'); },
    *UTM() { const r = yield txt(`Enter UTM zone and hemisphere <${huso()}>:`); if (r) { const q = r.s.toUpperCase().match(/^(\d{1,2})\s*([NS]?)$/); if (!q || +q[1] < 1 || +q[1] > 60) return di('Enter a zone from 1 to 60, for example 19S.'); ponHuso(+q[1], q[2] ? q[2] === 'S' : geoZ.s); } di(`Current zone: UTM ${huso()}, WGS84`); },
    *GEO() { const a = yield txt('Enter latitude (for example -33.4372 or 33d26\'14"S):'); if (!a) return; const b = yield txt('Enter longitude (for example -70.6506 or 70d39\'02"W):'); if (!b) return; const la = Geo.lee(a.s), lo = Geo.lee(b.s); if (la == null || lo == null || Math.abs(la) > 84 || Math.abs(lo) > 180) return di('Invalid latitude or longitude.'); const q = deGeo(la, lo), dl = Math.abs(((lo - (geoZ.h * 6 - 183) + 540) % 360) - 180); if (dl > 4) di(`Warning: that longitude is outside zone ${huso()}.`); ult = [q.E, q.N]; irA(q.E, q.N); redTodo(); di(`${xy(ult)}   (UTM ${huso()})`); luego = () => { sel = { id: 1, x: q.E, y: q.N, z: Topo.cota(terreno(), q.E, q.N) }; abre('info'); red(); }; },
    *COPYCLIP() { const o = yield* elegir(); if (!o) return; const n = copiaClip(o, null); if (n) { trasCopiar.g = o; di(`${n} objects copied to the clipboard.`); luego = trasCopiar; } },
    *COPYBASE() { const r = yield pt('Specify base point:'); if (!r) return; const o = yield* elegir(); if (!o) return; const n = copiaClip(o, r.p); if (n) { trasCopiar.g = o; di(`${n} objects copied. Base point ${xy(r.p)}`); luego = trasCopiar; } },
    *PASTECLIP() { if (!clip) return di('The clipboard is empty. Use COPYBASE first.'); const r = yield pt('Specify insertion point:', { prev: sombraClip }); if (r) luego = () => pega(r.p); },
    *PASTEORIG() { if (!clip) return di('The clipboard is empty. Use COPYBASE first.'); luego = () => pega(); },
    *LABEL() { luego = () => elige('etiqueta'); }, *PROFILE() { luego = () => { elige('perfil'); }; }, *POINTS() { luego = () => abre('puntos'); }, *PROPERTIES() { if (yield* elegir()) { const o = [...grupo]; luego = () => { grupo = o; sel = dib.hojas[0].prims.find(p => p.e === o[0]); if (sel) abre('info'); barra(); }; } },
    *NEW() { luego = planoNuevo; }, *OPEN() { luego = () => abre('archivos'); }, *SAVE() { luego = guardaDxf; }, *PLOT() { luego = () => abre('lamina'); }, *HELP() { luego = () => abre('comandos'); }
  };
  const TRAD = { 'No cruza con nada': 'Object does not intersect an edge.', 'No hay nada hasta donde extender': 'No edge in that direction.', 'Solo se extienden líneas y polilíneas abiertas': 'Cannot extend this object.', 'Hacen falta dos cruces para recortar un círculo': 'Circle must intersect twice.', 'Hacen falta dos cruces para recortar una figura cerrada': 'Closed object must intersect twice.', 'Tiene arcos: descomponla primero desde Datos': 'Polyline has arcs. EXPLODE it first.', 'Solo se recortan líneas, polilíneas, círculos y arcos': 'Cannot trim this object.' };
  // Comando: alias en inglés, alias en español, qué hace
  const LISTA = [
    ['LINE', 'L', 'LINEA', 'Línea'], ['PLINE', 'PL', 'POLILINEA', 'Polilínea, con arcos'], ['CIRCLE', 'C', 'CIRCULO', 'Círculo'], ['ARC', 'A', 'ARCO', 'Arco'], ['RECTANG', 'REC RECTANGLE RECT', 'RECTANGULO', 'Rectángulo'], ['POLYGON', 'POL', 'POLIGONO', 'Polígono regular'], ['TEXT', 'DT DTEXT T MT MTEXT', 'TEXTO TX TEXTOM', 'Texto'], ['DIMLINEAR', 'DLI DIM', 'ACOLINEAL COTA ACOTAR', 'Cota horizontal o vertical'], ['DIMALIGNED', 'DAL', 'ACOALINEADA', 'Cota alineada'],
    ['MOVE', 'M', 'DESPLAZA D MOVER', 'Mover'], ['COPY', 'CO CP', 'COPIA COPIAR', 'Copiar'], ['COPYBASE', 'CB', 'COPIABASE', 'Copiar con punto base, para otro plano'], ['COPYCLIP', '', 'COPIAPP', 'Copiar para otro plano'], ['PASTEORIG', 'PG', 'PEGAORIG', 'Pegar con coordenadas originales'], ['PASTECLIP', 'PC', 'PEGAPP PEGAR', 'Pegar en un punto'], ['ROTATE', 'RO', 'GIRA GI GIRAR', 'Girar'], ['SCALE', 'SC', 'ESCALA ES ESCALAR', 'Escalar'], ['MIRROR', 'MI', 'SIMETRIA SI ESPEJO', 'Simetría'], ['OFFSET', 'O', 'DESFASE EQDIST PARALELA', 'Paralela'], ['TRIM', 'TR', 'RECORTA RR RECORTAR', 'Recortar'], ['EXTEND', 'EX', 'ALARGA AL EXTENDER', 'Extender'], ['FILLET', 'F', 'EMPALME MP', 'Empalme de dos líneas'], ['CHAMFER', 'CHA', 'CHAFLAN CH', 'Chaflán de dos líneas'], ['ERASE', 'E DELETE', 'BORRA B BORRAR ELIMINAR', 'Borrar'], ['EXPLODE', 'X', 'DESCOMP DP DESCOMPONER EXPLOTAR', 'Descomponer polilíneas'], ['JOIN', 'J PEDIT', 'UNIR JUNTAR COMBINAR', 'Unir'], ['MATCHPROP', 'MA', 'IGUALARPROP IP', 'Copiar capa y color'],
    ['ID', '', '', 'Coordenadas de un punto'], ['DIST', 'DI', 'DISTANCIA MEDIR', 'Distancia, ángulo y deltas'], ['AREA', 'AA', '', 'Área y perímetro'], ['LIST', 'LI LS', 'LISTA', 'Datos de un objeto'], ['PROPERTIES', 'PR PROPS', 'PROPIEDADES', 'Propiedades'],
    ['ZOOM', 'Z', 'TODO', 'Zoom: E todo, P anterior'], ['PAN', 'P', 'ENCUADRE', 'Mover la vista'], ['REGEN', 'RE', 'RG', 'Redibujar'], ['LAYER', 'LA', 'CAPA CA CAPAS', 'Capa actual o lista'], ['LAYOFF', '', 'CAPADES', 'Apagar la capa de un objeto'], ['LAYISO', '', 'CAPAAISLA', 'Aislar capas'], ['LAYON', '', 'CAPAACT', 'Encender todas las capas'], ['LAYMCUR', '', '', 'Usar la capa de un objeto'],
    ['U', 'UNDO', 'DESHACER', 'Deshacer'], ['REDO', '', 'REHACER', 'Rehacer'], ['ORTHO', 'F8', 'ORTO', 'Orto sí o no'], ['OSNAP', 'OS F3', 'REFENT', 'Imán sí o no'], ['UNITS', 'UN', 'UNIDADES', 'Ángulos: AutoCAD o azimut'],
    ['LABEL', 'ET', 'ETIQUETA ETIQUETAR', 'Etiqueta de largo, área o cota'], ['POINT', 'PO', 'PUNTO PU', 'Punto topográfico'], ['POINTS', '', 'PUNTOS', 'Lista de puntos'], ['PROFILE', '', 'PERFIL', 'Perfil del terreno'], ['UTM', '', 'HUSO', 'Huso UTM'], ['GEO', 'LATLON', '', 'Ir a una latitud y longitud'],
    ['NEW', '', 'NUEVO', 'Plano nuevo'], ['OPEN', '', 'ABRE ABRIR', 'Planos recientes'], ['SAVE', 'QSAVE SAVEAS DXFOUT', 'GUARDAR', 'Guardar DXF'], ['PLOT', 'PRINT', 'TRAZAR IMPRIMIR', 'PDF a escala, con viñeta'], ['HELP', '?', 'AYUDA', 'Esta lista']];
  const DICC = new Map(); for (const [n, a, b] of LISTA) for (const k of [n, ...a.split(' ')]) if (k) DICC.set(k, n); for (const [n, , b] of LISTA) for (const k of b.split(' ')) if (k && !DICC.has(k)) DICC.set(k, n);
  const limpiaN = s => s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^['_.\-]+/, '');
  // Sugerencias mientras se escribe: primero el atajo exacto, luego por comienzo en inglés o español, y al final por lo que hace
  const claves = LISTA.map(l => ({ l, k: [l[0], ...l[1].split(' '), ...l[2].split(' ')].filter(Boolean), d: limpiaN(l[3]).split(/[^A-Z0-9]+/) }));
  function sugiere(t) { t = limpiaN(t); if (!t || /^[@#\d<]/.test(t)) return []; const usado = guard('cmduso') || {}, P = claves.map(({ l, k, d }, i) => { const m = k.find(x => x === t) || k.filter(x => x.startsWith(t)).sort((a, b) => (a === l[0] ? 0 : 1) - (b === l[0] ? 0 : 1) || a.length - b.length)[0], q = DICC.get(t) === l[0] ? 0 : l[0].startsWith(t) ? 1 : m ? 2 : t.length > 2 && (d.some(x => x.startsWith(t)) || k.some(x => x.includes(t))) ? 3 : 9; return { l, m, q, i, u: usado[l[0]] || 0 }; }).filter(x => x.q < 9); return P.sort((a, b) => a.q - b.q || b.u - a.u || a.i - b.i).slice(0, 7); }
  let sug = [], iS = 0; const cierraS = () => { sug = []; iS = 0; $('#cmdS').hidden = true; document.body.classList.remove('consug'); };
  const elegido = t => sug.length && sug[iS] && (iS || sug[iS].q < 3) && (iS || limpiaN(t).length > 1 || DICC.has(limpiaN(t))) ? sug[iS].l[0] : null; // lo que corre al dar Enter
  function verS(mueve) { const t = $('#orden').value; if (g || !dib || /\s/.test(t)) return cierraS(); if (mueve) iS = (iS + mueve + sug.length) % sug.length; else { sug = sugiere(t); iS = 0; } if (!sug.length) return cierraS(); document.body.classList.add('consug'); const z = $('#cmdS'); z.hidden = false; z.replaceChildren(...sug.map(({ l, m }, i) => { const at = l[1].split(' ')[0], b = h('button', { type: 'button', className: i === iS ? 'si' : '', role: 'option', 'aria-selected': i === iS, on: () => { quita(); cierraS(); run(l[0]); } }, h('b', {}, l[0]), h('i', {}, m && m !== l[0] && m !== at ? m : at), h('span', {}, l[3])); b.onpointerdown = e => e.preventDefault(); return b; })); z.children[iS]?.scrollIntoView({ block: 'nearest' }); }
  const SIN_HOJA = new Set(['ZOOM', 'PAN', 'REGEN', 'U', 'REDO', 'ORTHO', 'OSNAP', 'UNITS', 'UTM', 'NEW', 'OPEN', 'SAVE', 'PLOT', 'HELP', 'POINTS', 'LAYER', 'LAYON']);

  // ---- Marcha
  function run(n) {
    if (g) cancela(true); if (!dib) return; if (!enModelo() && !SIN_HOJA.has(n)) ponHoja(0); if (prop) prop = null; if (sel) cierra(); nom = ultimo = n; { const u = guard('cmduso') || {}; u[n] = (u[n] || 0) + 1; guard('cmduso', u); } cierraS(); luego = null; di('Command: ' + n); if (n !== 'MOVE' && util !== 'mano') { grupo = []; } g = C[n](); avanza();
  }
  function avanza(x) { let r; fija = null; const G = g; try { r = G.next(x); } catch (e) { console.error(e); di('Command failed: ' + e.message); r = { done: true }; } if (g !== G) return; if (r.done) return fin(); req = r.value; prepara(); }
  function fin() { const f = luego; g = req = luego = fija = null; op = null; util = 'mano'; grupo = []; $('#dato').hidden = true; marcaH(); barra(); pinta(); red(); f?.(); }
  function cancela(callado) { if (!g) return; const G = g; g = req = luego = fija = null; try { G.return(); } catch {} op = null; if (!callado) di('*Cancel*'); util = 'mano'; grupo = []; $('#dato').hidden = true; marcaH(); barra(); pinta(); red(); }
  function prepara() {
    cierraS(); const k = req.k; op = null; $('#vuelo').hidden = true;
    if (k === 'sel') util = 'mano'; else { util = 'cmd'; if (k === 'pt' || k === 'ent' || req.base) op = { t: 'cmd', x: 1, p: req.base ? [req.base] : [], pts: [null], prev: req.prev, M: req.M, suelto: k === 'ent' || req.suelto, recta: req.recta !== false }; }
    capa.style.cursor = k === 'sel' ? 'default' : 'crosshair'; $('#dato').hidden = true; marcaH(); barra(); pinta(); red();
  }
  const ver = p => { const [x, y] = aPant(...p); if (x < 0 || y < 0 || x > W || y > HH) { v().x = p[0]; v().y = p[1]; redTodo(); } };
  function ajusta() { // distancia o ángulo escritos antes de tocar
    if (!op?.vivo || !fija || !op.p.length) return; const b = op.p[0]; let r = dir(b, op.vivo), d = dist(b, op.vivo); if (fija.r != null) { const c = Math.cos(r - fija.r) * d; r = fija.r; d = c; } if (fija.d != null) d = d < 0 ? -fija.d : fija.d; op.vivo = va(b, d, r); op.ref = null; op.pt = null;
  }
  function punto(p, q) { // llega un toque
    if (!req) return elige('mano'); const k = req.k;
    if (k === 'ent') { const e = Motor.toca(H().prims, ...p, 18 * DPR / v().k)?.e; if (!e) { di('Nothing selected.'); op.vivo = null; return red(); } return avanza({ e, p }); }
    if (k === 'pt') { ult = p; return avanza({ p, z: q?.Z }); }
    if (k === 'num' && req.base) return avanza({ n: dist(req.base, p) }); if (k === 'ang' && req.base) return avanza({ r: dir(req.base, p) - (req.ref || 0) });
    op = null; aviso('Ese dato se escribe'); red();
  }
  function dato1(s) { // interpreta un dato escrito; false si no vale
    const k = req.k, o = opcion(s);
    if (k === 'txt') { if (o && opciones(req.msg).length) return avanza({ o }), true; if (req.solo) return false; return avanza({ s }), true; }
    if (k === 'sel') { const q = limpiaN(s); if (q === 'ALL' || q === 'TODO' || q === 'T') grupo = ents().filter(e => dib.capas.find(c => c.nombre === e.layer)?.ve !== false); else if (q === 'L' || q === 'LAST') grupo = [...new Set([...grupo, ...ents().slice(-1)])]; else if (q === 'P' || q === 'PREVIOUS') { const S = new Set(ents()); grupo = [...new Set([...grupo, ...previa.filter(e => S.has(e))])]; } else return false; di(`${grupo.length} found`); barra(); red(); return true; }
    if (o) return avanza({ o }), true;
    if (k === 'pt' && req.x && /^[\d.]+XP?$/i.test(s)) return avanza({ n: parseFloat(s) }), true;
    const n = nume(s); if (k === 'num') { if (n == null) return false; return avanza({ n }), true; }
    if (k === 'ang') { if (req.giro) { const a = gr(s); if (a == null) return false; return avanza({ r: giro(a) }), true; } const r = rumbo(s); if (r == null) return false; return avanza({ r }), true; }
    if (k === 'ent') return false;
    if (n != null && req.n) return avanza({ n }), true;
    if (n != null && req.base) { if (op?.vivo) { const p = va(req.base, n, dir(req.base, op.vivo)); ult = p; avanza({ p }); return true; } fija = { ...fija, d: n }; di(`Distance = ${n4(n)}. Tap the direction or type <angle.`); return true; }
    if (/^</.test(s) && req.base) { const r = rumbo(s.slice(1)); if (r == null) return false; if (fija?.d != null) { const p = va(req.base, fija.d, r); ult = p; avanza({ p }); ver(p); return true; } fija = { r }; di(`Angle Override: ${s.slice(1)}`); return true; }
    if (/^(END|MID|CEN|INT|NOD|QUA|NEA|PER|TAN|EXT)[A-Z]*$/i.test(s)) { di(/^(PER|TAN|EXT)/i.test(s) ? 'That object snap is not available yet.' : 'Osnap finds that point by itself: tap near it.'); return true; }
    const c = coord(s, req.base); if (!c) return false; if (c.mal) { di(c.mal); return true; } ult = c.p; const p = c.p; avanza({ p, z: c.z }); ver(p); return true;
  }
  function mete(linea) { // lo escrito en la línea; el espacio vale como Enter
    let s = linea.trim(); if (!s) return enter(); let primero = true;
    while (s) {
      if (g) { const lib = req.k === 'txt' && !req.solo, i = lib ? -1 : s.search(/\s/), t = i < 0 ? s : s.slice(0, i); s = i < 0 ? '' : s.slice(i).trim(); di(`${req.msg} ${t}`); if (!dato1(t)) { di(req.k === 'ent' || req.k === 'sel' ? 'Tap the object, or press Enter to finish.' : req.k === 'pt' ? 'Point or option keyword required.' : 'Invalid input.'); return true; } }
      else { const i = s.search(/\s/), t = i < 0 ? s : s.slice(0, i), n = DICC.get(limpiaN(t)) || DICC.get(t) || (limpiaN(t).length > 1 && sugiere(t).filter(x => x.q < 3)[0]?.l[0]); if (!n) { if (primero && /^[@#\d.-]/.test(t)) { di('Start a command first, for example L.'); return true; } di(`Unknown command "${t.toUpperCase()}". Type ? for the list.`); return primero ? false : true; } s = i < 0 ? '' : s.slice(i).trim(); run(n); }
      primero = false;
    }
    return true;
  }
  function enter() { if (g) { if (req.k === 'sel' && !grupo.length) { di('*No selection*'); } avanza(null); } else if (ultimo) run(ultimo); return true; }
  function lectura() { // medida en directo mientras se arrastra
    if (!op?.vivo || op.suelto) return; const p = op.vivo, b = op.p[0], q = op.ref ? op.ref + '\n' : ''; b ? dato(largo(dist(b, p)), `${q}∠ ${cen() ? gon(deRad(dir(b, p))) : deRad(dir(b, p)).toFixed(3) + '°'}   Azimut ${angT(Topo.azimut(P3(b), P3(p)))}`) : dato('', `${q}E ${fd(p[0])}   N ${fd(p[1])}`);
  }

  // ---- Barra
  const RAP = ['ET', 'L', 'PL', 'C', 'REC', 'ID', 'DI', 'AA', 'M', 'CO', 'CB', 'PG', 'PC', 'O', 'TR', 'EX', 'F', 'E', 'A', 'T', 'RO', 'MI', 'LA', 'Z', 'U', '?'];
  let abierto = false; const quita = () => { $('#orden').value = ''; cierraS(); };
  function pinta() {
    if ($('#cmd').hidden) return; const L = $('#cmdH'); L.replaceChildren(...hist.slice(abierto ? -200 : -2).map(s => h('div', {}, s))); L.scrollTop = 1e6; L.classList.toggle('todo', abierto);
    $('#cmdP').textContent = req ? req.msg.replace(/( or)?\s*\[[^\]]+\]/, '') : 'Command:'; const o = req ? req.k === 'sel' ? ['All', 'Previous', 'Last'] : opciones(req.msg) : RAP;
    $('#cmdO').replaceChildren(...o.map(t => h('button', { type: 'button', className: 'sec', title: req ? '' : LISTA.find(l => l[0] === DICC.get(t))?.[3], on: () => { quita(); mete(t); } }, t))); $('#cmdO').hidden = !o.length; $('#cmdO').scrollLeft = 0; $('#cmdX').hidden = !req;
  }
  function muestra(x, t) { $('#cmd').hidden = !x; document.body.classList.toggle('concmd', x); $('#bOrden').setAttribute('aria-pressed', x); conf.cmd = x; guardaConf(); if (!x) cancela(); else { pinta(); if (t != null) { const i = $('#orden'); i.value = t; i.focus(); } } }
  $('#cmdH').onclick = () => { abierto = !abierto; pinta(); }; $('#cmdX').onclick = () => { quita(); cancela(); };
  return { get activo() { return !!g; }, get selec() { return req?.k === 'sel'; }, get libre() { return req?.k === 'txt' && !req.solo; }, get deshace() { return !!req && opciones(req.msg).includes('Undo'); }, run, mete, enter, cancela, punto, ajusta, lectura, muestra, pinta, di, verS, cierraS, elegido: () => elegido($('#orden').value), get sugiriendo() { return sug.length > 0; },  coord, LISTA, espejo };
};
