// Sfumatura — motore del rompicapo delle tessere sfumate (prototipo, solo logica, niente interfaccia)
// Regola: scambia le tessere per ricomporre la sfumatura. Quelle col puntino stanno ferme.
//
// Convenzioni:
//  - la griglia ha w colonne e h righe (verticale, per il telefono); la casella (x, y) ha indice y*w + x
//  - ogni tessera ha come numero (id) la casella in cui deve finire: la tessera i va nella casella i
//  - start[casella] = id della tessera che ci sta all'inizio; il puzzle è risolto quando start[i] === i ovunque
//  - i colori nascono da 4 angoli scelti dal seme e interpolati in OKLab in modo bilineare
//    (angoli nell'ordine: alto-sinistra, alto-destra, basso-sinistra, basso-destra)
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il puzzle del giorno è uguale per tutti
//
// Uso nel browser: <script src="sfumatura.js"></script> → oggetto globale `Sfumatura`.
// Uso in Node: const Sfumatura = require('./sfumatura.js').

(function (root) {
  'use strict';

  // ---------- numeri casuali da un seme (uguali a Cassetti) ----------
  function hashString(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    let a = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, r) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // Livelli: misure della griglia, distanza minima in OKLab tra due tessere vicine (adj)
  // e tra due tessere qualsiasi (all), motivo delle tessere ferme.
  // Il difficile è più fine: le tessere vicine si somigliano di più.
  const LEVELS = {
    facile: { w: 4, h: 5, adj: 0.05, all: 0.045, motivo: 'bordo' },
    medio: { w: 5, h: 6, adj: 0.04, all: 0.036, motivo: 'alterno' },
    difficile: { w: 6, h: 7, adj: 0.031, all: 0.028, motivo: 'angoli' },
  };

  // ---------- colori: sRGB ↔ OKLab (Björn Ottosson, 2020) ----------
  // sRGB in 0..1; OKLab come [L, a, b] con L in 0..1.
  function toLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function fromLinear(c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; }

  function linearToLab(r, g, b) {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
  }
  function labToLinear(lab) {
    const l = Math.pow(lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2], 3);
    const m = Math.pow(lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2], 3);
    const s = Math.pow(lab[0] - 0.0894841775 * lab[1] - 1.2914855480 * lab[2], 3);
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    ];
  }
  function rgbToLab(rgb) { return linearToLab(toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])); }
  function labToRgb(lab) { return labToLinear(lab).map(fromLinear); }

  function hexToRgb(hex) {
    const v = parseInt(hex.slice(1), 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(c => {
      const v = Math.round(Math.max(0, Math.min(1, c)) * 255);
      return (v < 16 ? '0' : '') + v.toString(16);
    }).join('').toUpperCase();
  }
  function hexToLab(hex) { return rgbToLab(hexToRgb(hex)); }

  // Coordinate polari: L, croma C, tinta h in gradi.
  function lch(lab) {
    let h = Math.atan2(lab[2], lab[1]) * 180 / Math.PI;
    if (h < 0) h += 360;
    return { L: lab[0], C: Math.hypot(lab[1], lab[2]), h };
  }
  function fromLch(L, C, h) {
    const a = h * Math.PI / 180;
    return [L, C * Math.cos(a), C * Math.sin(a)];
  }

  // Il colore si può mostrare su uno schermo sRGB?
  function inGamut(lab) {
    const e = 1e-4;
    return labToLinear(lab).every(c => c >= -e && c <= 1 + e);
  }
  // Se il colore esce dallo sRGB, abbassa la croma (stessa luce, stessa tinta) finché ci rientra.
  function fitGamut(lab) {
    if (inGamut(lab)) return lab;
    let lo = 0, hi = 1;
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      if (inGamut([lab[0], lab[1] * mid, lab[2] * mid])) lo = mid; else hi = mid;
    }
    return [lab[0], lab[1] * lo, lab[2] * lo];
  }
  // Croma massima mostrabile per una luce e una tinta.
  function maxChroma(L, h) {
    let lo = 0, hi = 0.4;
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      if (inGamut(fromLch(L, mid, h))) lo = mid; else hi = mid;
    }
    return lo;
  }
  function labToHex(lab) { return rgbToHex(labToRgb(fitGamut(lab))); }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

  // Interpolazione bilineare in OKLab fra i 4 angoli [AS, AD, BS, BD], u verso destra e v verso il basso (0..1).
  function mix(c, u, v) {
    u = Math.max(0, Math.min(1, u)); v = Math.max(0, Math.min(1, v));
    const k0 = (1 - u) * (1 - v), k1 = u * (1 - v), k2 = (1 - u) * v, k3 = u * v;
    return [0, 1, 2].map(i => c[0][i] * k0 + c[1][i] * k1 + c[2][i] * k2 + c[3][i] * k3);
  }
  // Colore esadecimale in un punto qualsiasi della sfumatura (serve all'interfaccia per la superficie finale).
  function colorAt(corners, u, v) { return labToHex(mix(corners, u, v)); }

  // Tinte derivate: il rilievo sotto la tessera (più scuro) e il puntino delle tessere ferme.
  function deepOf(lab) {
    const p = lch(lab);
    return labToHex(fromLch(Math.max(0, p.L - 0.13), p.C * 1.04, p.h));
  }
  function dotOf(lab) {
    const p = lch(lab);
    if (p.L > 0.7) return labToHex(fromLch(p.L - 0.36, Math.min(0.2, p.C * 1.1 + 0.02), p.h)); // scuro su tessera chiara
    return labToHex(fromLch(Math.min(0.99, p.L + 0.27), p.C * 0.45, p.h));                      // chiaro su tessera scura
  }

  // ---------- qualità dei colori ----------
  // Fango: grigio spento, o marroncino / verde oliva. Le tessere devono restare caramelle.
  function muddy(lab) {
    const p = lch(lab);
    if (p.C < 0.045) return true;                                     // grigio
    if (p.L < 0.8 && p.C < 0.07) return true;                         // spento e non abbastanza chiaro
    if (p.h > 40 && p.h < 85 && p.L < 0.74 && p.C < 0.12) return true; // marroncino
    if (p.h >= 85 && p.h < 128 && p.L < 0.84 && p.C < 0.13) return true; // oliva, cachi
    return false;
  }

  // Angoli caramellosi, disposti quasi a parallelogramma in OKLab, così i passi fra tessere vicine
  // sono simili in tutta la griglia:
  //  - un asse cambia la tinta (arco di 80–130 gradi attorno a h0, mai il giro intero: al centro sarebbe grigio)
  //  - l'altro asse cambia la luce (0.14–0.22), con una piccola deriva di tinta per non essere banale
  //  - luce fra 0.6 e 0.92; gialli e arancioni sempre chiari; croma alta finché lo schermo la mostra
  // Poi una delle 8 simmetrie del quadrato decide dove va il chiaro e in che verso gira la tinta.
  function pickCorners(r, h0) {
    const dh = 80 + r() * 50, skew = (r() * 2 - 1) * 30;
    const Lt = 0.78 + r() * 0.12, dL = 0.14 + r() * 0.08, Lb = Math.max(0.64, Lt - dL), tilt = (r() * 2 - 1) * 0.04;
    const spec = [[Lt - tilt, h0 - dh / 2], [Lt + tilt, h0 + dh / 2], [Lb - tilt, h0 - dh / 2 + skew], [Lb + tilt, h0 + dh / 2 + skew]];
    const c = spec.map(([L, hh]) => {
      const h = ((hh % 360) + 360) % 360;
      if (h > 75 && h < 128) L = Math.max(L, 0.86);      // giallo e lime: solo chiari
      else if (h >= 40 && h <= 75) L = Math.max(L, 0.74); // arancio e pesca: niente marrone
      L = Math.max(0.6, Math.min(L, 0.92));
      const want = 0.14 + r() * 0.06;
      return fromLch(L, Math.min(want, maxChroma(L, h) * 0.94), h);
    });
    const sym = Math.floor(r() * 8), UV = [[0, 0], [1, 0], [0, 1], [1, 1]];
    return UV.map(([u, v]) => {
      let a = sym & 4 ? v : u, b = sym & 4 ? u : v;
      if (sym & 1) a = 1 - a;
      if (sym & 2) b = 1 - b;
      return c[b * 2 + a];
    });
  }

  // Costruisce la griglia e la controlla mentre la costruisce, così un tentativo sbagliato si ferma subito.
  // I colori sono quantizzati in esadecimale e ricontrollati in OKLab: si misura quello che si vede davvero.
  // Controlli: angoli caramella (né scuri né quasi bianchi), niente fango, croma minima delle tessere
  // interne, vicine distinguibili, nessuna coppia di tessere quasi uguali in tutta la griglia.
  // Restituisce { hex, lab, misure } oppure null.
  function buildGrid(corners, w, h, L) {
    const n = w * h, hex = new Array(n), lab = new Array(n);
    const tile = i => {
      if (!hex[i]) { hex[i] = colorAt(corners, (i % w) / (w - 1), ((i / w) | 0) / (h - 1)); lab[i] = hexToLab(hex[i]); }
      return lab[i];
    };
    for (const i of [0, w - 1, n - w, n - 1]) {
      const p = lch(tile(i));
      if (p.L < 0.595 || p.C < 0.07) return null;
    }
    if (muddy(tile(((h >> 1) * w) + (w >> 1)))) return null; // il centro è il primo a infangarsi
    let minC = 1, minAdj = 9, minAll = 9;
    for (let i = 0; i < n; i++) {
      const c = tile(i), x = i % w, y = (i / w) | 0;
      if (muddy(c)) return null;
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) minC = Math.min(minC, lch(c).C);
      if (x > 0) minAdj = Math.min(minAdj, dist(c, lab[i - 1]));
      if (y > 0) minAdj = Math.min(minAdj, dist(c, lab[i - w]));
      if (minAdj < L.adj) return null;
    }
    if (minC < 0.06) return null;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) minAll = Math.min(minAll, dist(lab[i], lab[j]));
    }
    if (minAll < L.all) return null;
    const r4 = v => Math.round(v * 10000) / 10000;
    return { hex, lab, misure: { cromaMin: r4(minC), vicineMin: r4(minAdj), tutteMin: r4(minAll) } };
  }

  // ---------- tessere ferme ----------
  // Sempre i 4 angoli, più un motivo per livello:
  //  facile: tutto il bordo tranne 2 tessere (mai angoli, mai vicine fra loro)
  //  medio: bordo alterno, a scacchiera lungo il perimetro
  //  difficile: solo gli angoli e 4 tessere interne sparse (distanti almeno 2 caselle fra loro)
  function fixedPattern(w, h, motivo, r) {
    const n = w * h, f = new Array(n).fill(0);
    const isBorder = i => { const x = i % w, y = (i / w) | 0; return x === 0 || y === 0 || x === w - 1 || y === h - 1; };
    const isCorner = i => { const x = i % w, y = (i / w) | 0; return (x === 0 || x === w - 1) && (y === 0 || y === h - 1); };
    const cheb = (i, j) => Math.max(Math.abs(i % w - j % w), Math.abs(((i / w) | 0) - ((j / w) | 0)));
    for (let i = 0; i < n; i++) if (isCorner(i)) f[i] = 1;
    if (motivo === 'bordo') {
      const lati = [];
      for (let i = 0; i < n; i++) if (isBorder(i)) { f[i] = 1; if (!isCorner(i)) lati.push(i); }
      shuffle(lati, r);
      const via = [];
      for (const i of lati) {
        if (via.length === 2) break;
        if (via.some(j => cheb(i, j) < 2)) continue;
        f[i] = 0; via.push(i);
      }
    } else if (motivo === 'alterno') {
      for (let i = 0; i < n; i++) if (isBorder(i) && ((i % w) + ((i / w) | 0)) % 2 === 0) f[i] = 1;
    } else {
      const dentro = [];
      for (let i = 0; i < n; i++) if (!isBorder(i)) dentro.push(i);
      shuffle(dentro, r);
      const extra = [];
      for (const i of dentro) {
        if (extra.length === 4) break;
        if (extra.some(j => cheb(i, j) < 2)) continue;
        f[i] = 1; extra.push(i);
      }
    }
    return f;
  }

  // ---------- permutazioni ----------
  // Cicli della disposizione (le caselle già giuste contano come cicli di 1).
  function cycles(arr) {
    const seen = new Uint8Array(arr.length);
    let c = 0;
    for (let i = 0; i < arr.length; i++) {
      if (seen[i]) continue;
      c++;
      for (let j = i; !seen[j]; j = arr[j]) seen[j] = 1;
    }
    return c;
  }
  // Scambi minimi per mettere a posto tutto: caselle meno cicli.
  function minSwaps(arr) { return arr.length - cycles(arr); }
  function isSolved(P, arr) {
    const a = arr || P.start;
    for (let i = 0; i < a.length; i++) if (a[i] !== i) return false;
    return true;
  }
  // Tessere libere al posto giusto.
  function correctFree(P, arr) {
    let k = 0;
    for (const p of P.free) if (arr[p] === p) k++;
    return k;
  }
  function swap(arr, i, j) { const t = arr[i]; arr[i] = arr[j]; arr[j] = t; return arr; }

  // Mescola solo le tessere libere: nessuna parte al suo posto (scompiglio completo)
  // e servono almeno il 60% di scambi rispetto alle libere, così il livello resta pieno.
  function scramble(n, free, r) {
    const need = Math.ceil(free.length * 0.6);
    for (let attempt = 0; attempt < 2000; attempt++) {
      const ids = shuffle(free.slice(), r);
      if (ids.some((id, k) => id === free[k])) continue;
      const start = Array.from({ length: n }, (_, i) => i);
      free.forEach((p, k) => { start[p] = ids[k]; });
      const par = minSwaps(start);
      if (par >= need) return { start, par };
    }
    throw new Error('Sfumatura: mescolamento non riuscito');
  }

  // ---------- generatore ----------
  // generate(seme, livello) → {
  //   w, h, colors:[hex per casella], deep:[hex del rilievo], dot:[hex del puntino],
  //   lab:[[L,a,b]], corners:[4 × [L,a,b]], fixed:[0/1 per casella], free:[caselle libere],
  //   start:[id per casella], par (scambi minimi), misure:{cromaMin, vicineMin, tutteMin}
  // }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const w = L.w, h = L.h, n = w * h;
    const r = rng('sfumatura|' + levelName + '|' + seed);

    let corners = null, grid = null, misure = null;
    // La tinta di base resta la stessa per un po' di tentativi: così le tinte difficili
    // (arancio, giallo) escono quanto le altre invece di essere scartate più spesso.
    let h0 = 0;
    for (let attempt = 0; attempt < 1200 && !grid; attempt++) {
      if (attempt % 40 === 0) h0 = r() * 360;
      const c = pickCorners(r, h0 + (r() * 2 - 1) * 15);
      const g = buildGrid(c, w, h, L);
      if (g) { corners = c; grid = g; misure = g.misure; }
    }
    if (!grid) throw new Error('Sfumatura: nessuna sfumatura valida per ' + seed + ' (' + levelName + ')');

    const fixed = fixedPattern(w, h, L.motivo, r);
    const free = [];
    for (let i = 0; i < n; i++) if (!fixed[i]) free.push(i);
    const { start, par } = scramble(n, free, r);
    const r6 = v => Math.round(v * 1e6) / 1e6;

    return {
      seed: String(seed), level: levelName,
      w, h,
      colors: grid.hex,
      deep: grid.lab.map(deepOf),
      dot: grid.lab.map(dotOf),
      lab: grid.lab.map(c => c.map(r6)),
      corners,
      fixed,
      free,
      start,
      par,
      misure,
    };
  }

  const api = {
    LEVELS,
    rng, hashString, shuffle, dayNumber,
    rgbToLab, labToRgb, hexToRgb, rgbToHex, hexToLab, labToHex, lch, fromLch, inGamut, fitGamut, dist,
    mix, colorAt, deepOf, dotOf, muddy,
    cycles, minSwaps, isSolved, correctFree, swap,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sfumatura = api;
})(typeof window !== 'undefined' ? window : globalThis);
