// In fila — motore della sfida di velocità (prototipo, solo logica, niente interfaccia)
// Regola: i numeri da 1 a 25 (facile da 1 a 16) sono sparsi in una griglia 5×5; toccali in ordine
// il più in fretta possibile. Ogni tocco sbagliato aggiunge una penalità (1 secondo),
// così toccare a caso non conviene mai.
// Punteggio: il tempo in secondi con un decimale (più basso è meglio), penalità comprese.
//
// Convenzioni:
//  - la griglia è n×n, celle[k] = il numero scritto nella casella k (indice i*n + j), 0 = casella vuota
//    (nel facile 16 numeri stanno sparsi nelle 25 caselle e 9 restano vuote)
//  - nel livello difficile ogni numero ha una sua grandezza e una piccola rotazione (stili[k])
//
// Uso nel browser: <script src="infila.js"></script> → oggetto globale `Infila`.
// Uso in Node: const Infila = require('./infila.js').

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
  function shuffle(arr, r) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Livelli: lato della griglia, quanti numeri, penalità per errore (ms), numeri storti e di misure diverse,
  // soglia della tessera d'oro (secondi, penalità comprese).
  const LEVELS = {
    facile: { n: 5, tot: 16, penale: 1000, storti: false, oro: 10.5 },
    medio: { n: 5, tot: 25, penale: 1000, storti: false, oro: 20 },
    difficile: { n: 5, tot: 25, penale: 1000, storti: true, oro: 24 },
  };

  // Una disposizione è buona se i numeri vicini in ordine non stanno quasi tutti attaccati:
  // al massimo un terzo delle coppie (k, k+1) in caselle confinanti (anche in diagonale).
  function buona(celle, n, tot) {
    const pos = [];
    celle.forEach((v, k) => { if (v) pos[v] = k; });
    let vicine = 0;
    for (let v = 1; v < tot; v++) {
      const a = pos[v], b = pos[v + 1];
      if (Math.abs(((a / n) | 0) - ((b / n) | 0)) <= 1 && Math.abs((a % n) - (b % n)) <= 1) vicine++;
    }
    return vicine <= Math.floor((tot - 1) / 3);
  }

  // ---------- punteggio ----------
  // Tempo finale in decimi di secondo: tempo di gioco + penalità, arrotondato al decimo.
  function decimi(P, ms, errori) { return Math.round((ms + errori * P.penale) / 100); }
  // '14,3 s'
  function formato(dec) { return (Math.floor(dec / 10)) + ',' + (dec % 10) + ' s'; }
  // punteggio(P, ms, errori) → { decimi, secondi, testo, oro }
  function punteggio(P, ms, errori) {
    const d = decimi(P, ms, errori || 0);
    return { decimi: d, secondi: d / 10, testo: formato(d), oro: d <= Math.round(P.oro * 10) };
  }

  // ---------- generatore ----------
  // generate(seme, livello) → { n, tot, celle:[numeri], pos:[casella del numero v], stili:[{ s, r }], penale, oro }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('infila|' + levelName + '|' + seed);
    const n = L.n;
    let celle = null;
    for (let t = 0; t < 200 && !celle; t++) {
      // i numeri da 1 a tot e, se avanzano caselle, degli zeri (caselle vuote), tutti mescolati
      const c = shuffle([...Array(n * n).keys()].map(v => v < L.tot ? v + 1 : 0), r);
      if (buona(c, n, L.tot)) celle = c;
    }
    if (!celle) throw new Error('In fila: disposizione non trovata per ' + seed);
    const pos = [];
    celle.forEach((v, k) => { if (v) pos[v] = k; });
    // grandezza (frazione della normale) e rotazione in gradi: tutte uguali tranne nel difficile
    const stili = celle.map(v => v && L.storti
      ? { s: Math.round((0.72 + r() * 0.5) * 100) / 100, r: Math.round(r() * 50 - 25) }
      : { s: 1, r: 0 });
    return {
      seed: String(seed), level: levelName,
      n, tot: L.tot, celle, pos, stili,
      penale: L.penale, oro: L.oro,
    };
  }

  const api = {
    LEVELS,
    rng, hashString, shuffle,
    decimi, formato, punteggio,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Infila = api;
})(typeof window !== 'undefined' ? window : globalThis);
