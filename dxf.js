const Dxf = (() => {
  const RAD = 180 / Math.PI, mul = Motor.mul, ESP = [-1, 0, 0, 1, 0, 0];
  const esc = (s) => String(s).replace(/[^\x20-\x7e]/g, (c) => "\\U+" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));
  const num = (x) => {
    const s = (Math.abs(x) < 1e-12 ? 0 : x).toFixed(10).replace(/0+$/, "");
    return s.endsWith(".") ? s + "0" : s;
  };
  const partes = (m) => ({ s: Math.hypot(m[0], m[1]), a: Math.atan2(m[1], m[0]) });
  const SIMPLES = /* @__PURE__ */ new Set(["LINE", "LWPOLYLINE", "CIRCLE", "ARC", "TEXT", "POINT"]);
  const OCS = /* @__PURE__ */ new Set(["CIRCLE", "ARC", "TEXT", "ATTRIB", "INSERT", "LWPOLYLINE", "SOLID", "TRACE", "HATCH", "POLYLINE2D"]);
  const R = {
    LINE: { p: [10, 11] },
    POINT: { p: [10] },
    CIRCLE: { p: [10], l: [40] },
    ARC: { p: [10], l: [40], g: [50, 51] },
    LWPOLYLINE: { p: [10], l: [40, 41, 43] },
    TEXT: { p: [10, 11], l: [40], g: [50] },
    ATTRIB: { p: [10, 11], l: [40], g: [50] },
    ATTDEF: { p: [10, 11], l: [40], g: [50] },
    MTEXT: { p: [10], v: [11], l: [40, 41, 42, 43, 46], g: [50] },
    INSERT: { p: [10], l: [41, 42, 43, 44, 45], g: [50] },
    SPLINE: { p: [10, 11], v: [12, 13] },
    ELLIPSE: { p: [10], v: [11] },
    SOLID: { p: [10, 11, 12, 13] },
    TRACE: { p: [10, 11, 12, 13] },
    "3DFACE": { p: [10, 11, 12, 13] },
    VERTEX: { p: [10], l: [40, 41], g: [50] },
    POLYLINE: { l: [40, 41] },
    LEADER: { p: [10], v: [211, 212, 213], l: [40] },
    DIMENSION: { p: [10, 11, 13, 14, 15, 16], l: [42], g: [50] },
    HATCH: 1
  };
  const MOVIBLE = /* @__PURE__ */ new Set([...Object.keys(R), "POLYLINE2D", "POLYLINE3D"]);
  function mueve(e, M) {
    if (!MOVIBLE.has(e.type)) return null;
    const o = { ...e, ed: { ...e.ed, geo: true } };
    if (!SIMPLES.has(e.type)) {
      o.M = e.M ? mul(M, e.M) : M;
      return o;
    }
    if (OCS.has(e.type) && e.extrusionDirection?.z < -0.5) M = mul(mul(ESP, M), ESP);
    const { s, a } = partes(M), P = (q) => {
      const [x, y] = Motor.ap(M, q.x, q.y);
      return { ...q, x, y };
    };
    for (const k of ["startPoint", "endPoint", "center", "position"]) if (o[k] && !(e.type === "TEXT" && k === "endPoint" && !e.halign && !e.valign)) o[k] = P(o[k]);
    if (o.vertices) {
      o.vertices = o.vertices.map((q) => ({ ...P(q), startWidth: (q.startWidth || 0) * s, endWidth: (q.endWidth || 0) * s }));
      o.constantWidth = (o.constantWidth || 0) * s;
    }
    if (o.radius) o.radius *= s;
    if (e.type === "ARC") {
      o.startAngle += a;
      o.endAngle += a;
    }
    if (e.type === "TEXT") {
      o.textHeight *= s;
      o.rotation = (o.rotation || 0) + a;
    }
    return o;
  }
  const lee = (t) => {
    const l = t.split(/\r?\n/), T = [];
    for (let i = 0; i + 1 < l.length; i += 2) T.push([parseInt(l[i], 10), l[i + 1]]);
    return T;
  };
  const val = (g, c) => g.find((t) => t[0] === c)?.[1];
  const nz = (g) => {
    const z = val(g, 230);
    return z != null && parseFloat(z) < -0.5;
  };
  const sinGrupos = (g) => {
    const o = [];
    let d = 0;
    for (const t of g) {
      if (t[0] === 102) {
        if (t[1].trim().startsWith("{")) {
          d++;
          continue;
        }
        if (t[1].trim() === "}") {
          d--;
          continue;
        }
      }
      if (!d) o.push(t);
    }
    return o;
  };
  function colores(buf) {
    const u = new Uint8Array(buf), obj = /* @__PURE__ */ new Map(), capa = /* @__PURE__ */ new Map(), dec = new TextDecoder();
    if (dec.decode(u.subarray(0, 14)) === "AutoCAD Binary") return null;
    let i = 0, tipo = "", id = "", nom = "", rgb = null;
    const fin = () => {
      if (rgb != null) {
        if (tipo === "LAYER") capa.set(Motor.simbolos(nom).toUpperCase(), rgb);
        else if (id) obj.set(id, rgb);
      }
      id = nom = "";
      rgb = null;
    };
    const linea = () => {
      const a = i;
      while (i < u.length && u[i] !== 10) i++;
      const b = i > a && u[i - 1] === 13 ? i - 1 : i;
      i++;
      return [a, b];
    }, entero = ([a, b]) => {
      let n = 0, s = 1;
      for (; a < b; a++) {
        const c = u[a];
        if (c === 45) s = -1;
        else if (c > 47 && c < 58) n = n * 10 + c - 48;
      }
      return n * s;
    }, texto = ([a, b]) => dec.decode(u.subarray(a, b)).trim();
    while (i < u.length) {
      const c = entero(linea()), v = linea();
      if (c === 0) {
        fin();
        tipo = texto(v);
      } else if (c === 5) id = texto(v).toUpperCase();
      else if (c === 2 && tipo === "LAYER") nom = texto(v);
      else if (c === 420) rgb = entero(v) & 16777215;
    }
    fin();
    return obj.size || capa.size ? { obj, capa } : null;
  }
  function transforma(g, M) {
    const tipo = g[0][1].trim(), r = R[tipo];
    if (!r) return g;
    if (OCS.has(tipo) && nz(g)) M = mul(mul(ESP, M), ESP);
    const { s, a } = partes(M), gr = a * RAD, o = g.map((t) => [...t]);
    const pto = (i, vec) => {
      const c = o[i][0], j = o[i + 1]?.[0] === c + 10 ? i + 1 : -1;
      if (j < 0) return;
      const x = parseFloat(o[i][1]), y = parseFloat(o[j][1]), m = vec ? [M[0], M[1], M[2], M[3], 0, 0] : M, [u, v] = Motor.ap(m, x, y);
      o[i][1] = num(u);
      o[j][1] = num(v);
    };
    const mas = (i, d) => o[i][1] = num(parseFloat(o[i][1]) + d), por = (i) => o[i][1] = num(parseFloat(o[i][1]) * s);
    if (tipo === "HATCH") {
      let fase = 0, borde = 0, poli = false, sal = [];
      for (let i = 0; i < o.length; i++) {
        const c = o[i][0];
        if (c === 71 && !fase) o[i][1] = "0";
        if (c === 91) fase = 1;
        if (c === 75) fase = 2;
        if (c === 98) fase = 3;
        if (c >= 450) fase = 4;
        if (fase === 1) {
          if (c === 92) poli = !!(parseInt(o[i][1]) & 2);
          else if (c === 72 && !poli) borde = parseInt(o[i][1]);
          else if (c === 10) pto(i);
          else if (c === 11) pto(i, borde === 3);
          else if (c === 12 || c === 13) pto(i, true);
          else if (c === 40 && borde === 2 && !poli) por(i);
          else if (c === 50 && !poli && borde === 2) {
            const cw = o.slice(i, i + 4).find((t) => t[0] === 73)?.[1].trim() === "0", d = cw ? -gr : gr;
            mas(i, d);
            if (o[i + 1][0] === 51) mas(i + 1, d);
          } else if (c === 97 && !(borde === 4 && !poli && o[i + 1]?.[0] === 11)) {
            const n = parseInt(o[i][1]);
            if (o[i + 1]?.[0] === 330) {
              o[i][1] = "0";
              for (let k = 1; k <= n; k++) if (o[i + k]?.[0] === 330) sal.push(i + k);
            }
          }
        } else if (fase === 2) {
          if (c === 52 || c === 53) mas(i, gr);
          else if (c === 41 || c === 49) por(i);
          else if (c === 43 && o[i + 1]?.[0] === 44) {
            const q = Motor.ap(M, +o[i][1], +o[i + 1][1]);
            o[i][1] = num(q[0]);
            o[i + 1][1] = num(q[1]);
          } else if (c === 45 && o[i + 1]?.[0] === 46) {
            const q = Motor.ap([M[0], M[1], M[2], M[3], 0, 0], +o[i][1], +o[i + 1][1]);
            o[i][1] = num(q[0]);
            o[i + 1][1] = num(q[1]);
          }
        } else if (fase === 3 && c === 10) pto(i);
      }
      return o.filter((_, i) => !sal.includes(i));
    }
    const cara = tipo === "VERTEX" && (parseInt(val(g, 70) || 0) & 192) === 128;
    if (cara) return o;
    const sinAnclaje = tipo === "TEXT" && !parseInt(val(g, 72) || 0) && !parseInt(val(g, 73) || 0);
    let dentro = false, dir = tipo === "MTEXT" && val(g, 11) != null;
    for (let i = 0; i < o.length; i++) {
      const c = o[i][0];
      if (c === 101) {
        dentro = true;
        continue;
      }
      if (dentro) {
        if (c === 10 || c === 11) {
          const es = Math.abs(o[i][1] - val(g, 10)) + Math.abs((o[i + 1]?.[1] || 0) - val(g, 20)) < 1e-6;
          pto(i, !es);
        } else if (c >= 40 && c <= 46) por(i);
        continue;
      }
      if (r.p?.includes(c)) {
        if (!(c === 11 && sinAnclaje)) pto(i);
      } else if (r.v?.includes(c)) {
        pto(i, true);
        if (tipo === "MTEXT" && s !== 1) {
          o[i][1] = num(o[i][1] / s);
          o[i + 1][1] = num(o[i + 1][1] / s);
        }
      } else if (r.l?.includes(c)) {
        if (!(tipo === "INSERT" && c === 40)) por(i);
      } else if (r.g?.includes(c) && !dir) mas(i, gr);
    }
    const falta = (c, v, tras) => {
      if (val(o, c) != null) return;
      let i = o.findLastIndex((t) => t[0] === tras);
      if (i >= 0) {
        while (o[i + 1] && [tras + 10, tras + 20].includes(o[i + 1][0]) && tras !== 40) i++;
        o.splice(i + 1, 0, [c, num(v)]);
      }
    };
    if (Math.abs(gr) > 1e-9 && (tipo === "INSERT" || tipo === "MTEXT" && !dir || /^(TEXT|ATTRIB|ATTDEF)$/.test(tipo) || tipo === "DIMENSION" && g.some((t) => t[1].trim() === "AcDbRotatedDimension"))) falta(50, gr, tipo === "DIMENSION" ? 14 : /^(TEXT|ATTRIB|ATTDEF)$/.test(tipo) ? 40 : 10);
    if (tipo === "INSERT" && s !== 1) {
      falta(43, s, 10);
      falta(42, s, 10);
      falta(41, s, 10);
    }
    return o;
  }
  function geo(e, r12) {
    const p = (c, q, z = q.z || 0) => [[c, num(q.x)], [c + 10, num(q.y)], [c + 20, num(z)]], G = (x) => num((x * RAD % 360 + 360) % 360);
    const n = e.extrusionDirection && e.extrusionDirection.z < -0.5 ? [[210, "0.0"], [220, "0.0"], [230, "-1.0"]] : [];
    switch (e.type) {
      case "LINE":
        return [[100, "AcDbLine"], ...p(10, e.startPoint), ...p(11, e.endPoint)];
      case "POINT":
        return [[100, "AcDbPoint"], ...p(10, e.position)];
      case "CIRCLE":
        return [[100, "AcDbCircle"], ...p(10, e.center), [40, num(e.radius)], ...n];
      case "ARC":
        return [[100, "AcDbCircle"], ...p(10, e.center), [40, num(e.radius)], ...n, [100, "AcDbArc"], [50, G(e.startAngle)], [51, G(e.endAngle)]];
      case "TEXT": {
        const al = e.halign || e.valign;
        return [[100, "AcDbText"], ...p(10, e.startPoint), [40, num(e.textHeight)], [1, esc(e.text)], [50, G(e.rotation || 0)], ...al ? [[72, String(e.halign || 0)], ...p(11, e.endPoint)] : [], ...n, [100, "AcDbText"], ...e.valign ? [[73, String(e.valign)]] : []];
      }
      case "LWPOLYLINE": {
        const cer = e.flag & 512 ? 1 : 0, w = e.vertices.some((q) => q.startWidth || q.endWidth);
        return [[100, "AcDbPolyline"], [90, String(e.vertices.length)], [70, String(cer | (e.flag & 128 || e.flag & 256 ? 128 : 0))], ...w ? [] : [[43, num(e.constantWidth || 0)]], [38, num(e.elevation || 0)], ...e.vertices.flatMap((q) => [[10, num(q.x)], [20, num(q.y)], ...w ? [[40, num(q.startWidth || 0)], [41, num(q.endWidth || 0)]] : [], ...q.bulge ? [[42, num(q.bulge)]] : []]), ...n];
      }
    }
  }
  const GEO = { LINE: [10, 20, 30, 11, 21, 31], POINT: [10, 20, 30], CIRCLE: [10, 20, 30, 40], ARC: [10, 20, 30, 40, 50, 51], LWPOLYLINE: [90, 70, 43, 38, 10, 20, 40, 41, 42, 91] };
  function exporta({ base, ents, originales, capas, nuevoTodo }) {
    const T = lee(base), secs = {}, ini = [];
    for (let i = 0; i < T.length; i++) if (T[i][0] === 0 && T[i][1].trim() === "SECTION") {
      const n = T[i + 1][1].trim();
      let j = i + 2;
      while (j < T.length && !(T[j][0] === 0 && T[j][1].trim() === "ENDSEC")) j++;
      secs[n] = [i + 2, j];
      ini.push([n, i, j]);
      i = j;
    }
    const grupos = (n) => {
      if (!secs[n]) return [];
      const [a, b] = secs[n], o = [];
      for (let i = a; i < b; i++) {
        if (T[i][0] === 0) o.push([]);
        (o[o.length - 1] || (o.push([]), o[0])).push(T[i]);
      }
      return o;
    };
    const cab = T.slice(...secs.HEADER || [0, 0]).map((t) => [...t]), iv = cab.findIndex((t) => t[1].trim() === "$ACADVER"), ver = iv >= 0 ? cab[iv + 1][1].trim() : "AC1009", r12 = ver < "AC1012";
    let max = 0;
    for (const t of T) if (t[0] === 5 || t[0] === 105) {
      const h = parseInt(t[1], 16);
      if (h > max && h < 17592186044415) max = h;
    }
    const is = cab.findIndex((t) => t[1].trim() === "$HANDSEED");
    if (is >= 0) max = Math.max(max, parseInt(cab[is + 1][1], 16) || 0);
    const nh = () => (++max).toString(16).toUpperCase();
    let tab = grupos("TABLES"), cual = "";
    const cruda = /* @__PURE__ */ new Map(), tls = /* @__PURE__ */ new Map();
    let modelo = "1F", cero = null, fin = -1, cabCapas = null;
    tab.forEach((g, i) => {
      const t = g[0][1].trim();
      if (t === "TABLE") {
        cual = val(g, 2).trim();
        if (cual === "LAYER") cabCapas = i;
      } else if (t === "ENDTAB") {
        if (cual === "LAYER") fin = i;
        cual = "";
      } else if (t === "LAYER") {
        cruda.set(Motor.simbolos(val(g, 2)).toUpperCase(), val(g, 2));
        if (val(g, 5)) cruda.set("#" + val(g, 5).trim(), val(g, 2));
        if (val(g, 2).trim() === "0" || !cero) cero = g;
      } else if (t === "LTYPE") tls.set(val(g, 2).trim().toUpperCase(), val(g, 2));
      else if (t === "BLOCK_RECORD" && /^\*model_space$/i.test(val(g, 2).trim())) modelo = val(g, 5).trim();
    });
    const porNombre = new Map(capas.map((c) => [c.nombre, c])), usadas = new Set(ents.filter((e) => nuevoTodo || !e.ed?.igual).map((e) => e.layer)), nuevas = [];
    const capaR = (n) => cruda.get("#" + porNombre.get(n)?.id) || cruda.get(n.toUpperCase());
    for (const c of capas) if ((c.nueva || usadas.has(c.nombre)) && !capaR(c.nombre)) {
      let g = cero ? sinGrupos(cero).filter((t) => t[0] !== 420 && t[0] !== 430) : [[0, "LAYER"], [2, "0"], [70, "0"], [62, "7"], [6, "CONTINUOUS"]];
      const n = esc(c.nombre);
      g = g.map((t) => t[0] === 5 ? [5, nh()] : t[0] === 2 ? [2, n] : t[0] === 62 ? [62, String(c.aci || 7)] : t[0] === 70 ? [70, "0"] : t[0] === 6 ? [6, "Continuous"] : t);
      if (c.rgb && ver >= "AC1015") g.splice(g.findIndex((t) => t[0] === 62) + 1, 0, [420, String(c.rgb)]);
      nuevas.push(g);
      cruda.set(c.nombre.toUpperCase(), n);
    }
    if (nuevas.length && fin >= 0) {
      tab[cabCapas] = tab[cabCapas].map((t) => t[0] === 70 ? [70, String(parseInt(t[1]) + nuevas.length)] : t);
      tab = [...tab.slice(0, fin), ...nuevas, ...tab.slice(fin)];
    }
    const vivos = /* @__PURE__ */ new Map(), porH = new Map(ents.filter((e) => !e.ed?.nueva && !nuevoTodo).map((e) => [e.handle, e])), borradas = new Set(nuevoTodo ? [] : originales.filter((e) => !porH.has(e.handle)).map((e) => e.handle));
    for (const e of porH.values()) if (e.ed && Object.keys(e.ed).length) vivos.set(e.handle, e);
    const junta = (gs) => {
      const o = [];
      for (let i = 0; i < gs.length; i++) {
        const t = gs[i][0][1].trim(), l = [gs[i]];
        if (t === "POLYLINE" || t === "INSERT" && parseInt(val(gs[i], 66) || 0)) while (gs[i + 1] && /^(VERTEX|ATTRIB|SEQEND)$/.test(gs[i + 1][0][1].trim())) {
          l.push(gs[++i]);
          if (gs[i][0][1].trim() === "SEQEND") break;
        }
        o.push(l);
      }
      return o;
    };
    const bloquesDim = /* @__PURE__ */ new Map();
    const props = (g, e) => {
      if (e.ed.capa) {
        const i = g.findIndex((t) => t[0] === 8);
        if (i >= 0) g[i] = [8, capaR(e.layer) || esc(e.layer)];
      }
      if (e.ed.col) {
        g = g.filter((t) => t[0] !== 62 && t[0] !== 420 && t[0] !== 430);
        if (e.colorIndex !== 256) g.splice(g.findIndex((t) => t[0] === 8) + 1, 0, [62, String(e.colorIndex)]);
      }
      if (e.ed.txt) {
        if (e.type === "MTEXT") g = g.filter((t) => t[0] !== 3);
        const i = g.findIndex((t) => t[0] === 1);
        if (i >= 0) g[i] = [1, esc(e.type === "MTEXT" ? e.text.replace(/\n/g, "\\P") : e.text)];
      }
      return g;
    };
    const cambia = (l, e) => {
      let g = l[0].map((t) => [...t]);
      if (e.ed.geo) {
        if (SIMPLES.has(e.type)) {
          const n = geo(e).filter((t) => t[0] !== 100 && t[0] !== 210 && t[0] !== 220 && t[0] !== 230 && t[0] !== 1);
          if (e.type === "TEXT") {
            const q = (c) => n.filter((t) => t[0] === c)[0]?.[1];
            for (const t of g) if ([10, 20, 11, 21, 40].includes(t[0]) && q(t[0]) != null) t[1] = q(t[0]);
            const i = g.findIndex((t) => t[0] === 50);
            if (i >= 0) g[i][1] = q(50);
            else g.splice(g.findIndex((t) => t[0] === 40) + 1, 0, [50, q(50)]);
          } else {
            const quita = GEO[e.type];
            let i = g.findIndex((t) => quita.includes(t[0]));
            const izq = g.slice(0, i), der = g.slice(i).filter((t) => t[0] >= 1e3 || !quita.includes(t[0]));
            const arc = e.type === "ARC";
            g = arc ? [...izq, ...n.filter((t) => t[0] !== 50 && t[0] !== 51), ...der, ...[]] : [...izq, ...n, ...der];
            if (arc) {
              let k = g.findIndex((t) => t[0] === 100 && t[1].trim() === "AcDbArc");
              if (k < 0) k = g.findLastIndex((t) => t[0] < 1e3);
              g.splice(k + 1, 0, ...n.filter((t) => t[0] === 50 || t[0] === 51));
            }
          }
        } else if (e.M) {
          l = l.map((q) => transforma(q, e.M));
          g = l[0];
          if (e.type === "DIMENSION" && val(g, 2)) bloquesDim.set(val(g, 2).trim().toUpperCase(), e.M);
        }
      }
      return [props(g, e), ...l.slice(1)];
    };
    const original = junta(grupos("ENTITIES")), idx = new Map(original.map((l) => [val(l[0], 5)?.trim(), l])), sal = [];
    for (const l of original) {
      const h = val(l[0], 5)?.trim();
      if (borradas.has(h)) continue;
      sal.push(...vivos.has(h) ? cambia(l, vivos.get(h)) : l);
    }
    const real = (e) => ver >= "AC1015" && e.color > 255 && e.color !== 16777215 ? [[420, String(e.color)]] : [];
    const duenio = r12 ? [] : [[330, modelo]];
    for (const e of ents) if (nuevoTodo || e.ed?.nueva) {
      if (e.ed?.copia && idx.has(e.ed.copia)) {
        const l = idx.get(e.ed.copia), ids = new Map(l.map((g) => [val(g, 5)?.trim(), nh()]));
        const c = l.map((g) => sinGrupos(g).map((t) => t[0] === 5 ? [5, ids.get(t[1].trim())] : t[0] === 330 && ids.has(t[1].trim()) ? [330, ids.get(t[1].trim())] : t));
        sal.push(...cambia(c, e));
        continue;
      }
      if (e.type === "POLYLINE3D") {
        const cp = [[8, capaR(e.layer) || esc(e.layer)], ...e.colorIndex !== 256 && e.colorIndex != null ? [[62, String(e.colorIndex)], ...real(e)] : []], id = nh(), c = (...n) => r12 ? [] : n.map((x) => [100, x]), du = r12 ? [] : [[330, id]];
        sal.push([[0, "POLYLINE"], [5, id], ...duenio, ...c("AcDbEntity"), ...cp, ...c("AcDb3dPolyline"), [66, "1"], [10, "0.0"], [20, "0.0"], [30, "0.0"], [70, String(8 | e.flag & 1)]]);
        for (const q of e.vertices) {
          const [x, y] = e.M ? Motor.ap(e.M, q.x, q.y) : [q.x, q.y];
          sal.push([[0, "VERTEX"], [5, nh()], ...du, ...c("AcDbEntity"), ...cp, ...c("AcDbVertex", "AcDb3dPolylineVertex"), [10, num(x)], [20, num(y)], [30, num(q.z || 0)], [70, "32"]]);
        }
        sal.push([[0, "SEQEND"], [5, nh()], ...du, ...c("AcDbEntity"), ...cp]);
        continue;
      }
      if (!SIMPLES.has(e.type)) continue;
      const com = [[8, capaR(e.layer) || esc(e.layer)], ...e.lineType && tls.has(e.lineType.toUpperCase()) ? [[6, tls.get(e.lineType.toUpperCase())]] : [], ...e.colorIndex !== 256 && e.colorIndex != null ? [[62, String(e.colorIndex)], ...real(e)] : []];
      if (!r12) sal.push([[0, e.type], [5, nh()], ...duenio, [100, "AcDbEntity"], ...com, ...geo(e)]);
      else if (e.type !== "LWPOLYLINE") sal.push([[0, e.type], [5, nh()], ...com, ...geo(e).filter((t) => t[0] !== 100)]);
      else sal.push([[0, "POLYLINE"], [5, nh()], ...com, [66, "1"], [10, "0.0"], [20, "0.0"], [30, num(e.elevation || 0)], [70, e.flag & 512 ? "1" : "0"]], ...e.vertices.map((q) => [[0, "VERTEX"], [5, nh()], [8, com[0][1]], [10, num(q.x)], [20, num(q.y)], [30, num(e.elevation || 0)], ...q.bulge ? [[42, num(q.bulge)]] : []]), [[0, "SEQEND"], [5, nh()], [8, com[0][1]]]);
    }
    let blo = grupos("BLOCKS");
    if (bloquesDim.size) {
      let M = null;
      blo = blo.map((g) => {
        const t = g[0][1].trim();
        if (t === "BLOCK") {
          M = bloquesDim.get((val(g, 2) || "").trim().toUpperCase());
          return g;
        }
        if (t === "ENDBLK") {
          M = null;
          return g;
        }
        return M ? transforma(g, M) : g;
      });
    }
    let obj = grupos("OBJECTS");
    if (borradas.size) obj = obj.map((g) => {
      const t = g[0][1].trim();
      if (t === "GROUP") return g.filter((q) => !(q[0] === 340 && borradas.has(q[1].trim())));
      if (t === "SORTENTSTABLE") {
        const o = [];
        for (let i = 0; i < g.length; i++) {
          if (g[i][0] === 331 && borradas.has(g[i][1].trim()) && g[i + 1]?.[0] === 5) {
            i++;
            continue;
          }
          o.push(g[i]);
        }
        return o;
      }
      return g;
    });
    if (is >= 0) cab[is + 1][1] = (max + 1).toString(16).toUpperCase();
    const L = [], pon = (ts) => {
      for (const t of ts) L.push(String(t[0]).padStart(3), t[1]);
    }, NUE = { HEADER: [cab], TABLES: tab, BLOCKS: blo, ENTITIES: sal, OBJECTS: obj };
    let antes = 0;
    for (const [n, a, b] of ini) {
      pon(T.slice(antes, a + 2));
      if (NUE[n]) for (const g of NUE[n]) pon(g);
      else pon(T.slice(a + 2, b));
      antes = b;
    }
    pon(T.slice(antes));
    return L.join("\r\n") + "\r\n";
  }
  function conIds(t) {
    const T = lee(t);
    let sec = "", faltan = 0, max = 61440;
    for (const x of T) if (x[0] === 5 || x[0] === 105) max = Math.max(max, parseInt(x[1], 16) || 0);
    const o = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i];
      o.push(x);
      if (x[0] === 0 && x[1].trim() === "SECTION") sec = T[i + 1]?.[1].trim();
      if (x[0] === 0 && (sec === "ENTITIES" || sec === "BLOCKS") && !/^(SECTION|ENDSEC|EOF)$/.test(x[1].trim())) {
        let j = i + 1, hay = false;
        while (j < T.length && T[j][0] !== 0) {
          if (T[j][0] === 5) {
            hay = true;
            break;
          }
          j++;
        }
        if (!hay) {
          o.push([5, (++max).toString(16).toUpperCase()]);
          faltan++;
        }
      }
    }
    return faltan ? o.map((x) => String(x[0]).padStart(3) + "\r\n" + x[1]).join("\r\n") + "\r\n" : null;
  }
  function arma(lotes) {
    let db = null;
    const T = new TextDecoder(), rev = (k, v) => v && typeof v === "object" && typeof v.$n === "string" ? Number(v.$n) : v;
    for (let q = 0; q < lotes.length; q++) {
      const t = T.decode(lotes[q]);
      lotes[q] = null;
      for (const [i, x] of t.includes('"$n"') ? JSON.parse(t, rev) : JSON.parse(t)) if (i < 0) db = x;
      else {
        const l = db.bloques[i].entities;
        if (l.length) for (const e of x) l.push(e);
        else db.bloques[i].entities = x;
      }
    }
    return db;
  }
  return { arma, mueve, exporta, conIds, SIMPLES, MOVIBLE, transforma, lee, colores };
})();
if (typeof module !== "undefined") module.exports = Dxf;
