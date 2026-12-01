// Tinta — motore della sfida del colore (prototipo, solo logica, niente interfaccia)
// Regola: un colore del giorno riempie la tavola per pochi secondi, poi sparisce;
// il giocatore lo ricrea a memoria con tre cursori (tinta, saturazione, luce) e tocca «Fatto».
// Punteggio: somiglianza in % calcolata con la distanza percettiva CIEDE2000 (ΔE00)
// e una curva morbida, 100 / (1 + (ΔE/d50)²). Nel livello medio (d50 = 16):
// ΔE00 1 ≈ 100%, 2 ≈ 98%, 5 ≈ 91%, 10 ≈ 72%, 20 ≈ 39%, 40 ≈ 14% (un colore a caso sta intorno al 13%).
//
// Convenzioni:
//  - i colori del gioco sono in HSL come i cursori: { h: 0–360, s: 0–100, l: 0–100 }
//  - il colore del giorno e la posizione di partenza dei cursori vengono dal seme (la data 'AAAA-MM-GG')
//
// Uso nel browser: <script src="tinta.js"></script> → oggetto globale `Tinta`.
// Uso in Node: const Tinta = require('./tinta.js').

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

  // Livelli: quanto resta in vista il colore (ms), da dove si pesca (saturazione e luce),
  // la tolleranza della curva (d50 = il ΔE00 che vale 50%) e la soglia della tessera d'oro (%).
  // Facile: colori vivaci e 3 secondi. Difficile: anche colori spenti, scuri o pallidi, 1,5 secondi.
  const LEVELS = {
    facile: { mostra: 3000, s: [58, 92], l: [38, 62], d50: 18, oro: 95 },
    medio: { mostra: 2000, s: [38, 88], l: [30, 70], d50: 16, oro: 91 },
    difficile: { mostra: 1500, s: [20, 80], l: [24, 78], d50: 15, oro: 88 },
  };
  const ESPONENTE = 2; // pendenza della curva della somiglianza

  // ---------- colori ----------
  // HSL (gradi, %, %) → sRGB 0–1
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
    const a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return [f(0), f(8), f(4)];
  }
  const hex2 = v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  function rgbToHex(rgb) { return '#' + rgb.map(hex2).join('').toUpperCase(); }
  function hslToHex(c) { return rgbToHex(hslToRgb(c.h, c.s, c.l)); }
  // stringa CSS (per i cursori e le anteprime)
  function css(c) { return 'hsl(' + (+c.h.toFixed(1)) + ' ' + (+c.s.toFixed(1)) + '% ' + (+c.l.toFixed(1)) + '%)'; }

  const lin = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  // sRGB 0–1 → CIELAB (illuminante D65)
  function rgbToLab(rgb) {
    const r = lin(rgb[0]), g = lin(rgb[1]), b = lin(rgb[2]);
    const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
    const Y = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b);
    const Z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
    const e = 216 / 24389, k = 24389 / 27;
    const f = t => t > e ? Math.cbrt(t) : (k * t + 16) / 116;
    const fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  function hslToLab(c) { return rgbToLab(hslToRgb(c.h, c.s, c.l)); }
  // Luminanza relativa (per scegliere testo chiaro o scuro sopra un colore)
  function luminanza(c) { const rgb = hslToRgb(c.h, c.s, c.l); return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]); }

  // Distanza CIEDE2000 tra due colori Lab (Sharma, Wu, Dalal 2005)
  function ciede2000(p, q) {
    const [L1, a1, b1] = p, [L2, a2, b2] = q;
    const RAD = Math.PI / 180, P7 = Math.pow(25, 7);
    const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
    const G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + P7)));
    const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
    const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
    const hue = (b, a) => (a === 0 && b === 0) ? 0 : (Math.atan2(b, a) / RAD + 360) % 360;
    const h1p = hue(b1, a1p), h2p = hue(b2, a2p);
    const dLp = L2 - L1, dCp = C2p - C1p;
    let dhp = 0;
    if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * RAD / 2);
    const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
    let hbp;
    if (C1p * C2p === 0) hbp = h1p + h2p;
    else if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbp = (h1p + h2p + 360) / 2;
    else hbp = (h1p + h2p - 360) / 2;
    const T = 1 - 0.17 * Math.cos((hbp - 30) * RAD) + 0.24 * Math.cos(2 * hbp * RAD) +
      0.32 * Math.cos((3 * hbp + 6) * RAD) - 0.20 * Math.cos((4 * hbp - 63) * RAD);
    const dTh = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
    const Rc = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + P7));
    const Sl = 1 + 0.015 * Math.pow(Lbp - 50, 2) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
    const Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
    const Rt = -Math.sin(2 * dTh * RAD) * Rc;
    const l = dLp / Sl, c = dCp / Sc, h = dHp / Sh;
    return Math.sqrt(l * l + c * c + h * h + Rt * c * h);
  }
  function deltaE(c1, c2) { return ciede2000(hslToLab(c1), hslToLab(c2)); }

  // Somiglianza in % da una distanza ΔE00: 100 / (1 + (ΔE/d50)²), arrotondata all'intero.
  function somiglianza(dE, d50) {
    const v = 100 / (1 + Math.pow(Math.max(0, dE) / (d50 || 16), ESPONENTE));
    return Math.max(0, Math.min(100, Math.round(v)));
  }

  // ---------- consiglio: che cosa era diverso ----------
  const FAMIGLIE = [
    [15, 'al rosso'], [45, 'all’arancio'], [68, 'al giallo'], [160, 'al verde'],
    [200, 'all’azzurro'], [250, 'al blu'], [290, 'al viola'], [335, 'al rosa'], [361, 'al rosso'],
  ];
  function famiglia(h) { h = ((h % 360) + 360) % 360; for (const [lim, n] of FAMIGLIE) if (h < lim) return n; return 'al rosso'; }
  // Restituisce una frase breve sulla differenza più evidente, pensata nei termini dei cursori:
  // si sposta un cursore alla volta (tinta, saturazione, luce) e si guarda quale pesa di più in ΔE00.
  function consiglio(target, guess) {
    const A = hslToLab(target);
    if (ciede2000(A, hslToLab(guess)) < 3) return 'Praticamente identico.';
    let dh = guess.h - target.h; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
    const parte = c => ciede2000(A, hslToLab(c));
    const pesi = [
      { k: 'luce', v: parte({ h: target.h, s: target.s, l: guess.l }) },
      { k: 'sat', v: parte({ h: target.h, s: guess.s, l: target.l }) },
      { k: 'tinta', v: parte({ h: guess.h, s: target.s, l: target.l }) },
    ].sort((x, y) => y.v - x.v);
    const quanto = pesi[0].v > 15 ? 'molto ' : (pesi[0].v > 6 ? '' : 'un po’ ');
    if (pesi[0].k === 'luce') return 'Il tuo era ' + quanto + (guess.l > target.l ? 'più chiaro.' : 'più scuro.');
    if (pesi[0].k === 'sat') return 'Il tuo era ' + quanto + (guess.s > target.s ? 'più acceso.' : 'più spento.');
    // tinta molto lontana: si dice dove stava la tua; altrimenti verso quale famiglia vicina era spostata
    if (Math.abs(dh) > 50) return 'Il tuo tirava ' + famiglia(guess.h) + '.';
    const mia = famiglia(target.h);
    let h = target.h, f = mia;
    for (let k = 0; k < 72 && f === mia; k++) { h += Math.sign(dh) * 5; f = famiglia(h); }
    return 'Il tuo tirava ' + quanto + 'più ' + f + '.';
  }

  // ---------- punteggio ----------
  // punteggio(P, guess) → { pct, dE, oro, consiglio }
  function punteggio(P, guess) {
    const dE = deltaE(P.target, guess);
    const pct = somiglianza(dE, P.d50);
    return { pct, dE: Math.round(dE * 10) / 10, oro: pct >= P.oro, consiglio: consiglio(P.target, guess) };
  }

  // ---------- generatore ----------
  // generate(seme, livello) → { target:{h,s,l}, start:{h,s,l}, hex, mostra, d50, oro }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('tinta|' + levelName + '|' + seed);
    const pick = (a, b) => a + r() * (b - a);
    const target = { h: Math.floor(r() * 360), s: Math.round(pick(L.s[0], L.s[1])), l: Math.round(pick(L.l[0], L.l[1])) };
    // i cursori partono lontani dalla tinta giusta (dall'altra parte del cerchio) e a metà per il resto
    const start = { h: Math.round((target.h + 140 + r() * 80) % 360), s: 50, l: 50 };
    return {
      seed: String(seed), level: levelName,
      target, start,
      hex: hslToHex(target),
      mostra: L.mostra, d50: L.d50, oro: L.oro,
    };
  }

  const api = {
    LEVELS, ESPONENTE,
    rng, hashString,
    hslToRgb, rgbToHex, hslToHex, css, rgbToLab, hslToLab, luminanza,
    ciede2000, deltaE, somiglianza, consiglio, punteggio,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tinta = api;
})(typeof window !== 'undefined' ? window : globalThis);
