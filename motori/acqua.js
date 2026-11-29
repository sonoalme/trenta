// Acqua — motore del rompicapo dei tubi (prototipo, solo logica, niente interfaccia)
// Regola: ruota i pezzi di tubo finché l'acqua che parte dalla sorgente arriva a tutti i vasi,
// senza perdite (nessun tubo aperto verso il bordo o verso un vicino che non risponde).
//
// Convenzioni:
//  - la griglia è n×n, la casella (i, j) ha indice i*n + j (i = riga dall'alto, j = colonna da sinistra)
//  - ogni pezzo è una maschera di bit delle sue uscite: N=1, E=2, S=4, O(vest)=8
//  - tipi: fine (1 uscita: i vasi e a volte la sorgente), dritto, curva, ti (3 uscite), croce (4)
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il puzzle del giorno è uguale per tutti
//
// Uso nel browser: <script src="acqua.js"></script> → oggetto globale `Acqua`.
// Uso in Node: const Acqua = require('./acqua.js').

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

  // ---------- direzioni ----------
  const N = 1, E = 2, S = 4, W = 8;
  const DIRS = [
    { bit: N, di: -1, dj: 0, opp: S },
    { bit: E, di: 0, dj: 1, opp: W },
    { bit: S, di: 1, dj: 0, opp: N },
    { bit: W, di: 0, dj: -1, opp: E },
  ];

  // Livelli: lato della griglia, quanti vasi sono accettabili e quanto il generatore
  // preferisce allungare l'ultimo ramo (vicino a 1 = corridoi lunghi, vicino a 0 = tanti rametti).
  const LEVELS = {
    facile: { n: 5, pots: [4, 7], grow: 0.75 },
    medio: { n: 6, pots: [5, 9], grow: 0.78 },
    difficile: { n: 7, pots: [7, 12], grow: 0.8 },
  };

  // ---------- pezzi ----------
  // Rotazione di un quarto di giro in senso orario: N→E, E→S, S→O, O→N.
  function rotate(mask) { return ((mask << 1) | (mask >> 3)) & 15; }
  function rotateBy(mask, k) {
    k = ((k % 4) + 4) % 4;
    for (let t = 0; t < k; t++) mask = rotate(mask);
    return mask;
  }
  function bitCount(m) { return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1); }

  // Quante posizioni diverse può avere un pezzo: dritto 2, croce 1 (e casella vuota 1), gli altri 4.
  function orientations(mask) {
    if (mask === 0 || mask === 15) return 1;
    if (mask === 5 || mask === 10) return 2;
    return 4;
  }

  // Tipo del pezzo e quanti quarti di giro (orari) servono per arrivarci dalla forma di base.
  // Forme di base (utili all'interfaccia per disegnare il pezzo e ruotarlo):
  //   fine = N (1), dritto = N+S (5), curva = N+E (3), ti = N+E+S (7), croce = 15
  const BASE = { fine: 1, dritto: 5, curva: 3, ti: 7, croce: 15 };
  function tipo(mask) {
    const c = bitCount(mask);
    let nome;
    if (c === 0) return { nome: 'vuoto', rot: 0 };
    if (c === 1) nome = 'fine';
    else if (c === 2) nome = (mask === 5 || mask === 10) ? 'dritto' : 'curva';
    else if (c === 3) nome = 'ti';
    else nome = 'croce';
    let m = BASE[nome];
    for (let k = 0; k < 4; k++) {
      if (m === mask) return { nome, rot: k };
      m = rotate(m);
    }
    return { nome, rot: 0 };
  }

  // ---------- controllo ----------
  function idxSource(source, n) {
    if (typeof source === 'number') return source;
    return source.i * n + source.j;
  }

  // Distanza (in caselle) dalla sorgente di ogni casella raggiunta dall'acqua, -1 se asciutta.
  // L'acqua passa da una casella alla vicina solo se il tubo combacia da tutte e due le parti.
  // Utile all'interfaccia per far scorrere l'acqua a ondate nel finale.
  function depths(masks, n, source) {
    const total = n * n;
    const dist = new Array(total).fill(-1);
    const s = idxSource(source, n);
    dist[s] = 0;
    const queue = [s];
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q];
      const ci = (c / n) | 0, cj = c % n;
      const m = masks[c];
      for (const d of DIRS) {
        if (!(m & d.bit)) continue;
        const ni = ci + d.di, nj = cj + d.dj;
        if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
        const nb = ni * n + nj;
        if (dist[nb] !== -1 || !(masks[nb] & d.opp)) continue;
        dist[nb] = dist[c] + 1;
        queue.push(nb);
      }
    }
    return dist;
  }

  // Caselle raggiunte dall'acqua, in ordine di arrivo (la sorgente per prima).
  function reach(masks, n, source) {
    const total = n * n;
    const out = [];
    const s = idxSource(source, n);
    const seen = new Uint8Array(total);
    seen[s] = 1;
    out.push(s);
    for (let q = 0; q < out.length; q++) {
      const c = out[q];
      const ci = (c / n) | 0, cj = c % n;
      const m = masks[c];
      for (const d of DIRS) {
        if (!(m & d.bit)) continue;
        const ni = ci + d.di, nj = cj + d.dj;
        if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
        const nb = ni * n + nj;
        if (seen[nb] || !(masks[nb] & d.opp)) continue;
        seen[nb] = 1;
        out.push(nb);
      }
    }
    return out;
  }

  // Elenco delle perdite: ogni uscita che punta al bordo o a un vicino che non risponde.
  // Ogni voce è { cell, dir } con dir = bit dell'uscita aperta.
  function leakList(masks, n) {
    const out = [];
    for (let c = 0; c < n * n; c++) {
      const ci = (c / n) | 0, cj = c % n;
      const m = masks[c];
      for (const d of DIRS) {
        if (!(m & d.bit)) continue;
        const ni = ci + d.di, nj = cj + d.dj;
        if (ni < 0 || nj < 0 || ni >= n || nj >= n || !(masks[ni * n + nj] & d.opp)) {
          out.push({ cell: c, dir: d.bit });
        }
      }
    }
    return out;
  }
  // Numero di perdite.
  function leaks(masks, n) { return leakList(masks, n).length; }

  // Risolto: l'acqua arriva in ogni casella e non c'è nessuna perdita.
  // Accetta qualsiasi configurazione valida, anche diversa da quella generata.
  function isSolved(masks, n, source) {
    return reach(masks, n, source).length === n * n && leaks(masks, n) === 0;
  }

  // ---------- generatore ----------
  // Albero ricoprente casuale con il metodo dell'«albero che cresce»: a ogni passo si allunga
  // l'ultimo ramo aggiunto (con probabilità grow) oppure un ramo a caso. Nessuna casella supera
  // le 3 uscite, così non nascono mai incroci. Se resta una casella irraggiungibile si riprova.
  function spanningTree(n, src, r, grow) {
    const total = n * n;
    const masks = new Array(total).fill(0);
    const inTree = new Uint8Array(total);
    const deg = new Uint8Array(total);
    const active = [src];
    inTree[src] = 1;
    let count = 1;
    while (active.length) {
      const ai = r() < grow ? active.length - 1 : Math.floor(r() * active.length);
      const c = active[ai];
      if (deg[c] >= 3) { active.splice(ai, 1); continue; }
      const ci = (c / n) | 0, cj = c % n;
      const opts = [];
      for (const d of DIRS) {
        const ni = ci + d.di, nj = cj + d.dj;
        if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
        const nb = ni * n + nj;
        if (!inTree[nb]) opts.push([d, nb]);
      }
      if (!opts.length) { active.splice(ai, 1); continue; }
      const [d, nb] = opts[Math.floor(r() * opts.length)];
      masks[c] |= d.bit;
      masks[nb] |= d.opp;
      deg[c]++; deg[nb]++;
      inTree[nb] = 1;
      count++;
      active.push(nb);
    }
    return count === total ? masks : null;
  }

  // Controlla che l'albero sia piacevole: numero di vasi nell'intervallo del livello,
  // sorgente con almeno due uscite, e non troppi rametti morti cortissimi
  // (vasi attaccati direttamente a un ti, che rendono il disegno spezzettato).
  function goodTree(masks, n, src, L) {
    const total = n * n;
    const pots = [];
    let stubs = 0, tees = 0;
    for (let c = 0; c < total; c++) {
      const k = bitCount(masks[c]);
      if (k === 3) tees++;
      if (k === 1 && c !== src) {
        pots.push(c);
        // il vicino a cui è attaccato il vaso
        const ci = (c / n) | 0, cj = c % n;
        for (const d of DIRS) {
          if (masks[c] & d.bit) {
            const nb = (ci + d.di) * n + (cj + d.dj);
            if (bitCount(masks[nb]) === 3) stubs++;
          }
        }
      }
    }
    if (pots.length < L.pots[0] || pots.length > L.pots[1]) return null;
    if (bitCount(masks[src]) < 2) return null;          // la sorgente apre almeno due strade
    if (stubs > Math.ceil(pots.length / 2)) return null; // non troppi vasi «appiccicati» a un ti
    return pots;
  }

  // Mescola ruotando ogni pezzo di un numero casuale di quarti di giro.
  // Almeno il 60% dei pezzi che possono cambiare deve finire storto, e il risultato non deve essere risolto.
  function scramble(solved, n, source, r) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const start = solved.map(m => {
        const o = orientations(m);
        if (o === 1) return m;
        if (o === 2) return r() < 0.75 ? rotate(m) : m;
        return r() < 0.85 ? rotateBy(m, 1 + Math.floor(r() * 3)) : m;
      });
      let changeable = 0, wrong = 0;
      for (let c = 0; c < solved.length; c++) {
        if (orientations(solved[c]) > 1) {
          changeable++;
          if (start[c] !== solved[c]) wrong++;
        }
      }
      if (wrong >= 0.6 * changeable && !isSolved(start, n, source)) return start;
    }
    throw new Error('Acqua: mescolamento non riuscito');
  }

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // generate(seme, livello) → { n, source:{i,j}, solved:[maschere], start:[maschere], pots:[indici] }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const n = L.n;
    const r = rng('acqua|' + levelName + '|' + seed);
    // sorgente al centro (per n pari, una delle quattro caselle centrali)
    let si, sj;
    if (n % 2 === 1) { si = (n - 1) / 2; sj = (n - 1) / 2; }
    else { si = n / 2 - (r() < 0.5 ? 1 : 0); sj = n / 2 - (r() < 0.5 ? 1 : 0); }
    const src = si * n + sj;

    let solved = null, pots = null;
    for (let attempt = 0; attempt < 500 && !pots; attempt++) {
      const t = spanningTree(n, src, r, L.grow);
      if (!t) continue;
      const p = goodTree(t, n, src, L);
      if (p) { solved = t; pots = p; }
    }
    if (!pots) throw new Error('Acqua: albero non trovato per ' + seed);
    const start = scramble(solved, n, src, r);
    return {
      seed: String(seed), level: levelName,
      n,
      source: { i: si, j: sj },
      solved,
      start,
      pots,
    };
  }

  const api = {
    N, E, S, W, LEVELS,
    rng, hashString, shuffle, dayNumber,
    rotate, rotateBy, orientations, tipo,
    reach, depths, leaks, leakList, isSolved,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Acqua = api;
})(typeof window !== 'undefined' ? window : globalThis);
