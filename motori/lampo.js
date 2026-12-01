// Lampo — motore della sfida di memoria (prototipo, solo logica, niente interfaccia)
// Regola: in una griglia alcune caselle si accendono per un attimo, poi si spengono;
// il giocatore le tocca a memoria. Si parte da 3 caselle e a ogni giro riuscito se ne aggiunge una.
// Un tocco sbagliato è un errore: il giro finisce e si ripete con le stesse caselle in numero,
// ma in posti nuovi. Al terzo errore la sfida finisce.
// Punteggio: il numero di caselle del giro più lungo ricordato per intero (0 se nessuno).
//
// Convenzioni:
//  - la griglia è n×n, la casella (i, j) ha indice i*n + j
//  - schemi[c][e] = le caselle accese nel giro da c caselle tentato dopo e errori (e = 0, 1, 2),
//    così chi sbaglia rivede un giro nuovo ma uguale per tutti quelli che hanno sbagliato lo stesso numero di volte
//
// Uso nel browser: <script src="lampo.js"></script> → oggetto globale `Lampo`.
// Uso in Node: const Lampo = require('./lampo.js').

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

  // Livelli: lato della griglia, quanto restano accese le caselle (ms), primo giro, giro massimo
  // (chi lo completa ha finito: oltre, ricordare le caselle spente diventerebbe più facile) e soglia d'oro.
  const LEVELS = {
    facile: { n: 4, acceso: 1300, primo: 3, max: 10, oro: 9 },
    medio: { n: 4, acceso: 1000, primo: 3, max: 10, oro: 8 },
    difficile: { n: 5, acceso: 1000, primo: 3, max: 14, oro: 8 },
  };
  const ERRORI = 3;

  // Uno schema è buono se non sta tutto su una riga o su una colonna (sarebbe troppo facile da ricordare)
  // e, per gli schemi piccoli, se non è un blocco compatto 2×2.
  function buono(cells, n) {
    const righe = new Set(cells.map(c => (c / n) | 0)), col = new Set(cells.map(c => c % n));
    if (righe.size === 1 || col.size === 1) return false;
    if (cells.length === 4 && righe.size === 2 && col.size === 2) return false;
    return true;
  }
  function schema(n, c, r) {
    for (let t = 0; t < 100; t++) {
      const cells = shuffle([...Array(n * n).keys()], r).slice(0, c).sort((a, b) => a - b);
      if (buono(cells, n)) return cells;
    }
    return shuffle([...Array(n * n).keys()], r).slice(0, c).sort((a, b) => a - b);
  }

  // ---------- punteggio ----------
  // Lo stato di una partita: si fa avanzare con esito(stato, riuscito).
  function nuovoStato(P) { return { c: P.primo, errori: 0, migliore: 0, finita: false }; }
  // Le caselle del giro in corso
  function giro(P, st) { return P.schemi[st.c][Math.min(st.errori, ERRORI - 1)]; }
  // Avanza lo stato dopo un giro: riuscito → una casella in più; sbagliato → un errore.
  function esito(P, st, riuscito) {
    const s = { c: st.c, errori: st.errori, migliore: st.migliore, finita: st.finita };
    if (s.finita) return s;
    if (riuscito) {
      s.migliore = s.c;
      if (s.c >= P.max) s.finita = true; else s.c++;
    } else {
      s.errori++;
      if (s.errori >= ERRORI) s.finita = true;
    }
    return s;
  }
  // punteggio(P, migliore) → { caselle, oro }
  function punteggio(P, migliore) { return { caselle: migliore, oro: migliore >= P.oro }; }

  // ---------- generatore ----------
  // generate(seme, livello) → { n, acceso, primo, max, errori, schemi:{ c: [[...], [...], [...]] }, oro }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('lampo|' + levelName + '|' + seed);
    const schemi = {};
    for (let c = L.primo; c <= L.max; c++) {
      schemi[c] = [];
      // tre schemi diversi tra loro (uno per ogni possibile ripetizione del giro)
      for (let e = 0; e < ERRORI; e++) {
        let s = schema(L.n, c, r);
        for (let t = 0; t < 50 && schemi[c].some(x => x.join() === s.join()); t++) s = schema(L.n, c, r);
        schemi[c].push(s);
      }
    }
    return {
      seed: String(seed), level: levelName,
      n: L.n, acceso: L.acceso, primo: L.primo, max: L.max, errori: ERRORI,
      schemi, oro: L.oro,
    };
  }

  const api = {
    LEVELS, ERRORI,
    rng, hashString, shuffle,
    nuovoStato, giro, esito, punteggio,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Lampo = api;
})(typeof window !== 'undefined' ? window : globalThis);
