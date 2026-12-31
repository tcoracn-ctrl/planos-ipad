const Motor = (() => {
  const TAU = Math.PI * 2;
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const rot = (x, y, a, sx = 1, sy = sx) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [c * sx, s * sx, -s * sy, c * sy, x, y];
  };
  const ID = [1, 0, 0, 1, 0, 0], ESPEJO = [-1, 0, 0, 1, 0, 0];
  const ACI = (() => {
    const t = [[255, 255, 255], [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 255, 255], [128, 128, 128], [192, 192, 192]];
    const val = [1, 0.65, 0.5, 0.3, 0.15];
    for (let i = 10; i < 250; i++) {
      const h = Math.floor((i - 10) / 10) * 15 / 60, v = val[i % 10 >> 1], s = i % 2 ? 0.5 : 1;
      const f = (n) => {
        const k = (n + h) % 6;
        return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
      };
      t[i] = [f(5), f(3), f(1)];
    }
    [51, 91, 132, 173, 214, 255].forEach((g, i) => t[250 + i] = [g, g, g]);
    return t.map((c) => c[0] << 16 | c[1] << 8 | c[2]);
  })();
  const FRENTE = -1;
  const aci = (i) => i === 7 || i === 0 ? FRENTE : ACI[i] ?? FRENTE;
  const aciDe = (c) => {
    if (c === FRENTE || c === 16777215 || c == null) return 7;
    let m = 7, md = Infinity;
    for (let i = 1; i < 256; i++) {
      const q = ACI[i], d = ((q >> 16) - (c >> 16 & 255)) ** 2 + ((q >> 8 & 255) - (c >> 8 & 255)) ** 2 + ((q & 255) - (c & 255)) ** 2;
      if (d < md) {
        md = d;
        m = i;
      }
    }
    return m;
  };
  const simbolos = (s) => String(s ?? "").replace(/%%[dD]/g, "°").replace(/%%[cC]/g, "Ø").replace(/%%[pP]/g, "±").replace(/%%[uUoOkK]/g, "").replace(/%%%/g, "%").replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const limpiaM = (s) => simbolos(s).replace(/\\\\/g, "").replace(/\\\{/g, "").replace(/\\\}/g, "").replace(/\\S([^;]*);/g, (_, x) => x.replace(/\s*[#^]\s*/, "/")).replace(/\\[fFHhCcQqTtWwAap][^;\\{}]*;/g, "").replace(/\\P|\r?\n/g, "\n").replace(/\\~/g, " ").replace(/\\[LlOoKkNX]/g, "").replace(/[{}]/g, "").replace(/\u0001/g, "\\").replace(/\u0002/g, "{").replace(/\u0003/g, "}");
  const parte = (txt, ancho) => {
    if (!(ancho > 0)) return txt.split("\n");
    const max = Math.max(1, Math.floor(ancho / 0.78)), out = [];
    for (const l of txt.split("\n")) {
      let a = "";
      for (const w of l.split(" ")) {
        if (a && (a + " " + w).length > max) {
          out.push(a);
          a = w;
        } else a = a ? a + " " + w : w;
      }
      out.push(a);
    }
    return out;
  };
  function arcoPts(cx, cy, ux, uy, vx, vy, t0, t1, n) {
    const p = [];
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * i / n, c = Math.cos(t), s = Math.sin(t);
      p.push(cx + ux * c + vx * s, cy + uy * c + vy * s);
    }
    return p;
  }
  function conPanza(vs, cerrada) {
    const p = [], n = vs.length;
    for (let i = 0; i < n; i++) {
      const a = vs[i];
      p.push(a.x, a.y);
      const b = vs[(i + 1) % n], g = a.bulge;
      if (!g || i === n - 1 && !cerrada) continue;
      const th = 4 * Math.atan(g), k = (1 / g - g) / 4, dx = b.x - a.x, dy = b.y - a.y;
      const cx = (a.x + b.x) / 2 - dy * k, cy = (a.y + b.y) / 2 + dx * k;
      const r = Math.hypot(a.x - cx, a.y - cy), t0 = Math.atan2(a.y - cy, a.x - cx), m = Math.max(2, Math.ceil(Math.abs(th) / 0.08));
      for (let j = 1; j < m; j++) {
        const t = t0 + th * j / m;
        p.push(cx + r * Math.cos(t), cy + r * Math.sin(t));
      }
    }
    if (cerrada && n > 1) p.push(vs[0].x, vs[0].y);
    return p;
  }
  function curva(e) {
    const cp = e.controlPoints || [], fp = e.fitPoints || e.fitDatum || [], g = e.degree, U = e.knots || [];
    if (cp.length > g && U.length >= cp.length + g + 1) {
      const w = (i) => (e.weights && e.weights.length ? e.weights[i] : cp[i].weight) || 1, a = U[g], b = U[cp.length], n = Math.min(600, Math.max(16, cp.length * 8)), p2 = [];
      let k = g;
      for (let i = 0; i <= n; i++) {
        const t = i === n ? b : a + (b - a) * i / n;
        while (k < cp.length - 1 && t >= U[k + 1]) k++;
        const d = [];
        for (let j = 0; j <= g; j++) {
          const q2 = cp[k - g + j], z2 = w(k - g + j);
          d.push([q2.x * z2, q2.y * z2, z2]);
        }
        for (let r = 1; r <= g; r++) for (let j = g; j >= r; j--) {
          const lo = U[j + k - g], hi = U[j + 1 + k - r], f = hi > lo ? (t - lo) / (hi - lo) : 0;
          for (let c = 0; c < 3; c++) d[j][c] = d[j - 1][c] * (1 - f) + d[j][c] * f;
        }
        p2.push(d[g][0] / d[g][2], d[g][1] / d[g][2]);
      }
      return p2;
    }
    const q = fp.length ? fp : cp, p = [];
    if (q.length < 3) return q.flatMap((v) => [v.x, v.y]);
    for (let i = 0; i < q.length - 1; i++) {
      const a = q[i - 1] || q[i], b = q[i], c = q[i + 1], d = q[i + 2] || c;
      for (let j = 0; j < 12; j++) {
        const t = j / 12, h = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
        p.push(h("x"), h("y"));
      }
    }
    const z = q[q.length - 1];
    p.push(z.x, z.y);
    return p;
  }
  function encadena(T) {
    const n = T.length;
    if (!n) return [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const t of T) for (let i = 0; i < t.length; i += 2) {
      x0 = Math.min(x0, t[i]);
      x1 = Math.max(x1, t[i]);
      y0 = Math.min(y0, t[i + 1]);
      y1 = Math.max(y1, t[i + 1]);
    }
    const tol = 1e-3 + Math.hypot(x1 - x0, y1 - y0) * 1e-5, lejos = (a, i, b, k) => Math.hypot(a[i] - b[k], a[i + 1] - b[k + 1]), fin = (t) => t.length - 2;
    if (n > 4e3 || T.every((t, i) => !i || lejos(T[i - 1], fin(T[i - 1]), t, 0) <= tol * 20)) return [T.flat()];
    const us = new Uint8Array(n), out = [];
    for (let i = 0; i < n; i++) {
      if (us[i]) continue;
      us[i] = 1;
      let c = [...T[i]];
      for (let lado = 0; lado < 2; lado++) {
        for (; ; ) {
          if (c.length > 4 && lejos(c, fin(c), c, 0) <= tol) break;
          let m = -1, md = tol, inv = false;
          for (let k = 0; k < n; k++) {
            if (us[k]) continue;
            const a = lejos(c, fin(c), T[k], 0), z = lejos(c, fin(c), T[k], fin(T[k]));
            if (a <= md) {
              md = a;
              m = k;
              inv = false;
            }
            if (z < md) {
              md = z;
              m = k;
              inv = true;
            }
          }
          if (m < 0) break;
          us[m] = 1;
          const t = inv ? alReves(T[m]) : T[m];
          for (let q = 2; q < t.length; q++) c.push(t[q]);
        }
        if (c.length > 4 && lejos(c, fin(c), c, 0) <= tol) break;
        if (!lado) c = alReves(c);
      }
      out.push(c);
    }
    const cer = out.filter((c) => c.length > 5 && lejos(c, fin(c), c, 0) <= tol);
    return cer.length ? cer : out.filter((c) => c.length > 5);
  }
  const alReves = (p) => {
    const o = new Array(p.length);
    for (let i = 0; i < p.length; i += 2) {
      o[i] = p[p.length - 2 - i];
      o[i + 1] = p[p.length - 1 - i];
    }
    return o;
  };
  function contornos(e) {
    return (e.boundaryPaths || []).flatMap((b) => {
      if (b.vertices) return [conPanza(b.vertices, true)];
      const T = [];
      for (const s of b.edges || []) {
        const p = [];
        T.push(p);
        if (s.type === 1) p.push(s.start.x, s.start.y, s.end.x, s.end.y);
        else if (s.type === 4) p.push(...curva(s));
        else {
          let a = s.startAngle, z = s.endAngle;
          const sg = s.isCCW === false || s.isCCW === 0 ? -1 : 1;
          if (z <= a) z += TAU;
          const u = s.type === 2 ? [s.radius, 0] : [s.end.x, s.end.y], r = s.type === 2 ? 1 : s.lengthOfMinorAxis;
          p.push(...arcoPts(s.center.x, s.center.y, u[0], u[1], -u[1] * r, u[0] * r, a * sg, z * sg, Math.max(6, Math.ceil((z - a) / 0.1))));
        }
      }
      return encadena(T.filter((t) => t.length > 3));
    }).filter((p) => p.length > 5);
  }
  function rayado(cs, defs) {
    const out = [];
    for (const d of defs) {
      const c = Math.cos(d.angle), s = Math.sin(d.angle), paso = -d.offset.x * s + d.offset.y * c, corre = d.offset.x * c + d.offset.y * s;
      if (!(Math.abs(paso) > 1e-9)) return null;
      let lo = Infinity, hi = -Infinity;
      for (const p of cs) for (let i = 0; i < p.length; i += 2) {
        const v = (-(p[i] - d.base.x) * s + (p[i + 1] - d.base.y) * c) / paso;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      if (!(hi - lo < 1500)) return null;
      const dl = (d.dashLengths || []).slice(0, d.numberOfDashLengths || 0), tot = dl.reduce((a, b) => a + Math.abs(b), 0);
      for (let n = Math.ceil(lo); n <= hi; n++) {
        const y0 = (n + 1e-7) * paso, xs = [];
        for (const p of cs) for (let i = 0; i < p.length; i += 2) {
          const j = (i + 2) % p.length, x1 = p[i] - d.base.x, y1 = p[i + 1] - d.base.y, x2 = p[j] - d.base.x, y2 = p[j + 1] - d.base.y;
          const a = -x1 * s + y1 * c - y0, b = -x2 * s + y2 * c - y0;
          if (a > 0 !== b > 0) {
            const t = a / (a - b);
            xs.push((x1 * c + y1 * s) * (1 - t) + (x2 * c + y2 * s) * t);
          }
        }
        xs.sort((a, b) => a - b);
        const pone = (u, v) => out.push([d.base.x + u * c - y0 * s, d.base.y + u * s + y0 * c, d.base.x + v * c - y0 * s, d.base.y + v * s + y0 * c]);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          if (!(tot > 0)) pone(xs[i], xs[i + 1]);
          else {
            if ((xs[i + 1] - xs[i]) / tot > 3e3) return null;
            let u = n * corre + Math.floor((xs[i] - n * corre) / tot) * tot;
            while (u < xs[i + 1]) {
              for (const q of dl) {
                const v = u + Math.abs(q), a = Math.max(u, xs[i]), b = Math.min(v, xs[i + 1]);
                if (q >= 0 && b >= a) pone(a, Math.max(b, a + tot * 0.01));
                u = v;
              }
              if (out.length > 6e3) return null;
            }
          }
          if (out.length > 6e3) return null;
        }
      }
    }
    return out;
  }
  function construye(db) {
    const capas = /* @__PURE__ */ new Map(), bloques = /* @__PURE__ */ new Map(), porId = /* @__PURE__ */ new Map(), tipos = /* @__PURE__ */ new Map(), faltan = {};
    db.capas.forEach((l) => {
      const real = l.color > 255 && l.color !== 16777215 && (l.color & 16777215) !== ACI[l.colorIndex];
      capas.set(l.name, { nombre: l.name, id: l.handle, aci: Math.abs(l.colorIndex) || 7, color: real && !(l.colorIndex > 0 && l.colorIndex < 256 && l.color === l.colorIndex) ? l.color & 16777215 : aci(Math.abs(l.colorIndex)), ve: !l.off && !l.frozen && l.colorIndex >= 0, tipo: l.lineType, peso: l.lineweight, n: 0 });
    });
    const capa = (n) => {
      let c = capas.get(n);
      if (!c) capas.set(n, c = { nombre: n, id: "", color: FRENTE, ve: true, tipo: "", n: 0 });
      return c;
    };
    capa("0");
    db.bloques.forEach((b) => {
      bloques.set(b.name.toUpperCase(), b);
      porId.set(b.handle, b);
    });
    db.tipos.forEach((t) => {
      const p = (t.pattern || []).map((x) => x.elementLength);
      if (p.length > 1 && p.some(Boolean)) tipos.set(t.name.toUpperCase(), p);
    });
    const LTS = db.cab.LTSCALE || 1;
    let prims, total = 0;
    const TOPE = 15e5;
    function estilo(e, her) {
      const c = e.layer === "0" && her ? her.capa : capa(e.layer || "0"), i = e.colorIndex;
      let col = c.color;
      if (e.color != null && i !== 256 && i !== 0) col = i > 0 && i < 256 && (e.color <= 255 || e.color === 16777215) ? aci(i) : e.color;
      else if (i === 0) col = her ? her.col : FRENTE;
      else if (i > 0 && i < 256) col = aci(i);
      let tn = (e.lineType || "").toUpperCase();
      if (!tn || tn === "BYLAYER") tn = (c.tipo || "").toUpperCase();
      if (tn === "BYBLOCK") tn = her ? her.tn : "";
      const pat = tipos.get(tn);
      return { capa: c, col, tn, d: pat ? pat.map((x) => x * LTS * (e.lineTypeScale || 1)) : null };
    }
    function pon(o, st, raiz) {
      if (++total > TOPE) return;
      o.c = st.col;
      o.l = st.capa;
      o.e = raiz;
      if (st.d && (o.k === "l" || o.k === "a")) o.d = st.d;
      const b = o.b || (o.b = [Infinity, Infinity, -Infinity, -Infinity]), q = (x, y) => {
        if (x < b[0]) b[0] = x;
        if (y < b[1]) b[1] = y;
        if (x > b[2]) b[2] = x;
        if (y > b[3]) b[3] = y;
      };
      if (o.k === "l") for (let i = 0; i < o.p.length; i += 2) q(o.p[i], o.p[i + 1]);
      else if (o.k === "f") o.p.forEach((p) => {
        for (let i = 0; i < p.length; i += 2) q(p[i], p[i + 1]);
      });
      else if (o.k === "a") {
        const p = arcoPts(...o.g, 24);
        for (let i = 0; i < p.length; i += 2) q(p[i], p[i + 1]);
      } else if (o.k === "p") q(o.x, o.y);
      else if (o.k === "t") {
        const w = Math.max(...o.s.map((s) => s.length)) * 0.75 * (o.wf || 1), h = o.s.length * 1.6, x = -w * o.ha / 2;
        [[x, -h], [x + w, -h], [x, h], [x + w, h]].forEach((v) => q(...ap(o.m, ...v)));
      }
      if (o.k !== "r" && !(isFinite(b[0]) && isFinite(b[1]) && isFinite(b[2]) && isFinite(b[3]))) {
        total--;
        return;
      }
      st.capa.n++;
      prims.push(o);
    }
    const tr = (m, p) => {
      if (m === ID) return p;
      const o = new Array(p.length);
      for (let i = 0; i < p.length; i += 2) {
        o[i] = m[0] * p[i] + m[2] * p[i + 1] + m[4];
        o[i + 1] = m[1] * p[i] + m[3] * p[i + 1] + m[5];
      }
      return o;
    };
    const xy = (a) => a.flatMap((v) => [v.x, v.y]);
    function texto(t, m, st, raiz) {
      const s = simbolos(t.text);
      if (!s.trim()) return;
      const h = t.halign || 0, v = t.valign || 0, P = t.startPoint, Q = t.endPoint || P, alin = (h || v) && !(h === 3 || h === 5);
      let r = t.rotation || 0, fw = 0;
      if (h === 3 || h === 5) {
        fw = Math.hypot(Q.x - P.x, Q.y - P.y) / (t.textHeight || 1);
        if (h === 3) r = Math.atan2(Q.y - P.y, Q.x - P.x);
      }
      const o = alin ? Q : P, g = t.generationFlag || 0;
      let M = rot(o.x, o.y, r, t.textHeight || 1);
      if (g & 2) M = mul(M, ESPEJO);
      if (g & 4) M = mul(M, [1, 0, 0, -1, 0, 0]);
      if (t.obliqueAngle) M = mul(M, [1, 0, Math.tan(t.obliqueAngle), 1, 0, 0]);
      pon({ k: "t", m: mul(m, M), s: [s], ha: h === 1 || h === 4 ? 1 : h === 2 ? 2 : 0, va: h === 4 ? 2 : v, wf: t.xScale || 1, fw }, st, raiz);
    }
    function mtexto(e, m, st, raiz) {
      const h = e.textHeight || 1, d = e.direction, r = d && (d.x || d.y) ? Math.atan2(d.y, d.x) : e.rotation || 0;
      const s = parte(limpiaM(e.text), e.rectWidth / h);
      if (!s.join("").trim()) return;
      const a = (e.attachmentPoint || 1) - 1;
      pon({ k: "t", m: mul(m, rot(e.insertionPoint.x, e.insertionPoint.y, r, h)), s, ha: a % 3, va: 3 - Math.floor(a / 3), ls: 1.667 * (e.lineSpacing || 1), multi: 1 }, st, raiz);
    }
    function lista(es, m, her, prof, raiz) {
      for (const e of es) {
        if (total > TOPE) return;
        try {
          ent(e, e.M ? mul(m, e.M) : m, her, prof, raiz);
        } catch (x) {
          faltan[e.type] = (faltan[e.type] || 0) + 1;
        }
      }
    }
    function ent(e, m, her, prof, raiz) {
      if (e.isVisible === false) return;
      const st = estilo(e, her), R2 = raiz || e, n = e.extrusionDirection, W = m;
      if (n && n.z < -0.5) m = mul(m, ESPEJO);
      const L = (p, f) => p.length > 2 && pon({ k: "l", p: tr(m, p), ...f }, st, R2);
      switch (e.type) {
        case "LINE":
          m = W;
          return L([e.startPoint.x, e.startPoint.y, e.endPoint.x, e.endPoint.y]);
        case "LWPOLYLINE":
        case "POLYLINE2D":
        case "POLYLINE3D": {
          const cer = !!(e.flag & (e.type === "LWPOLYLINE" ? 512 : 1));
          if (e.flag & 64) {
            const v2 = e.vertices.filter((q) => q.flag & 64);
            for (const f of e.vertices) if (!(f.flag & 64)) {
              const q = [f.polyfaceIndex0, f.polyfaceIndex1, f.polyfaceIndex2, f.polyfaceIndex3].filter(Boolean).map((i) => v2[Math.abs(i) - 1]).filter(Boolean);
              if (q.length > 1) L(xy([...q, q[0]]));
            }
            return;
          }
          const v = e.vertices.filter((q) => !(e.type !== "LWPOLYLINE" && q.flag & 16));
          if (!v.length) return;
          const an = e.constantWidth || (v[0].startWidth === v[0].endWidth ? v[0].startWidth : 0) || 0;
          return L(conPanza(v, cer), { an: an * Math.hypot(m[0], m[1]), cer });
        }
        case "CIRCLE":
        case "ARC":
        case "ELLIPSE": {
          const c = e.center;
          let u, v, a = 0, z = TAU;
          if (e.type === "ELLIPSE") {
            m = W;
            const q = e.majorAxisEndPoint, r = e.axisRatio * (n && n.z < 0 ? -1 : 1);
            u = [q.x, q.y];
            v = [-q.y * r, q.x * r];
          } else {
            u = [e.radius, 0];
            v = [0, e.radius];
          }
          if (e.type !== "CIRCLE") {
            a = e.startAngle;
            z = e.endAngle;
            if (z <= a) z += TAU;
          }
          const o = ap(m, c.x, c.y);
          return pon({ k: "a", g: [...o, m[0] * u[0] + m[2] * u[1], m[1] * u[0] + m[3] * u[1], m[0] * v[0] + m[2] * v[1], m[1] * v[0] + m[3] * v[1], a, z] }, st, R2);
        }
        case "SPLINE":
          return L(curva(e));
        case "POINT": {
          m = W;
          const q = e.position || e.point || e.startPoint || e;
          const o = ap(m, q.x, q.y);
          return pon({ k: "p", x: o[0], y: o[1] }, st, R2);
        }
        case "RAY":
        case "XLINE": {
          const q = ap(W, e.firstPoint.x, e.firstPoint.y), d = e.unitDirection;
          return pon({ k: "r", x: q[0], y: q[1], u: W[0] * d.x + W[2] * d.y, v: W[1] * d.x + W[3] * d.y, dos: e.type === "XLINE" }, st, R2);
        }
        case "TEXT":
          return texto(e, m, st, R2);
        case "ATTDEF":
          return prof ? 0 : texto({ ...e.text, text: e.tag }, m, st, R2);
        case "ATTRIB":
          return;
        case "MTEXT":
          return mtexto(e, W, st, R2);
        case "TOLERANCE":
          return mtexto({ ...e, direction: e.xAxisDirection, textHeight: 2.5 * (db.cab.DIMSCALE || 1), attachmentPoint: 4 }, W, st, R2);
        case "SOLID":
        case "TRACE":
        case "3DFACE": {
          const q = [e.corner1, e.corner2, e.corner3, e.corner4 || e.corner3];
          if (e.type === "3DFACE") {
            m = W;
            return L(xy([...q, q[0]]));
          }
          return pon({ k: "f", p: [tr(m, xy([q[0], q[1], q[3], q[2]]))] }, st, R2);
        }
        case "HATCH": {
          const cs = contornos(e);
          if (!cs.length) return;
          const lin = !e.solidFill && e.definitionLines?.length ? rayado(cs, e.definitionLines) : null;
          if (lin && lin.length) for (const p of lin) L(p, { ra: 1 });
          else pon({ k: "f", p: cs.map((p) => tr(m, p)), h: 1, al: e.solidFill ? 0.55 : 0.18 }, st, R2);
          return;
        }
        case "LEADER":
          m = W;
          return L(e.isSpline ? curva({ fitPoints: e.vertices }) : xy(e.vertices));
        case "MLINE": {
          m = W;
          const nl = e.numberOfLines || 0;
          for (let i = 0; i < nl; i++) {
            const p = [];
            for (const v of e.vertices) {
              const o = v.lines[i]?.segmentParams?.[0] || 0;
              p.push(v.vertex.x + v.miterDirection.x * o, v.vertex.y + v.miterDirection.y * o);
            }
            if (e.flags & 2) p.push(p[0], p[1]);
            L(p);
          }
          return;
        }
        case "MULTILEADER": {
          m = W;
          for (const s of e.leaderSections || []) for (const l of s.leaderLines || []) {
            const p = xy(l.vertices || []);
            if (s.lastLeaderLinePoint) p.push(s.lastLeaderLinePoint.x, s.lastLeaderLinePoint.y);
            L(p);
          }
          if (e.textContent && e.textAnchor) mtexto({ text: e.textContent, textHeight: e.textHeight, insertionPoint: e.textAnchor, direction: e.textDirection, rotation: e.textRotation, attachmentPoint: e.textAttachmentPoint === 3 ? 3 : e.textAttachmentPoint === 2 ? 2 : 1, rectWidth: e.textWidth }, m, st, R2);
          const b = e.blockContent;
          if (b?.blockContentId && b.position) bloque(porId.get(b.blockContentId), mul(m, rot(b.position.x, b.position.y, b.rotation || 0, b.scale?.x || 1, b.scale?.y || 1)), st, prof, R2);
          return;
        }
        case "DIMENSION": {
          const b = bloques.get((e.name || "").toUpperCase());
          if (b && b.entities.length) return bloque(b, W, st, prof, R2);
          const p = [e.subDefinitionPoint1, e.definitionPoint, e.subDefinitionPoint2].filter(Boolean);
          m = W;
          if (p.length > 1) L(xy(p));
          return;
        }
        case "ACAD_TABLE":
          return bloque(porId.get(e.blockRecordHandle) || bloques.get((e.name || "").toUpperCase()), mul(W, rot(e.startPoint.x, e.startPoint.y, Math.atan2(e.directionVector?.y || 0, e.directionVector?.x || 1))), st, prof, R2);
        case "INSERT": {
          const b = bloques.get((e.name || "").toUpperCase()), P = e.insertionPoint;
          if (db.comoPunto?.has((e.name || "").toUpperCase())) {
            const q = ap(m, P.x, P.y);
            return pon({ k: "p", x: q[0], y: q[1] }, st, R2);
          }
          const nc = Math.min(200, e.columnCount || 1), nr = Math.min(200, e.rowCount || 1);
          for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) bloque(b, mul(mul(m, mul(rot(P.x, P.y, e.rotation || 0), [1, 0, 0, 1, i * (e.columnSpacing || 0), j * (e.rowSpacing || 0)])), [e.xScale || 1, 0, 0, e.yScale || 1, 0, 0]), st, prof, R2);
          for (const a of e.attribs || []) if (!(a.flags & 1) && a.text) {
            const t = typeof a.text === "object" ? a.text : a;
            texto(t, m, estilo(a, st), R2);
          }
          return;
        }
        case "IMAGE":
        case "WIPEOUT": {
          if (e.type === "WIPEOUT") return;
          const o = e.position, u = e.uPixel, v = e.vPixel, z = e.imageSize;
          m = W;
          if (o && u && z) L([o.x, o.y, o.x + u.x * z.x, o.y + u.y * z.x, o.x + u.x * z.x + v.x * z.y, o.y + u.y * z.x + v.y * z.y, o.x + v.x * z.y, o.y + v.y * z.y, o.x, o.y]);
          faltan.IMAGE = (faltan.IMAGE || 0) + 1;
          return;
        }
        case "VIEWPORT":
          return;
        default:
          faltan[e.type] = (faltan[e.type] || 0) + 1;
      }
    }
    function bloque(b, m, st, prof, raiz) {
      if (!b || prof > 14) return;
      const o = b.basePoint || { x: 0, y: 0 };
      lista(b.entities, mul(m, [1, 0, 0, 1, -o.x, -o.y]), st, prof + 1, raiz);
    }
    const espacio = (es) => {
      prims = [];
      lista(es, ID, null, 0, null);
      const ps = prims;
      return { prims: [...ps.filter((p) => p.h), ...ps.filter((p) => !p.h)], vent: [] };
    };
    const duenio = /* @__PURE__ */ new Map();
    db.entidades.forEach((e) => {
      const a = duenio.get(e.ownerBlockRecordSoftId);
      a ? a.push(e) : duenio.set(e.ownerBlockRecordSoftId, [e]);
    });
    const hojas = [], defs = [...db.hojas].sort((a, b) => a.tabOrder - b.tabOrder);
    const mod = db.bloques.find((b) => /^\*model_space$/i.test(b.name));
    const esMod = mod ? mod.entities.length ? mod.entities : duenio.get(mod.handle) || [] : db.entidades;
    hojas.push({ nombre: "Modelo", modelo: true, ents: esMod, ...espacio(esMod) });
    for (const h of defs) {
      const b = porId.get(h.paperSpaceTableId);
      if (!b || b === mod || /^model$/i.test(h.layoutName)) continue;
      const es = b.entities.length ? b.entities : duenio.get(b.handle) || [], vs = es.filter((e) => e.type === "VIEWPORT");
      const s = espacio(es);
      const conId = vs.some((v) => v.viewportId > 1), cerca = (a, b2) => Math.abs(a - b2) <= 1e-6 * (1 + Math.abs(b2));
      const esHoja = (v, i) => (conId ? v.viewportId === 1 : i === 0 && vs.length > 1) || cerca(v.height, v.viewHeight) && cerca(v.viewportCenter.x, v.displayCenter.x) && cerca(v.viewportCenter.y, v.displayCenter.y);
      s.vent = vs.filter((v, i) => !esHoja(v, i) && v.width > 0 && v.viewHeight > 0 && !(v.statusBitFlags & 131072)).map((v) => {
        const c = v.viewportCenter, t = v.targetPoint || { x: 0, y: 0 }, d = v.displayCenter;
        const k = v.height / v.viewHeight, x0 = c.x - v.width / 2, y0 = c.y - v.height / 2;
        return { b: [x0, y0, x0 + v.width, y0 + v.height], m: mul(rot(c.x, c.y, 0, k), mul([1, 0, 0, 1, -d.x, -d.y], mul(rot(0, 0, v.viewTwistAngle || 0), [1, 0, 0, 1, -t.x, -t.y]))), no: new Set(v.frozenLayerIds || []) };
      });
      if (s.prims.length || s.vent.length) hojas.push({ nombre: h.layoutName, ents: es, ...s });
    }
    const orden = (l) => l.sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
    const R = { capas: orden([...capas.values()]), hojas, faltan, cortado: total > TOPE };
    R.haz = (es) => {
      prims = [];
      lista(es, ID, null, 0, null);
      return prims;
    };
    R.nuevaCapa = (nombre, ac, rgb) => {
      const c = capa(nombre);
      Object.assign(c, { aci: ac, color: rgb || aci(ac), rgb: rgb || null, nueva: true });
      if (!R.capas.includes(c)) {
        R.capas.push(c);
        orden(R.capas);
      }
      return c;
    };
    return R;
  }
  function limites(h) {
    const bs = h.prims.filter((p) => p.k !== "r").map((p) => p.b).concat(h.vent.map((v) => v.b));
    if (!bs.length) return null;
    const une = (a) => a.reduce((r, b) => [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    const T = une(bs);
    if (bs.length < 50) return T;
    const xs = bs.map((b) => (b[0] + b[2]) / 2).sort((a, b) => a - b), ys = bs.map((b) => (b[1] + b[3]) / 2).sort((a, b) => a - b);
    const q = (a, f) => a[Math.floor((a.length - 1) * f)], dx = q(xs, 0.98) - q(xs, 0.02) || 1, dy = q(ys, 0.98) - q(ys, 0.02) || 1;
    if (T[2] - T[0] < 12 * dx && T[3] - T[1] < 12 * dy) return T;
    const c = [q(xs, 0.02) - dx, q(ys, 0.02) - dy, q(xs, 0.98) + dx, q(ys, 0.98) + dy];
    return une(bs.filter((b) => b[0] >= c[0] && b[1] >= c[1] && b[2] <= c[2] && b[3] <= c[3]));
  }
  function color(c, claro) {
    if (c === FRENTE || claro && c === 16777215) return claro ? "#111" : "#f4f4f2";
    let r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255;
    const y = 0.3 * r + 0.59 * g + 0.11 * b;
    if (claro && y > 150) {
      const f = 125 / y;
      r *= f;
      g *= f;
      b *= f;
    }
    if (!claro && y < 60) {
      const s = 60 - y;
      r += s;
      g += s;
      b += s * 1.4;
    }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  const LET = '100px "Barlow",Arial,sans-serif', ALT = 71;
  function dibuja(ctx, prims, M, o) {
    const { W, H, claro } = o, esc = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])), dpr = o.dpr || 1, X0 = o.x0 || 0, Y0 = o.y0 || 0;
    const [a, b, c, d, e, f] = M, cols = /* @__PURE__ */ new Map(), tin = o.tinte, col = (k) => {
      if (typeof k === "string") return k;
      let s = cols.get(k);
      if (!s) cols.set(k, s = color(k, claro));
      return s;
    };
    let abre = false, est = "", dash = false;
    const suelta = () => {
      if (abre) ctx.stroke();
      abre = false;
    };
    ctx.lineJoin = "round";
    ctx.lineCap = "butt";
    ctx.setLineDash([]);
    const G = 3e4;
    const poli = (p) => {
      let x0 = a * p[0] + c * p[1] + e, y0 = b * p[0] + d * p[1] + f, plum = false;
      for (let i = 2; i < p.length; i += 2) {
        const x1 = a * p[i] + c * p[i + 1] + e, y1 = b * p[i] + d * p[i + 1] + f;
        if (x0 < X0 && x1 < X0 || x0 > W && x1 > W || y0 < Y0 && y1 < Y0 || y0 > H && y1 > H) plum = false;
        else if (Math.abs(x0) > G || Math.abs(y0) > G || Math.abs(x1) > G || Math.abs(y1) > G) {
          segm(x0, y0, x1, y1);
          plum = false;
        } else {
          if (!plum) ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          plum = true;
        }
        x0 = x1;
        y0 = y1;
      }
    };
    const segm = (x0, y0, x1, y1) => {
      let t0 = 0, t1 = 1;
      const dx = x1 - x0, dy = y1 - y0;
      for (const [p, q] of [[-dx, x0 + 50], [dx, W + 50 - x0], [-dy, y0 + 50], [dy, H + 50 - y0]]) {
        if (!p) {
          if (q < 0) return;
        } else {
          const r = q / p;
          if (p < 0) t0 = Math.max(t0, r);
          else t1 = Math.min(t1, r);
        }
      }
      if (t0 < t1) {
        ctx.moveTo(x0 + t0 * dx, y0 + t0 * dy);
        ctx.lineTo(x0 + t1 * dx, y0 + t1 * dy);
      }
    };
    for (const q of prims) {
      if (!q.l.ve || o.no && o.no.has(q.l.id)) continue;
      const B = q.b;
      if (q.k !== "r") {
        const xa = a * B[0] + c * B[1] + e, ya = b * B[0] + d * B[1] + f, xb = a * B[2] + c * B[3] + e, yb = b * B[2] + d * B[3] + f, xc = a * B[0] + c * B[3] + e, yc = b * B[0] + d * B[3] + f, xd = a * B[2] + c * B[1] + e, yd = b * B[2] + d * B[1] + f;
        const x1 = Math.min(xa, xb, xc, xd), x2 = Math.max(xa, xb, xc, xd), y1 = Math.min(ya, yb, yc, yd), y2 = Math.max(ya, yb, yc, yd);
        if (x2 < X0 || y2 < Y0 || x1 > W || y1 > H) continue;
        if (q.k !== "p" && x2 - x1 < 0.35 * dpr && y2 - y1 < 0.35 * dpr) continue;
        if (q.ra && esc * 6 < 0.02) continue;
      }
      if (q.k === "l" || q.k === "a" || q.k === "r") {
        let lw = dpr;
        if (q.an) lw = Math.max(dpr, q.an * esc);
        else if (o.pesos) {
          const p = q.l.peso;
          lw = dpr * (p > 23 && p !== 31 ? 2.6 : p > 18 ? 1.8 : 1);
        }
        let ds = null;
        if (q.d) {
          const t = q.d.reduce((s, x) => s + Math.abs(x), 0) * esc;
          if (t > 5 * dpr && t < 4e3 * dpr) ds = q.d.map((x) => Math.max(dpr, Math.abs(x) * esc));
        }
        const qc2 = tin ? tin(q) : q.c;
        if (qc2 === null) continue;
        const clave = qc2 + "|" + lw;
        if (clave !== est || ds || dash) {
          suelta();
          est = clave;
          ctx.strokeStyle = col(qc2);
          ctx.lineWidth = lw;
          ctx.setLineDash(ds || []);
          dash = !!ds;
        }
        if (!abre) {
          ctx.beginPath();
          abre = true;
        }
        if (q.k === "l") poli(q.p);
        else if (q.k === "a") {
          const g = q.g, r = Math.max(Math.hypot(g[2], g[3]), Math.hypot(g[4], g[5])) * esc;
          poli(arcoPts(...g, Math.max(4, Math.min(720, Math.ceil(Math.abs(g[7] - g[6]) / (2 * Math.acos(Math.max(0, 1 - 0.3 / Math.max(r, 0.4)))))))));
        } else {
          const x = a * q.x + c * q.y + e, y = b * q.x + d * q.y + f, u = a * q.u + c * q.v, v = b * q.u + d * q.v, n = Math.hypot(u, v) || 1, T = (Math.hypot(x, y) + W + H) / n;
          segm(q.dos ? x - u * T : x, q.dos ? y - v * T : y, x + u * T, y + v * T);
        }
        continue;
      }
      suelta();
      est = "";
      const qc = tin ? tin(q) : q.c;
      if (qc === null) continue;
      if (q.k === "f") {
        ctx.beginPath();
        for (const p of q.p) {
          for (let i = 0; i < p.length; i += 2) {
            const x = a * p[i] + c * p[i + 1] + e, y = b * p[i] + d * p[i + 1] + f;
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.closePath();
        }
        ctx.globalAlpha = q.al || 1;
        ctx.fillStyle = col(qc);
        ctx.fill("evenodd");
        ctx.globalAlpha = 1;
      } else if (q.k === "p") {
        const x = a * q.x + c * q.y + e, y = b * q.x + d * q.y + f;
        ctx.fillStyle = col(qc);
        ctx.fillRect(x - 1.5 * dpr, y - 1.5 * dpr, 3 * dpr, 3 * dpr);
      } else {
        const m = mul(M, q.m), h = Math.hypot(m[2], m[3]);
        if (h < 1.6 * dpr) continue;
        ctx.save();
        ctx.transform(m[0] / ALT, m[1] / ALT, -m[2] / ALT, -m[3] / ALT, m[4], m[5]);
        ctx.font = LET;
        ctx.fillStyle = col(qc);
        ctx.textAlign = ["left", "center", "right"][q.ha];
        let w = q.wf || 1;
        if (q.fw) {
          ctx.textAlign = "left";
          w = q.fw * ALT / (ctx.measureText(q.s[0]).width || 1);
        }
        if (w !== 1) ctx.scale(w, 1);
        const n = q.s.length, ls = (q.ls || 1.667) * ALT, alto = ALT + (n - 1) * ls;
        const y0 = q.va === 3 ? ALT : q.va === 2 ? ALT - alto / 2 : ALT - alto - (q.va === 1 && !q.multi ? 20 : 0);
        for (let i = 0; i < n; i++) ctx.fillText(q.s[i], 0, y0 + i * ls);
        ctx.restore();
      }
    }
    suelta();
    ctx.setLineDash([]);
  }
  const dibujaHoja = (ctx, dib, h, M, o) => {
    for (const v of h.vent) {
      const [x0, y0] = ap(M, v.b[0], v.b[3]), [x1, y1] = ap(M, v.b[2], v.b[1]);
      if (x1 < 0 || y1 < 0 || x0 > o.W || y0 > o.H) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, x1 - x0, y1 - y0);
      ctx.clip();
      dibuja(ctx, dib.hojas[0].prims, mul(M, v.m), { ...o, no: v.no, x0: Math.max(0, x0), y0: Math.max(0, y0), W: Math.min(o.W, x1), H: Math.min(o.H, y1) });
      ctx.restore();
    }
    dibuja(ctx, h.prims, M, o);
  };
  function engancha(prims, x, y, r, base) {
    const can = [], segs = [], pt = (px, py, t, peso) => {
      const d = Math.hypot(px - x, py - y);
      if (d <= r) can.push({ x: px, y: py, t, d: d + peso * r });
    };
    for (const q of prims) {
      if (!q.l.ve || q.k === "r" || q.k === "f" || q.k === "t" || q.ra) continue;
      const b = q.b;
      if (q.k === "a") {
        const g = q.g;
        pt(g[0], g[1], "Centro", 0.1);
      }
      if (b[0] > x + r || b[2] < x - r || b[1] > y + r || b[3] < y - r) continue;
      if (q.k === "p") pt(q.x, q.y, "Punto", 0);
      else if (q.k === "a") {
        if (base) {
          const g2 = q.g, R = Math.hypot(g2[2], g2[3]), d = Math.hypot(base[0] - g2[0], base[1] - g2[1]);
          if (d > 1e-9 && Math.abs(R - Math.hypot(g2[4], g2[5])) < R * 1e-6) for (const s of [1, -1]) {
            const u = [s * (base[0] - g2[0]) / d, s * (base[1] - g2[1]) / d];
            let t = Math.atan2(u[0] * g2[4] + u[1] * g2[5], u[0] * g2[2] + u[1] * g2[3]);
            while (t < g2[6] - 1e-9) t += TAU;
            if (t <= g2[7] + 1e-9) pt(g2[0] + u[0] * R, g2[1] + u[1] * R, "Perpendicular", 0.12);
          }
        }
        const g = q.g, en = (t) => [g[0] + g[2] * Math.cos(t) + g[4] * Math.sin(t), g[1] + g[3] * Math.cos(t) + g[5] * Math.sin(t)];
        if (g[7] - g[6] < TAU - 1e-6) {
          pt(...en(g[6]), "Extremo", 0);
          pt(...en(g[7]), "Extremo", 0);
        }
        for (let i = 0; i < 8; i++) {
          const t = i * Math.PI / 2;
          if (t >= g[6] && t <= g[7]) pt(...en(t), "Cuadrante", 0.15);
        }
        const p = arcoPts(...g, 90);
        for (let i = 0; i < p.length - 2; i += 2) cerca(p[i], p[i + 1], p[i + 2], p[i + 3], 1);
      } else {
        const p = q.p;
        for (let i = 0; i < p.length - 2; i += 2) cerca(p[i], p[i + 1], p[i + 2], p[i + 3], 0);
      }
    }
    function cerca(x0, y0, x1, y1, arco) {
      if (Math.min(x0, x1) > x + r || Math.max(x0, x1) < x - r || Math.min(y0, y1) > y + r || Math.max(y0, y1) < y - r) return;
      if (!arco) {
        pt(x0, y0, "Extremo", 0);
        pt(x1, y1, "Extremo", 0);
        pt((x0 + x1) / 2, (y0 + y1) / 2, "Medio", 0.15);
      }
      const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
      if (!L) return;
      if (base && !arco) {
        const k = ((base[0] - x0) * dx + (base[1] - y0) * dy) / L, fx = x0 + k * dx, fy = y0 + k * dy;
        if (k >= -1e-9 && k <= 1 + 1e-9 && Math.hypot(fx - base[0], fy - base[1]) > r * 0.05) pt(fx, fy, "Perpendicular", 0.12);
      }
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L)), px = x0 + t * dx, py = y0 + t * dy;
      if (Math.hypot(px - x, py - y) <= r) {
        pt(px, py, "Cercano", 1);
        if (segs.length < 40) segs.push([x0, y0, dx, dy]);
      }
    }
    for (let i = 0; i < segs.length; i++) for (let j = 0; j < i; j++) {
      const [ax, ay, au, av] = segs[i], [bx, by, bu, bv] = segs[j], D = au * bv - av * bu;
      if (Math.abs(D) < 1e-12) continue;
      const s = ((bx - ax) * bv - (by - ay) * bu) / D, t = ((bx - ax) * av - (by - ay) * au) / D;
      if (s >= 0 && s <= 1 && t >= 0 && t <= 1) pt(ax + s * au, ay + s * av, "Intersección", 0.05);
    }
    return can.sort((p, q) => p.d - q.d)[0] || null;
  }
  function toca(prims, x, y, r) {
    let mejor = null, md = r;
    for (let i = prims.length - 1; i >= 0; i--) {
      const q = prims[i], b = q.b;
      if (!q.l.ve || q.k === "r" || b[0] > x + r || b[2] < x - r || b[1] > y + r || b[3] < y - r) continue;
      if (q.k === "t" || q.k === "f") {
        if (!mejor && x > b[0] && x < b[2] && y > b[1] && y < b[3]) {
          mejor = q;
          md = r * 0.9;
        }
        continue;
      }
      if (q.k === "p") {
        const d = Math.hypot(q.x - x, q.y - y);
        if (d < md) {
          md = d;
          mejor = q;
        }
        continue;
      }
      const p = q.k === "a" ? arcoPts(...q.g, 90) : q.p;
      for (let j = 0; j < p.length - 2; j += 2) {
        const dx = p[j + 2] - p[j], dy = p[j + 3] - p[j + 1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - p[j]) * dx + (y - p[j + 1]) * dy) / L)) : 0, d = Math.hypot(p[j] + t * dx - x, p[j + 1] + t * dy - y);
        if (d < md) {
          md = d;
          mejor = q;
        }
      }
    }
    return mejor;
  }
  return { construye, limites, dibuja, dibujaHoja, arcoPts, engancha, toca, color, aciDe, mul, ap, rot, limpiaM, simbolos };
})();
if (typeof module !== "undefined") module.exports = Motor;
