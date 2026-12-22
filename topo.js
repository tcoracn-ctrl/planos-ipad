const Topo = (() => {
  const RAD = 180 / Math.PI;
  const azimut = (a, b) => {
    const z = Math.atan2(b.E - a.E, b.N - a.N) * RAD;
    return z < 0 ? z + 360 : z;
  };
  const gms = (g) => {
    let s = Math.round(g * 3600) % 1296e3;
    const G = Math.floor(s / 3600);
    s -= G * 3600;
    const M = Math.floor(s / 60);
    s -= M * 60;
    return `${G}°${String(M).padStart(2, "0")}'${String(s).padStart(2, "0")}"`;
  };
  const rumbo = (z) => {
    const [a, ns, ew] = z <= 90 ? [z, "N", "E"] : z <= 180 ? [180 - z, "S", "E"] : z <= 270 ? [z - 180, "S", "W"] : [360 - z, "N", "W"];
    return `${ns} ${gms(a)} ${ew}`;
  };
  const inverso = (a, b) => {
    const d = Math.hypot(b.E - a.E, b.N - a.N), z = azimut(a, b), dz = a.Z != null && b.Z != null ? b.Z - a.Z : null;
    return { d, z, dz, inc: dz == null ? null : Math.hypot(d, dz), pend: dz == null || !d ? null : dz / d * 100 };
  };
  const area = (p) => {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      s += (a[0] - p[0][0]) * (b[1] - p[0][1]) - (b[0] - p[0][0]) * (a[1] - p[0][1]);
    }
    return Math.abs(s) / 2;
  };
  const ORD = { PNEZD: "nNEZc", PENZD: "nENZc", NEZD: "NEZc", ENZD: "ENZc" };
  function separa(txt) {
    const ls = txt.replace(/^\ufeff/, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^[#;/]/.test(l)), m = ls.slice(0, 20);
    const todos = (r) => m.length && m.filter((l) => r.test(l)).length > m.length / 2;
    const sep = todos(/\t/) ? "	" : todos(/;/) ? ";" : todos(/,.*,/) ? "," : /\s+/;
    return ls.map((l) => {
      const f = l.split(sep).map((x) => x.trim().replace(/^"|"$/g, ""));
      return sep === "," ? f : f.map((x) => /^-?\d+,\d+$/.test(x) ? x.replace(",", ".") : x);
    });
  }
  const num = (s) => s != null && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? +s : NaN;
  function adivina(fs) {
    const cab = (fs[0] || []).map((s) => s.toLowerCase()), i = (r) => cab.findIndex((s) => r.test(s)), n = i(/^(n|norte|northing|y|coord.*n.*)$/), e = i(/^(e|este|easting|x|coord.*e.*)$/);
    if (n >= 0 && e >= 0) {
      const id2 = Math.min(n, e) > 0;
      return (id2 ? "P" : "") + (n < e ? "NE" : "EN") + "ZD";
    }
    const d = fs.filter((f2) => !isNaN(num(f2[1]))).slice(0, 50);
    if (!d.length) return "PNEZD";
    const f = d[0], id = f.length >= 4 && !isNaN(num(f[2])) && (isNaN(num(f[0])) || d.every((r) => Number.isInteger(num(r[0])) || isNaN(num(r[0]))) && (f.length > 4 || !isNaN(num(f[3]))));
    const [a, b] = id ? [num(f[1]), num(f[2])] : [num(f[0]), num(f[1])];
    const este = (v) => v >= 1e5 && v < 1e6;
    return (id ? "P" : "") + (este(a) && b >= 1e6 ? "EN" : "NE") + "ZD";
  }
  function puntos(fs, orden, desde = 1) {
    const o = ORD[orden], out = [];
    let mal = 0, k = desde;
    for (const f of fs) {
      const p = { n: "", N: NaN, E: NaN, Z: null, c: "" };
      [...o].forEach((q, i) => {
        const v = f[i];
        if (q === "n") p.n = v || "";
        else if (q === "c") p.c = f.slice(i).filter(Boolean).join(" ");
        else if (q === "Z") {
          const z = num(v);
          p.Z = isNaN(z) ? null : z;
        } else p[q] = num(v);
      });
      if (isNaN(p.N) || isNaN(p.E)) {
        if (f !== fs[0]) mal++;
        continue;
      }
      if (!p.n) p.n = String(k++);
      out.push(p);
    }
    return { puntos: out, mal };
  }
  function malla(ps, lado = 0) {
    const v = /* @__PURE__ */ new Map();
    ps.forEach((p) => {
      if (p.Z != null) v.set(p.E.toFixed(4) + "," + p.N.toFixed(4), p);
    });
    const q = [...v.values()];
    if (q.length < 3) return { p: q, t: [] };
    const x = q[0].E, y = q[0].N, T = Delaunator.from(q, (p) => p.E - x, (p) => p.N - y).triangles, t = [];
    for (let i = 0; i < T.length; i += 3) {
      const a = q[T[i]], b = q[T[i + 1]], c = q[T[i + 2]];
      if (lado > 0 && Math.max(Math.hypot(a.E - b.E, a.N - b.N), Math.hypot(b.E - c.E, b.N - c.N), Math.hypot(c.E - a.E, c.N - a.N)) > lado) continue;
      t.push([a, b, c]);
    }
    return { p: q, t };
  }
  function curvas(m, paso) {
    const niv = /* @__PURE__ */ new Map();
    if (!(paso > 0)) return [];
    let lo = Infinity, hi = -Infinity;
    m.t.flat().forEach((p) => {
      lo = Math.min(lo, p.Z);
      hi = Math.max(hi, p.Z);
    });
    if ((hi - lo) / paso > 500) return null;
    for (const t of m.t) {
      const z0 = Math.min(t[0].Z, t[1].Z, t[2].Z), z1 = Math.max(t[0].Z, t[1].Z, t[2].Z);
      for (let k = Math.ceil(z0 / paso); k * paso <= z1; k++) {
        const z = k * paso + 1e-7, c = [];
        for (let i = 0; i < 3; i++) {
          let a = t[i], b = t[(i + 1) % 3];
          if (a.Z > z === b.Z > z) continue;
          if (a.E > b.E || a.E === b.E && a.N > b.N) [a, b] = [b, a];
          const f = (z - a.Z) / (b.Z - a.Z);
          c.push([a.E + f * (b.E - a.E), a.N + f * (b.N - a.N)]);
        }
        if (c.length === 2) {
          niv.has(k) || niv.set(k, []);
          niv.get(k).push(c);
        }
      }
    }
    const out = [], K = (p) => p[0].toFixed(3) + "," + p[1].toFixed(3);
    for (const [k, segs] of niv) {
      const en = /* @__PURE__ */ new Map(), us = /* @__PURE__ */ new Set();
      segs.forEach((s, i) => s.forEach((p) => {
        const q = K(p);
        en.has(q) ? en.get(q).push(i) : en.set(q, [i]);
      }));
      segs.forEach((s, i) => {
        if (us.has(i)) return;
        us.add(i);
        const l = [...s];
        for (const fin of [1, 0]) for (; ; ) {
          const p = fin ? l[l.length - 1] : l[0], j = (en.get(K(p)) || []).find((j2) => !us.has(j2));
          if (j == null) break;
          us.add(j);
          const o = K(segs[j][0]) === K(p) ? segs[j][1] : segs[j][0];
          fin ? l.push(o) : l.unshift(o);
        }
        out.push({ z: +(k * paso).toFixed(6), m: k % 5 === 0, p: l });
      });
    }
    return out;
  }
  function rejilla(m) {
    if (m.g) return m.g;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const t of m.t) for (const p of t) {
      x0 = Math.min(x0, p.E);
      y0 = Math.min(y0, p.N);
      x1 = Math.max(x1, p.E);
      y1 = Math.max(y1, p.N);
    }
    const n = Math.max(1, Math.min(200, Math.ceil(Math.sqrt(m.t.length / 2)))), a = (x1 - x0) / n || 1, b = (y1 - y0) / n || 1, c = Array.from({ length: n * n }, () => []), k = (v, o, d) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / d)));
    for (const t of m.t) {
      const i0 = k(Math.min(t[0].E, t[1].E, t[2].E), x0, a), i1 = k(Math.max(t[0].E, t[1].E, t[2].E), x0, a), j0 = k(Math.min(t[0].N, t[1].N, t[2].N), y0, b), j1 = k(Math.max(t[0].N, t[1].N, t[2].N), y0, b);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) c[i * n + j].push(t);
    }
    return m.g = { en: (E, N) => E < x0 - 1e-6 || E > x1 + 1e-6 || N < y0 - 1e-6 || N > y1 + 1e-6 ? [] : c[k(E, x0, a) * n + k(N, y0, b)] };
  }
  const cota = (m, E, N) => {
    if (!m.t.length) return null;
    for (const [a, b, c] of rejilla(m).en(E, N)) {
      const d = (b.N - c.N) * (a.E - c.E) + (c.E - b.E) * (a.N - c.N);
      if (!d) continue;
      const u = ((b.N - c.N) * (E - c.E) + (c.E - b.E) * (N - c.N)) / d, v = ((c.N - a.N) * (E - c.E) + (a.E - c.E) * (N - c.N)) / d;
      if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) return u * a.Z + v * b.Z + (1 - u - v) * c.Z;
    }
    return null;
  };
  function perfil(m, eje, n = 240) {
    const L = [];
    let tot = 0;
    for (let i = 0; i < eje.length - 1; i++) {
      const d = Math.hypot(eje[i + 1][0] - eje[i][0], eje[i + 1][1] - eje[i][1]);
      L.push([tot, d, i]);
      tot += d;
    }
    const out = [];
    for (let j = 0; j <= n; j++) {
      const s = tot * j / n, [s0, d, i] = [...L].reverse().find((l) => l[0] <= s + 1e-9), f = d ? (s - s0) / d : 0;
      out.push({ s, z: cota(m, eje[i][0] + f * (eje[i + 1][0] - eje[i][0]), eje[i][1] + f * (eje[i + 1][1] - eje[i][1])) });
    }
    return { tot, pts: out };
  }
  function enEje(eje, s) {
    let t = 0;
    for (let i = 0; i < eje.length - 1; i++) {
      const [a, b] = [eje[i], eje[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!d) continue;
      if (s <= t + d + 1e-9 || i === eje.length - 2) {
        const f = (s - t) / d;
        return { x: a[0] + f * (b[0] - a[0]), y: a[1] + f * (b[1] - a[1]), u: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] };
      }
      t += d;
    }
    return null;
  }
  const enRas = (R, s) => {
    if (s <= R[0][0]) return R[0][1];
    for (let i = 1; i < R.length; i++) if (s <= R[i][0]) {
      const [a, b] = [R[i - 1], R[i]];
      return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0] || 1);
    }
    return R[R.length - 1][1];
  };
  function seccion(m, eje, s, { sem, ancho: b, tc, tr }, zr) {
    const q = enEje(eje, s), T = (o) => cota(m, q.x + q.u[1] * o, q.y - q.u[0] * o), n = 120, pts = [];
    for (let i = -n; i <= n; i++) {
      const o = sem * i / n;
      pts.push([o, T(o)]);
    }
    if (zr == null) return { s, pts, zr };
    const lado = (sg) => {
      const e = b / 2, te = T(sg * e);
      if (te == null) return null;
      const cor = te > zr, D = (o) => cor ? zr + (o - e) / (tc || 1e-6) : zr - (o - e) / (tr || 1e-6);
      let ant = te - zr, oa = e;
      if (Math.abs(ant) < 1e-9) return { o: e, z: zr, cor };
      const N = 400;
      for (let i = 1; i <= N; i++) {
        const o = e + (sem - e) * i / N, t = T(o);
        if (t == null) return null;
        const d = t - D(o);
        if (d === 0 || d > 0 !== ant > 0) {
          const f = ant / (ant - d), c = oa + (o - oa) * f;
          return { o: c, z: D(c), cor };
        }
        ant = d;
        oa = o;
      }
      return null;
    }, I = lado(-1), Dr = lado(1);
    if (!I || !Dr) return { s, pts, zr, abierta: true };
    const dis = [[-I.o, I.z], [-b / 2, zr], [b / 2, zr], [Dr.o, Dr.z]], Z = (o) => o < -b / 2 ? I.z + (zr - I.z) * (o + I.o) / (I.o - b / 2 || 1) : o > b / 2 ? zr + (Dr.z - zr) * (o - b / 2) / (Dr.o - b / 2 || 1) : zr;
    let corte = 0, relleno = 0;
    for (const [a, c] of [[-I.o, -b / 2], [-b / 2, b / 2], [b / 2, Dr.o]]) {
      const N = 160, h = (c - a) / N;
      if (h <= 0) continue;
      let p = T(a) - Z(a);
      for (let i = 1; i <= N; i++) {
        const o = a + h * i, d = T(o) - Z(o);
        if (p >= 0 && d >= 0) corte += (p + d) / 2 * h;
        else if (p <= 0 && d <= 0) relleno -= (p + d) / 2 * h;
        else {
          const f = p / (p - d);
          if (p > 0) {
            corte += p * f * h / 2;
            relleno -= d * (1 - f) * h / 2;
          } else {
            relleno -= p * f * h / 2;
            corte += d * (1 - f) * h / 2;
          }
        }
        p = d;
      }
    }
    return { s, pts, zr, dis, corte, relleno };
  }
  function secciones(m, eje, c, ras) {
    let tot = 0;
    for (let i = 1; i < eje.length; i++) tot += Math.hypot(eje[i][0] - eje[i - 1][0], eje[i][1] - eje[i - 1][1]);
    const l = [], n = Math.min(400, Math.floor(tot / c.cada + 1e-9));
    for (let i = 0; i <= n; i++) l.push(i * c.cada);
    if (tot - l[l.length - 1] > c.cada * 0.02) l.push(tot);
    const q = l.map((s) => seccion(m, eje, s, c, ras && enRas(ras, s)));
    let corte = 0, relleno = 0, sin = 0;
    q.forEach((a, i) => {
      if (ras && a.corte == null) sin++;
      if (i) {
        const b = q[i - 1], d = a.s - b.s;
        if (a.corte != null && b.corte != null) {
          corte += (a.corte + b.corte) / 2 * d;
          relleno += (a.relleno + b.relleno) / 2 * d;
        }
      }
      a.vc = corte;
      a.vr = relleno;
    });
    return { l: q, corte, relleno, sin, tot };
  }
  function volumen(m, ref) {
    let corte = 0, relleno = 0, sup = 0;
    const S = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    for (const t of m.t) {
      const v = t.map((p2) => [p2.E - t[0].E, p2.N - t[0].N, p2.Z - ref]);
      sup += S(...v);
      const pon = (a2, b2, c2) => {
        const h = (a2[2] + b2[2] + c2[2]) / 3 * S(a2, b2, c2);
        h > 0 ? corte += h : relleno -= h;
      };
      const pos = v.filter((p2) => p2[2] > 0);
      if (pos.length === 0 || pos.length === 3) {
        pon(...v);
        continue;
      }
      const i = v.findIndex((p2) => p2[2] > 0 === (pos.length === 1)), a = v[i], b = v[(i + 1) % 3], c = v[(i + 2) % 3];
      const cr = (q2) => {
        const f = a[2] / (a[2] - q2[2]);
        return [a[0] + f * (q2[0] - a[0]), a[1] + f * (q2[1] - a[1]), 0];
      }, p = cr(b), q = cr(c);
      pon(a, p, q);
      pon(p, b, c);
      pon(p, c, q);
    }
    return { corte, relleno, sup };
  }
  const csv = (ps) => "Punto,Norte,Este,Cota,Codigo\n" + ps.map((p) => [p.n, p.N.toFixed(3), p.E.toFixed(3), p.Z == null ? "" : p.Z.toFixed(3), /[",]/.test(p.c) ? `"${p.c.replace(/"/g, '""')}"` : p.c].join(",")).join("\n") + "\n";
  function dxf({ puntos: puntos2 = [], curvas: curvas2 = [], marcas = [], alto = 1 }) {
    const o = [], g = (...a) => {
      for (let i = 0; i < a.length; i += 2) o.push(a[i], typeof a[i + 1] === "number" && a[i] >= 10 && a[i] < 60 ? a[i + 1].toFixed(4) : String(a[i + 1]));
    };
    const asc = (s) => String(s).replace(/[\r\n]+/g, " ").replace(/[^\x20-\x7e]/g, (c) => "\\U+" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));
    const tx = (l, x, y, z, h, s) => g(0, "TEXT", 8, l, 10, x, 20, y, 30, z, 40, h, 1, asc(s));
    const pl = (l, p, z, cer) => {
      g(0, "POLYLINE", 8, l, 66, "1", 10, 0, 20, 0, 30, z, 70, cer ? "1" : "0");
      p.forEach((q) => g(0, "VERTEX", 8, l, 10, q[0], 20, q[1], 30, z));
      g(0, "SEQEND");
    };
    const cs = [["TOPO_PUNTOS", 1], ["TOPO_NUMERO", 7], ["TOPO_COTA", 3], ["TOPO_CODIGO", 4], ["TOPO_CURVAS", 8], ["TOPO_CURVAS_MAESTRAS", 30], ["MARCAS", 6]];
    g(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 0, "ENDSEC", 0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 70, String(cs.length));
    cs.forEach((c) => g(0, "LAYER", 2, c[0], 70, "0", 62, String(c[1]), 6, "CONTINUOUS"));
    g(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
    for (const p of puntos2) {
      const z = p.Z || 0;
      g(0, "POINT", 8, "TOPO_PUNTOS", 10, p.E, 20, p.N, 30, z);
      tx("TOPO_NUMERO", p.E + alto * 0.6, p.N + alto * 0.5, z, alto, p.n);
      if (p.Z != null) tx("TOPO_COTA", p.E + alto * 0.6, p.N - alto, z, alto, p.Z.toFixed(2));
      if (p.c) tx("TOPO_CODIGO", p.E + alto * 0.6, p.N - alto * 2.5, z, alto, p.c);
    }
    for (const c of curvas2) pl(c.m ? "TOPO_CURVAS_MAESTRAS" : "TOPO_CURVAS", c.p, c.z);
    for (const m of marcas) {
      if (m.t === "texto") tx("MARCAS", m.p[0][0], m.p[0][1], 0, m.h || alto, m.s);
      else if (m.t === "circulo") g(0, "CIRCLE", 8, "MARCAS", 10, m.p[0][0], 20, m.p[0][1], 30, 0, 40, Math.hypot(m.p[1][0] - m.p[0][0], m.p[1][1] - m.p[0][1]));
      else {
        const q = m.t === "rect" ? [m.p[0], [m.p[1][0], m.p[0][1]], m.p[1], [m.p[0][0], m.p[1][1]]] : m.p;
        pl("MARCAS", q, 0, m.t === "rect" || m.t === "area");
        if (m.s) tx("MARCAS", q[0][0], q[0][1], 0, alto, m.s);
      }
    }
    g(0, "ENDSEC", 0, "EOF");
    return o.join("\r\n") + "\r\n";
  }
  function zip(nombre, txt) {
    const E = new TextEncoder(), d = typeof txt === "string" ? E.encode(txt) : txt, n = E.encode(nombre);
    let c = -1;
    const tb = new Uint32Array(256).map((_, i) => {
      for (let k = 0; k < 8; k++) i = i >>> 1 ^ (i & 1 ? 3988292384 : 0);
      return i;
    });
    for (let i = 0; i < d.length; i++) c = c >>> 8 ^ tb[(c ^ d[i]) & 255];
    c = ~c >>> 0;
    const t = /* @__PURE__ */ new Date(), h = t.getHours() << 11 | t.getMinutes() << 5, f = t.getFullYear() - 1980 << 9 | t.getMonth() + 1 << 5 | t.getDate();
    const cab = (sig, ex) => {
      const b = [];
      const w = (v, s) => {
        for (let i = 0; i < s; i++) b.push(v >>> 8 * i & 255);
      };
      w(sig, 4);
      if (ex) w(20, 2);
      w(20, 2);
      w(2048, 2);
      w(0, 2);
      w(h, 2);
      w(f, 2);
      w(c, 4);
      w(d.length, 4);
      w(d.length, 4);
      w(n.length, 2);
      w(0, 2);
      if (ex) {
        w(0, 2);
        w(0, 2);
        w(0, 2);
        w(0, 4);
        w(0, 4);
      }
      b.push(...n);
      return new Uint8Array(b);
    };
    const a = cab(67324752), z = cab(33639248, 1), fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 101010256, true);
    fin.setUint16(8, 1, true);
    fin.setUint16(10, 1, true);
    fin.setUint32(12, z.length, true);
    fin.setUint32(16, a.length + d.length, true);
    return new Blob([a, d, z, fin.buffer], { type: "application/zip" });
  }
  return { azimut, gms, rumbo, inverso, area, separa, adivina, puntos, malla, curvas, cota, perfil, enEje, enRas, seccion, secciones, volumen, csv, dxf, zip, ORD };
})();
if (typeof module !== "undefined") module.exports = Topo;
