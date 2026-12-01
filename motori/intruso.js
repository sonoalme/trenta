// Intruso — motore della sfida dell'occhio (prototipo, solo logica, niente interfaccia)
// Regola: una griglia di tessere tutte dello stesso colore tranne una, appena diversa; toccala.
// Ogni tessera trovata ne porta una nuova, sempre più difficile (griglia più grande, differenza più piccola).
// Si gioca per 30 secondi; toccare la tessera sbagliata è un errore e toglie 3 secondi.
// Punteggio: quante tessere trovate.
//
// I colori stanno nella famiglia del colore del gioco: l'interfaccia legge --g (il colore del gioco)
// e chiede al motore i colori di ogni giro con colori(rgb, giro). La tessera diversa ha la stessa tinta
// e differisce solo per luce (più chiara o più scura) o saturazione (più spenta o più accesa),
// di una distanza precisa in OKLab (d: 0,12 = evidente, 0,015 = appena percettibile).
//
// Uso nel browser: <script src="intruso.js"></script> → oggetto globale `Intruso`.
// Uso in Node: const Intruso = require('./intruso.js').

(function (root) {
  'use strict';

  // ---------- numeri casuali da un seme (uguali agli altri giochi) ----------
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

  // Livelli: durata e penalità (ms), lati della griglia giro per giro (poi resta l'ultimo),
  // differenza iniziale e minima in OKLab, quanto in fretta si stringe (q) e soglia d'oro.
  const LEVELS = {
    facile: { durata: 30000, penale: 3000, lati: [2, 2, 3, 3, 3, 4, 4, 4, 4, 5], d0: 0.15, dmin: 0.018, q: 0.85, oro: 27 },
    medio: { durata: 30000, penale: 3000, lati: [2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 5, 6], d0: 0.13, dmin: 0.011, q: 0.84, oro: 21 },
    difficile: { durata: 30000, penale: 3000, lati: [2, 3, 3, 4, 4, 5, 5, 5, 6], d0: 0.11, dmin: 0.008, q: 0.82, oro: 18 },
  };
  const GIRI = 90;              // più di quanti se ne possano fare in 30 secondi
  const TIPI = ['chiaro', 'scuro', 'spento', 'acceso'];
  const RIFERIMENTO = '#12B3A3'; // colore di prova (test e riserva se --g non si legge)

  // ---------- colori (OKLab di Björn Ottosson) ----------
  const lin = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const gam = c => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  function rgbToOklab(rgb) {
    const r = lin(rgb[0]), g = lin(rgb[1]), b = lin(rgb[2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
  }
  // OKLab → sRGB 0–1 (senza tagliare: può uscire dall'intervallo)
  function oklabToRgb(lab) {
    const [L, a, b] = lab;
    const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
    const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
    const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3);
    return [
      gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      gam(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
    ];
  }
  const dentro = rgb => rgb.every(v => v >= -0.0005 && v <= 1.0005 && !isNaN(v));
  const lch = (L, C, h) => [L, C * Math.cos(h), C * Math.sin(h)];
  // Colore OKLCH dentro lo spazio sRGB: se esce, la saturazione scende finché ci sta (stessa luce e tinta)
  function inGamma(L, C, h) {
    if (dentro(oklabToRgb(lch(L, C, h)))) return { L, C, h };
    let lo = 0, hi = C;
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (dentro(oklabToRgb(lch(L, mid, h)))) lo = mid; else hi = mid; }
    return { L, C: lo, h };
  }
  const hex2 = v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  function rgbToHex(rgb) { return '#' + rgb.map(hex2).join('').toUpperCase(); }
  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return null;
    let s = m[1]; if (s.length === 3) s = s.split('').map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16) / 255);
  }
  function distanza(hexA, hexB) {
    const A = rgbToOklab(hexToRgb(hexA)), B = rgbToOklab(hexToRgb(hexB));
    return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
  }

  // L'intrusa di un certo tipo a distanza p dalla base (stessa tinta h). null se uscirebbe dalla famiglia:
  // troppo chiara (quasi bianca), troppo scura, o così spenta da sembrare grigia.
  function variante(tipo, base, p, h) {
    if (tipo === 'chiaro') return base.L + p > 0.93 ? null : inGamma(base.L + p, base.C, h);
    if (tipo === 'scuro') return base.L - p < 0.25 ? null : inGamma(base.L - p, base.C, h);
    if (tipo === 'spento') return p > base.C * 0.55 ? null : inGamma(base.L, base.C - p, h);
    return inGamma(base.L, base.C + p, h);
  }
  const hexLch = (o, h) => rgbToHex(oklabToRgb(lch(o.L, o.C, h)));

  // I due colori di un giro: base (tutte le tessere) e diverso (l'intrusa), a partire dal colore del gioco.
  // rgb = [r, g, b] 0–1 oppure '#RRGGBB'. → { base:'#…', diverso:'#…', tipo, d (distanza vera in OKLab) }
  function colori(rgb, g) {
    if (typeof rgb === 'string') rgb = hexToRgb(rgb) || hexToRgb(RIFERIMENTO);
    const [L0, a0, b0] = rgbToOklab(rgb);
    const C0 = Math.hypot(a0, b0), h = Math.atan2(b0, a0);
    // la base resta nella famiglia: luce un po' spostata, saturazione tra l'85% e il 105%
    const base = inGamma(Math.max(0.42, Math.min(0.84, L0 + g.dl)), C0 * g.cs, h);
    const bh = hexLch(base, h), bLab = rgbToOklab(hexToRgb(bh));
    const d = g.d;
    const dist = hex => { const o = rgbToOklab(hexToRgb(hex)); return Math.hypot(o[0] - bLab[0], o[1] - bLab[1], o[2] - bLab[2]); };
    // in ordine di preferenza: il tipo del giro, poi gli altri, finché la distanza viene giusta
    const ordine = [g.tipo].concat(TIPI.filter(t => t !== g.tipo));
    let best = null;
    for (const tipo of ordine) {
      const o = variante(tipo, base, d, h);
      if (!o) continue;
      const dv = Math.hypot(o.L - base.L, o.C - base.C);
      const cand = { tipo, dv };
      if (!best || Math.abs(dv - d) < Math.abs(best.dv - d)) best = cand;
      if (dv >= d * 0.9) { best = cand; break; }
    }
    if (!best) best = { tipo: base.L > 0.6 ? 'scuro' : 'chiaro' };
    // ritocco fine: dopo l'arrotondamento a 8 bit si sceglie lo spostamento che dà la distanza più vicina a d
    let oh = null, err = Infinity;
    for (let k = 0; k <= 40; k++) {
      const o = variante(best.tipo, base, d * (0.6 + k * 0.025), h);
      if (!o) continue;
      const hx = hexLch(o, h);
      if (hx === bh) continue;
      const e = Math.abs(dist(hx) - d);
      if (e < err) { err = e; oh = hx; }
    }
    if (!oh) oh = hexLch({ L: Math.max(0.25, base.L - Math.max(d, 0.012)), C: base.C }, h);
    return { base: bh, diverso: oh, tipo: best.tipo, d: dist(oh) };
  }

  // ---------- punteggio ----------
  // punteggio(P, trovate) → { trovate, oro }
  function punteggio(P, trovate) { return { trovate, oro: trovate >= P.oro }; }
  // Differenza del giro k (in OKLab): scende da d0 verso dmin, sempre più piano
  function differenza(L, k) { return L.dmin + (L.d0 - L.dmin) * Math.pow(L.q, k); }

  // ---------- generatore ----------
  // generate(seme, livello) → { durata, penale, oro, giri:[{ n, odd, dl, cs, tipo, d }] }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('intruso|' + levelName + '|' + seed);
    const giri = [];
    let prima = '', seguite = 0;
    for (let k = 0; k < GIRI; k++) {
      const n = L.lati[Math.min(k, L.lati.length - 1)];
      // tipo di differenza: mai lo stesso tre volte di fila
      let tipo = TIPI[Math.floor(r() * TIPI.length)];
      if (tipo === prima && seguite >= 2) tipo = TIPI[(TIPI.indexOf(tipo) + 1 + Math.floor(r() * 3)) % 4];
      seguite = tipo === prima ? seguite + 1 : 1; prima = tipo;
      // l'intrusa non sta mai nello stesso posto del giro prima
      let odd = Math.floor(r() * n * n);
      if (k && giri[k - 1].n === n && giri[k - 1].odd === odd) odd = (odd + 1 + Math.floor(r() * (n * n - 1))) % (n * n);
      giri.push({
        n, odd,
        dl: Math.round((r() * 0.12 - 0.06) * 1000) / 1000,
        cs: Math.round((0.85 + r() * 0.2) * 1000) / 1000,
        tipo,
        d: Math.round(differenza(L, k) * 10000) / 10000,
      });
    }
    return {
      seed: String(seed), level: levelName,
      durata: L.durata, penale: L.penale, oro: L.oro,
      giri,
    };
  }

  const api = {
    LEVELS, TIPI, RIFERIMENTO,
    rng, hashString,
    rgbToOklab, oklabToRgb, rgbToHex, hexToRgb, distanza, colori,
    differenza, punteggio,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Intruso = api;
})(typeof window !== 'undefined' ? window : globalThis);
