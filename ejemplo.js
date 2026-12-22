const Ejemplo = (() => {
  const E0 = 346200, N0 = 6298400, capas = [["0", 7], ["LINDERO", 1], ["CAMINO", 9], ["EJE", 2], ["CASA", 4], ["ARBOLES", 94], ["COTAS", 8], ["TEXTOS", 7]];
  const z = (x, y) => 1846 + 5.5 * Math.exp(-((x - 95) ** 2 + (y - 70) ** 2) / 1900) + x * 0.018 - y * 0.03 + 1.2 * Math.sin(x / 26) * Math.cos(y / 31);
  const ents = [], V = (x, y) => ({ x: E0 + x, y: N0 + y }), pon = (type, layer, o) => ents.push({ type, layer, colorIndex: 256, handle: (100 + ents.length).toString(16).toUpperCase(), ...o });
  const pl = (l, ps, cer, bul = {}) => pon("LWPOLYLINE", l, { flag: cer ? 512 : 0, vertices: ps.map((p2, i) => ({ ...V(...p2), bulge: bul[i] || 0 })) });
  const tx = (l, x, y, h, text, r = 0) => pon("TEXT", l, { text, textHeight: h, rotation: r, startPoint: V(x, y), endPoint: V(x, y), halign: 4, valign: 0, xScale: 1 });
  const L = [[8, 14], [62, 4], [131, 11], [146, 62], [128, 104], [61, 112], [14, 83]];
  pl("LINDERO", L, 1);
  L.forEach((a, i) => {
    const b = L[(i + 1) % L.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let r = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const s = Math.abs(r) > Math.PI / 2 ? 1 : -1;
    const mx = (a[0] + b[0]) / 2 + Math.sin(r) * 3.4, my = (a[1] + b[1]) / 2 - Math.cos(r) * 3.4;
    if (s > 0) r += Math.PI;
    tx("COTAS", mx, my, 2, d.toFixed(2) + " m", r);
  });
  pl("CAMINO", [[-18, -14], [58, -16], [152, -8]], 0, { 0: 0.05, 1: 0.06 });
  pl("CAMINO", [[-18, -6], [58, -8], [152, 0]], 0, { 0: 0.05, 1: 0.06 });
  pon("LWPOLYLINE", "EJE", { flag: 0, lineType: "CENTRO", vertices: [[-18, -10, 0.05], [58, -12, 0.06], [152, -4, 0]].map((p2) => ({ ...V(p2[0], p2[1]), bulge: p2[2] })) });
  pl("CASA", [[40, 34], [64, 34], [64, 42], [72, 42], [72, 56], [40, 56]], 1);
  pl("CASA", [[40.4, 45], [54, 45], [54, 34.4]]);
  pl("CASA", [[54, 48], [54, 55.6]]);
  pl("CASA", [[54, 48], [71.6, 48]]);
  pon("ARC", "CASA", { center: V(54, 45), radius: 3, startAngle: 0, endAngle: Math.PI / 2 });
  [[25, 30], [28, 70], [82, 92], [100, 90], [118, 80], [122, 30], [104, 22], [48, 92], [88, 28]].forEach(([x, y], i) => {
    const r = 3 + i % 3;
    pon("CIRCLE", "ARBOLES", { center: V(x, y), radius: r });
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI / 3;
      pon("LINE", "ARBOLES", { startPoint: V(x - r * 0.5 * Math.cos(a), y - r * 0.5 * Math.sin(a)), endPoint: V(x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a)) });
    }
  });
  tx("TEXTOS", 47, 39.5, 2, "ESTAR");
  tx("TEXTOS", 62.5, 52, 2, "COCINA");
  tx("TEXTOS", 47, 50.5, 2, "ALCOBA");
  tx("TEXTOS", 58, -11.6, 2.4, "CAMINO VECINAL", 0.02);
  tx("TEXTOS", 100, 58, 4, "LOTE 14");
  tx("TEXTOS", 78, 124, 3, "PLANO DE EJEMPLO");
  const puntos = [];
  let n = 1;
  const p = (x, y, c) => puntos.push({ n: String(n++), N: +(N0 + y).toFixed(3), E: +(E0 + x).toFixed(3), Z: +z(x, y).toFixed(3), c });
  p(2, 2, "BM");
  L.forEach((q) => p(...q, "LINDERO"));
  [[40, 34], [64, 34], [72, 56], [40, 56]].forEach((q) => p(...q, "CASA"));
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) {
    const x = 22 + i * 18 + (j * 37 + i * 13) % 9 - 4, y = 20 + j * 19 + (i * 29 + j * 17) % 9 - 4;
    if (!(x > 38 && x < 74 && y > 32 && y < 58)) p(x, y, "TN");
  }
  const db = { capas: capas.map(([name, colorIndex], i) => ({ name, colorIndex, color: 16777215, handle: "L" + i, lineType: "Continuous" })), bloques: [], tipos: [{ name: "CENTRO", pattern: [6, -1.5, 1.5, -1.5].map((elementLength) => ({ elementLength })) }], hojas: [], entidades: ents, cab: { INSUNITS: 6, LTSCALE: 1 } };
  return { db, puntos };
})();
