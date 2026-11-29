// Ponti — motore del rompicapo delle isole (Hashiwokakero; prototipo, solo logica, niente interfaccia)
// Regola: collega le isole con ponti dritti, al massimo due tra due isole e senza incroci.
// Il numero dice quanti ponti partono dall'isola. Alla fine tutte le isole devono essere collegate.
//
// Convenzioni:
//  - la griglia è n×n; un'isola sta in una casella { i, j } (i = riga dall'alto, j = colonna da sinistra)
//  - due isole non sono mai attaccate (mai nella casella accanto, in orizzontale o in verticale)
//  - un «tratto» è la coppia di isole vicine sulla stessa riga o colonna, senza isole in mezzo:
//    edges[e] = { a, b, h } con a a sinistra o in alto e b a destra o in basso, h = true se orizzontale
//  - lo stato del giocatore è un array con un numero per tratto: 0, 1 o 2 ponti
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il puzzle del giorno è uguale per tutti
//
// Uso nel browser: <script src="ponti.js"></script> → oggetto globale `Ponti`.
// Uso in Node: const Ponti = require('./ponti.js').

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
  function pick(arr, r) { return arr[Math.floor(r() * arr.length)]; }

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // Direzioni nell'ordine N, E, S, O (lo stesso di P.nbr).
  const DIRS = [
    { di: -1, dj: 0 },
    { di: 0, dj: 1 },
    { di: 1, dj: 0 },
    { di: 0, dj: -1 },
  ];

  // Livelli: lato della griglia, quante isole, probabilità di un ponte doppio,
  // e probabilità di aggiungere un ponte in più tra due isole già vicine (crea giri chiusi).
  const LEVELS = {
    facile: { n: 7, isole: [8, 10], doppio: 0.35, extra: 0.25 },
    medio: { n: 8, isole: [12, 15], doppio: 0.4, extra: 0.3 },
    difficile: { n: 9, isole: [16, 20], doppio: 0.42, extra: 0.35 },
  };

  // ---------- geometria del puzzle ----------
  // Dalle isole ricava i tratti possibili, gli incroci tra tratti e i vicini di ogni isola.
  function layout(n, islands) {
    const at = new Int16Array(n * n).fill(-1);
    islands.forEach((s, id) => { at[s.i * n + s.j] = id; });
    const edges = [];
    const nbr = islands.map(() => [-1, -1, -1, -1]);
    islands.forEach((s, a) => {
      // a destra (E) e in basso (S): il primo vicino su quella riga o colonna
      for (const d of [1, 2]) {
        const { di, dj } = DIRS[d];
        let i = s.i + di, j = s.j + dj;
        while (i >= 0 && j >= 0 && i < n && j < n && at[i * n + j] < 0) { i += di; j += dj; }
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const b = at[i * n + j];
        const e = edges.length;
        edges.push({ a, b, h: d === 1 });
        nbr[a][d] = e;
        nbr[b][(d + 2) % 4] = e;
      }
    });
    // due tratti si incrociano se uno è orizzontale, l'altro verticale e si tagliano dentro (non agli estremi)
    const cross = edges.map(() => []);
    for (let e = 0; e < edges.length; e++) {
      const E = edges[e];
      if (!E.h) continue;
      const r = islands[E.a].i, c1 = islands[E.a].j, c2 = islands[E.b].j;
      for (let f = 0; f < edges.length; f++) {
        const F = edges[f];
        if (F.h) continue;
        const c = islands[F.a].j, r1 = islands[F.a].i, r2 = islands[F.b].i;
        if (c1 < c && c < c2 && r1 < r && r < r2) { cross[e].push(f); cross[f].push(e); }
      }
    }
    const inc = islands.map(() => []);
    edges.forEach((E, e) => { inc[E.a].push(e); inc[E.b].push(e); });
    return { edges, cross, nbr, inc };
  }

  // ---------- controllo dello stato del giocatore ----------
  // Ponti che partono da ogni isola.
  function degrees(stato, P) {
    const d = new Array(P.islands.length).fill(0);
    P.edges.forEach((E, e) => { const c = stato[e] | 0; d[E.a] += c; d[E.b] += c; });
    return d;
  }
  // Il tratto e è tagliato da un ponte già messo? Restituisce il tratto che lo taglia, oppure -1.
  function crossed(stato, P, e) {
    for (const f of P.cross[e]) if (stato[f] > 0) return f;
    return -1;
  }
  // Gruppi di isole collegate dai ponti messi: per ogni isola, il numero del suo gruppo.
  function groups(stato, P) {
    const N = P.islands.length, g = new Array(N).fill(-1);
    const adj = P.islands.map(() => []);
    P.edges.forEach((E, e) => { if (stato[e] > 0) { adj[E.a].push(E.b); adj[E.b].push(E.a); } });
    let k = 0;
    for (let s = 0; s < N; s++) {
      if (g[s] >= 0) continue;
      g[s] = k;
      const q = [s];
      for (let t = 0; t < q.length; t++) for (const v of adj[q[t]]) if (g[v] < 0) { g[v] = k; q.push(v); }
      k++;
    }
    return g;
  }
  function isConnected(stato, P) { return groups(stato, P).every(x => x === 0); }

  // Risolto: ogni isola ha esattamente il suo numero di ponti, al massimo 2 per tratto,
  // nessun incrocio e tutte le isole collegate. Accetta qualsiasi configurazione valida.
  function isSolved(stato, P) {
    if (!stato || stato.length !== P.edges.length) return false;
    for (let e = 0; e < P.edges.length; e++) {
      const c = stato[e];
      if (c !== 0 && c !== 1 && c !== 2) return false;
      if (c > 0 && crossed(stato, P, e) >= 0) return false;
    }
    const d = degrees(stato, P);
    if (!P.islands.every((s, id) => d[id] === s.k)) return false;
    return isConnected(stato, P);
  }

  // ---------- risolutore ----------
  // Ogni tratto ha un minimo e un massimo di ponti possibili (lo, hi). Le deduzioni classiche
  // restringono questi intervalli; quando non si deduce più niente si prova un valore (backtracking)
  // e si contano le soluzioni fino a `limit`.
  // Deduzioni:
  //  1. somma dell'isola: ogni tratto prende almeno k − (massimo degli altri) e al più k − (minimo degli altri);
  //  2. incroci: un tratto con almeno un ponte chiude tutti i tratti che lo tagliano;
  //  3. niente gruppi chiusi: un ponte in più che chiuderebbe un gruppo di isole tutte complete,
  //     senza averle prese tutte, non si può mettere (generalizza «1 con 1» e «2 con 2 doppio»);
  //  4. unica via: se senza un tratto le isole non possono più collegarsi tutte, quel tratto ha almeno un ponte.
  function makeSolver(N, k, edges, inc, cross) {
    const m = edges.length;

    function sums(lo, hi, v) {
      let sl = 0, sh = 0;
      for (const e of inc[v]) { sl += lo[e]; sh += hi[e]; }
      return [sl, sh];
    }

    // isole raggiungibili da s usando i tratti con w[e] > 0, saltando il tratto skip
    function reach(w, s, skip) {
      const seen = new Uint8Array(N);
      seen[s] = 1;
      const q = [s];
      for (let t = 0; t < q.length; t++) {
        const v = q[t];
        for (const e of inc[v]) {
          if (e === skip || w[e] <= 0) continue;
          const u = edges[e].a === v ? edges[e].b : edges[e].a;
          if (!seen[u]) { seen[u] = 1; q.push(u); }
        }
      }
      return q;
    }

    // Applica le deduzioni finché cambia qualcosa. false se c'è una contraddizione.
    function propagate(lo, hi) {
      for (let pass = 0; pass < 200; pass++) {
        let changed = false;
        // 1. somma di ogni isola
        for (let v = 0; v < N; v++) {
          const [sl, sh] = sums(lo, hi, v);
          if (sl > k[v] || sh < k[v]) return false;
          for (const e of inc[v]) {
            const nl = Math.max(lo[e], k[v] - (sh - hi[e]));
            const nh = Math.min(hi[e], k[v] - (sl - lo[e]));
            if (nl > nh) return false;
            if (nl !== lo[e] || nh !== hi[e]) { lo[e] = nl; hi[e] = nh; changed = true; }
          }
        }
        if (changed) continue;
        // 2. incroci
        for (let e = 0; e < m; e++) {
          if (lo[e] <= 0) continue;
          for (const f of cross[e]) {
            if (lo[f] > 0) return false;
            if (hi[f] > 0) { hi[f] = 0; changed = true; }
          }
        }
        if (changed) continue;
        // gruppi chiusi già fatti e collegamento ancora possibile
        if (N > 1) {
          if (reach(hi, 0, -1).length < N) return false;
          const seen = new Uint8Array(N);
          for (let s = 0; s < N; s++) {
            if (seen[s]) continue;
            const comp = reach(lo, s, -1);
            let closed = true;
            for (const v of comp) {
              seen[v] = 1;
              if (closed) { const [sl] = sums(lo, hi, v); if (sl !== k[v]) closed = false; }
            }
            if (closed && comp.length < N) return false;
          }
        }
        // 3. niente gruppi chiusi
        for (let e = 0; e < m && N > 2; e++) {
          if (lo[e] >= hi[e]) continue;
          lo[e]++;
          const comp = reach(lo, edges[e].a, -1);
          let closed = comp.length < N;
          for (let t = 0; closed && t < comp.length; t++) { const [sl] = sums(lo, hi, comp[t]); if (sl !== k[comp[t]]) closed = false; }
          lo[e]--;
          if (closed) { hi[e] = lo[e]; changed = true; }
        }
        if (changed) continue;
        // 4. unica via
        for (let e = 0; e < m && N > 1; e++) {
          if (lo[e] > 0 || hi[e] === 0) continue;
          if (reach(hi, 0, e).length < N) { lo[e] = 1; changed = true; }
        }
        if (!changed) return true;
      }
      return true;
    }

    // Conta le soluzioni (si ferma a limit). guesses = quante volte ha dovuto tirare a indovinare.
    function solve(limit) {
      limit = limit || 2;
      const lo0 = new Int8Array(m), hi0 = new Int8Array(m);
      for (let e = 0; e < m; e++) hi0[e] = Math.min(2, k[edges[e].a], k[edges[e].b]);
      let count = 0, first = null, guesses = 0, nodes = 0, logico = false;
      function rec(lo, hi, depth) {
        if (count >= limit || nodes > 20000) return;
        nodes++;
        if (!propagate(lo, hi)) return;
        let best = -1, bestScore = Infinity;
        for (let e = 0; e < m; e++) {
          if (lo[e] === hi[e]) continue;
          // si prova prima il tratto con meno libertà, vicino a isole con pochi tratti aperti
          let open = 0;
          for (const v of [edges[e].a, edges[e].b]) for (const f of inc[v]) if (lo[f] !== hi[f]) open++;
          const score = (hi[e] - lo[e]) * 100 + open;
          if (score < bestScore) { bestScore = score; best = e; }
        }
        if (best < 0) {
          // tutto deciso: controllo finale del collegamento (le deduzioni lo garantiscono già, per sicurezza)
          if (N > 1 && reach(lo, 0, -1).length < N) return;
          count++;
          if (!first) { first = Array.from(lo); logico = depth === 0; }
          return;
        }
        guesses++;
        for (let v = hi[best]; v >= lo[best] && count < limit; v--) {
          const l2 = lo.slice(), h2 = hi.slice();
          l2[best] = v; h2[best] = v;
          rec(l2, h2, depth + 1);
        }
      }
      rec(lo0, hi0, 0);
      return { count, solution: first, guesses, logico, nodes, giveUp: nodes > 20000 };
    }

    return { solve, propagate };
  }

  // Risolve un puzzle già generato (utile per i test): { count, solution, guesses, logico }.
  function solve(P, limit) {
    const k = P.islands.map(s => s.k);
    const inc = P.islands.map(() => []);
    P.edges.forEach((E, e) => { inc[E.a].push(e); inc[E.b].push(e); });
    return makeSolver(P.islands.length, k, P.edges, inc, P.cross).solve(limit || 2);
  }

  // ---------- generatore ----------
  // Arcipelago che cresce: si parte da un'isola e a ogni passo si sceglie un'isola, una direzione libera
  // e una distanza (almeno due caselle); lì nasce una nuova isola collegata da un ponte singolo o doppio.
  // Il ponte non può tagliare ponti già messi né passare su isole; la nuova isola non può stare su un ponte
  // né accanto a un'altra isola. Alla fine si aggiunge qualche ponte tra isole già vicine, per fare dei giri.
  function grow(n, target, r, L) {
    const at = new Int16Array(n * n).fill(-1);
    const occ = new Uint8Array(n * n); // 1 = ci passa un ponte orizzontale, 2 = verticale
    const islands = [];
    const bridges = []; // { a, b, c, d } con d = direzione da a verso b

    const lonely = (i, j) => {
      for (const { di, dj } of DIRS) {
        const ii = i + di, jj = j + dj;
        if (ii >= 0 && jj >= 0 && ii < n && jj < n && at[ii * n + jj] >= 0) return false;
      }
      return true;
    };
    const add = (i, j) => { at[i * n + j] = islands.length; islands.push({ i, j }); return islands.length - 1; };
    const lay = (a, d, len, c) => {
      const s = islands[a], { di, dj } = DIRS[d];
      for (let t = 1; t < len; t++) occ[(s.i + di * t) * n + (s.j + dj * t)] |= (d % 2 === 1 ? 1 : 2);
      const b = at[(s.i + di * len) * n + (s.j + dj * len)];
      bridges.push({ a, b, c, d });
    };

    // prima isola lontana dal bordo
    add(1 + Math.floor(r() * (n - 2)), 1 + Math.floor(r() * (n - 2)));

    let stuck = 0;
    while (islands.length < target && stuck < 300) {
      // si preferiscono le isole con pochi ponti, così l'arcipelago si allarga invece di fare stelle
      const a = r() < 0.6 ? islands.length - 1 - Math.floor(r() * Math.min(3, islands.length)) : Math.floor(r() * islands.length);
      const d = Math.floor(r() * 4);
      const s = islands[a], { di, dj } = DIRS[d];
      const cand = [];
      for (let t = 1; ; t++) {
        const i = s.i + di * t, j = s.j + dj * t;
        if (i < 0 || j < 0 || i >= n || j >= n) break;
        if (at[i * n + j] >= 0 || occ[i * n + j]) break; // isola o ponte sulla strada
        if (t >= 2 && lonely(i, j)) cand.push(t);
      }
      if (!cand.length) { stuck++; continue; }
      // distanze brevi più probabili: i ponti lunghissimi rendono il disegno vuoto
      const len = cand[Math.floor(Math.pow(r(), 1.6) * cand.length)];
      add(s.i + di * len, s.j + dj * len);
      lay(a, d, len, r() < L.doppio ? 2 : 1);
    }
    if (islands.length < target) return null;

    // ponti in più tra isole già vicine
    const G = layout(n, islands);
    const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
    const has = new Set(bridges.map(b => key(b.a, b.b)));
    const order = shuffle(G.edges.map((E, e) => e), r);
    for (const e of order) {
      const E = G.edges[e];
      if (has.has(key(E.a, E.b)) || r() >= L.extra) continue;
      // il tratto non deve tagliare ponti già messi
      const s = islands[E.a], t = islands[E.b];
      const d = E.h ? 1 : 2, len = E.h ? t.j - s.j : t.i - s.i;
      let ok = true;
      for (let q = 1; q < len && ok; q++) {
        const cell = (s.i + DIRS[d].di * q) * n + (s.j + DIRS[d].dj * q);
        if (occ[cell]) ok = false;
      }
      if (!ok) continue;
      lay(E.a, d, len, r() < L.doppio ? 2 : 1);
      has.add(key(E.a, E.b));
    }
    return { islands, bridges, G };
  }

  // Qualità: niente isole con numeri tutti uguali, qualche numero grande e qualche ponte doppio.
  function goodLooking(islands, sol) {
    const ks = islands.map(s => s.k);
    const big = ks.filter(k => k >= 4).length;
    const doppi = sol.filter(c => c === 2).length;
    if (big < Math.max(1, Math.floor(islands.length / 6))) return false;
    if (doppi < 2) return false;
    return true;
  }

  // generate(seme, livello) → {
  //   n, islands:[{i,j,k}], edges:[{a,b,h}], cross:[[tratti]], nbr:[[N,E,S,O]],
  //   solution:[ponti per tratto], bridges (totale dei ponti, i doppi contano 2), ... }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const n = L.n;
    const r = rng('ponti|' + levelName + '|' + seed);

    for (let attempt = 0; attempt < 400; attempt++) {
      const target = L.isole[0] + Math.floor(r() * (L.isole[1] - L.isole[0] + 1));
      const g = grow(n, target, r, L);
      if (!g) continue;
      const { islands, bridges, G } = g;
      // i numeri sono il totale dei ponti di ogni isola
      const k = new Array(islands.length).fill(0);
      for (const b of bridges) { k[b.a] += b.c; k[b.b] += b.c; }
      const isl = islands.map((s, id) => ({ i: s.i, j: s.j, k: k[id] }));
      // la soluzione costruita, tratto per tratto
      const built = new Array(G.edges.length).fill(0);
      for (const b of bridges) {
        const e = G.edges.findIndex(E => (E.a === b.a && E.b === b.b) || (E.a === b.b && E.b === b.a));
        if (e < 0) throw new Error('Ponti: ponte fuori dai tratti');
        built[e] = b.c;
      }
      if (!goodLooking(isl, built)) continue;
      // la soluzione deve essere unica e trovata con le sole deduzioni (niente tentativi a caso)
      const res = makeSolver(isl.length, k, G.edges, G.inc, G.cross).solve(2);
      if (res.count !== 1 || !res.logico) continue;
      if (res.solution.some((c, e) => c !== built[e])) throw new Error('Ponti: il risolutore non ritrova la soluzione');
      return {
        seed: String(seed), level: levelName,
        n,
        islands: isl,
        edges: G.edges,
        cross: G.cross,
        nbr: G.nbr,
        solution: built,
        bridges: built.reduce((s, c) => s + c, 0),
        attempts: attempt + 1,
      };
    }
    throw new Error('Ponti: nessun arcipelago con soluzione unica per ' + seed + ' (' + levelName + ')');
  }

  const api = {
    LEVELS, DIRS,
    rng, hashString, shuffle, pick, dayNumber,
    layout, degrees, crossed, groups, isConnected, isSolved, solve,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ponti = api;
})(typeof window !== 'undefined' ? window : globalThis);
