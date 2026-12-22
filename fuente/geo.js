// UTM <-> latitud y longitud, elipsoide WGS84 (vale para SIRGAS-Chile). Serie de Krüger: error menor a 1 mm en el huso
const Geo = (() => {
  const a = 6378137, f = 1 / 298.257223563, k0 = .9996, n = f / (2 - f), e = Math.sqrt(f * (2 - f)), A = a / (1 + n) * (1 + n ** 2 / 4 + n ** 4 / 64), R = Math.PI / 180;
  const al = [n / 2 - 2 * n ** 2 / 3 + 5 * n ** 3 / 16 + 41 * n ** 4 / 180, 13 * n ** 2 / 48 - 3 * n ** 3 / 5 + 557 * n ** 4 / 1440, 61 * n ** 3 / 240 - 103 * n ** 4 / 140, 49561 * n ** 4 / 161280];
  const be = [n / 2 - 2 * n ** 2 / 3 + 37 * n ** 3 / 96 - n ** 4 / 360, n ** 2 / 48 + n ** 3 / 15 - 437 * n ** 4 / 1440, 17 * n ** 3 / 480 - 37 * n ** 4 / 840, 4397 * n ** 4 / 161280];
  const central = h => h * 6 - 183;
  function aUtm(lat, lon, h, sur) {
    const p = lat * R, l = (((lon - central(h) + 540) % 360) - 180) * R, t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p))), x = Math.atan2(t, Math.cos(l)), y = Math.asinh(Math.sin(l) / Math.hypot(t, Math.cos(l)));
    let X = x, Y = y; al.forEach((c, i) => { const j = 2 * (i + 1); X += c * Math.sin(j * x) * Math.cosh(j * y); Y += c * Math.cos(j * x) * Math.sinh(j * y); });
    return { E: 500000 + k0 * A * Y, N: (sur ? 1e7 : 0) + k0 * A * X };
  }
  function aGeo(E, N, h, sur) { // null si no parece UTM
    if (!(E > 1e5 && E < 9e5 && N >= 0 && N <= 1e7)) return null;
    const X = (N - (sur ? 1e7 : 0)) / (k0 * A), Y = (E - 5e5) / (k0 * A); let x = X, y = Y;
    be.forEach((c, i) => { const j = 2 * (i + 1); x -= c * Math.sin(j * X) * Math.cosh(j * Y); y -= c * Math.cos(j * X) * Math.sinh(j * Y); });
    const t = Math.sin(x) / Math.hypot(Math.sinh(y), Math.cos(x)); let s = t; // tangente conforme -> tangente geográfica, por Newton
    for (let i = 0; i < 6; i++) { const q = Math.sinh(e * Math.atanh(e * s / Math.hypot(1, s))), u = s * Math.hypot(1, q) - q * Math.hypot(1, s); s += (t - u) / Math.hypot(1, u) * (1 + (1 - e * e) * s * s) / ((1 - e * e) * Math.hypot(1, s)); }
    return { lat: Math.atan(s) / R, lon: central(h) + Math.atan2(Math.sinh(y), Math.cos(x)) / R };
  }
  const gms = (g, pos, neg) => { let s = Math.round(Math.abs(g) * 36e4) / 100; const G = Math.floor(s / 3600 + 1e-9); s -= G * 3600; const M = Math.floor(s / 60 + 1e-9); s = Math.max(0, s - M * 60); return `${G}°${String(M).padStart(2, '0')}'${s.toFixed(2).padStart(5, '0')}"${g < 0 ? neg : pos}`; };
  const lee = t => { // -33.4372 | 33.4372S | 33°26'14"S | 33d26'14"S
    const q = String(t).trim().toUpperCase().replace(',', '.'), z = q.match(/\d+(\.\d+)?/g); if (!z || z.length > 3) return null; const g = +z[0] + (+z[1] || 0) / 60 + (+z[2] || 0) / 3600; return /^-|[SWO]$/.test(q) ? -g : g; };
  const texto = g => g ? `${gms(g.lat, 'N', 'S')}  ${gms(g.lon, 'E', 'W')}` : '';
  return { aUtm, aGeo, gms, lee, texto };
})();
