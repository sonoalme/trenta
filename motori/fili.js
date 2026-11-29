// Fili — motore del rompicapo dei fili colorati (prototipo, solo logica, niente interfaccia)
// Regola: collega i pallini dello stesso colore con fili che non si incrociano e riempi tutta la griglia.
//
// Come nasce un puzzle:
//  1. un cammino che passa una volta da ogni casella (cammino hamiltoniano) a serpentina;
//  2. tante mosse «backbite» guidate dal seme lo rimescolano: un estremo si attacca a una casella
//     vicina e il pezzo di cammino in mezzo si rovescia, così il cammino resta unico e senza buchi;
//  3. il cammino si taglia in tratti lunghi almeno 3: ogni tratto è un colore, le sue estremità sono i pallini;
//  4. altre mosse spostano caselle da un tratto all'altro (sempre senza buchi né incroci),
//     così i pallini di colori diversi non restano tutti attaccati come dopo il taglio;
//  5. si tiene il puzzle solo se è piacevole: ogni tratto gira almeno una volta, i due pallini
//     dello stesso colore non si toccano e pochi pallini di colori diversi stanno attaccati.
// La soluzione non è per forza unica: vale qualsiasi griglia piena con ogni coppia collegata.
//
// Convenzioni:
//  - la griglia è n×n, la casella (i, j) ha indice i*n + j (i = riga dall'alto, j = colonna da sinistra)
//  - un filo è un elenco di caselle vicine (in orizzontale o in verticale), da un pallino all'altro
//  - il colore c usa sempre PALETTE[c]: stesso indice, stesso colore
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il puzzle del giorno è uguale per tutti
//
// Uso nel browser: <script src="fili.js"></script> → oggetto globale `Fili`.
// Uso in Node: const Fili = require('./fili.js').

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

  // ---------- livelli e colori ----------
  // n = lato della griglia, colori = quanti fili (minimo e massimo), max = lunghezza massima di un filo,
  // vicini = quante coppie di pallini di colori diversi possono stare attaccate,
  // blocchi = quanti quadrati 2×2 tutti dello stesso colore sono ammessi.
  const LEVELS = {
    facile: { n: 5, colori: [4, 5], max: 9, vicini: 3, blocchi: 1 },
    medio: { n: 6, colori: [5, 6], max: 11, vicini: 4, blocchi: 1 },
    difficile: { n: 7, colori: [6, 8], max: 12, vicini: 5, blocchi: 2 },
  };

  // Otto colori caramella, ben distinti anche per luminosità, leggibili su fondo chiaro e scuro.
  // c = colore pieno, d = bordo in rilievo (più scuro), l = versione chiara (il filo cucito nel finale).
  // L'ordine mette prima i più diversi tra loro: con 4 fili escono rosso, blu, giallo e verde.
  const PALETTE = [
    { nome: 'fragola', c: '#FF4D6A', d: '#D02A4A', l: '#FFB8C4' },
    { nome: 'blu', c: '#3D6BFF', d: '#2245CC', l: '#B5C7FF' },
    { nome: 'giallo', c: '#FFC928', d: '#CF9800', l: '#FFEBAD' },
    { nome: 'verde', c: '#2BC46B', d: '#19964D', l: '#ADEBC6' },
    { nome: 'viola', c: '#9C5CF5', d: '#7434D4', l: '#D9C4FC' },
    { nome: 'arancio', c: '#FF8A1F', d: '#D46800', l: '#FFD1A6' },
    { nome: 'azzurro', c: '#2EC3F0', d: '#0B95C2', l: '#B0E9FA' },
    { nome: 'rosa', c: '#FF7DC7', d: '#D64B9E', l: '#FFCDEA' },
  ];

  // ---------- griglia ----------
  const vicinatoCache = {};
  // Per ogni casella, l'elenco delle caselle vicine (su, destra, giù, sinistra).
  function vicinato(n) {
    if (vicinatoCache[n]) return vicinatoCache[n];
    const out = [];
    for (let c = 0; c < n * n; c++) {
      const i = (c / n) | 0, j = c % n, v = [];
      if (i > 0) v.push(c - n);
      if (j < n - 1) v.push(c + 1);
      if (i < n - 1) v.push(c + n);
      if (j > 0) v.push(c - 1);
      out.push(v);
    }
    vicinatoCache[n] = out;
    return out;
  }
  // Vero se a e b sono caselle vicine (in orizzontale o in verticale).
  function adjacent(a, b, n) {
    const ai = (a / n) | 0, aj = a % n, bi = (b / n) | 0, bj = b % n;
    return Math.abs(ai - bi) + Math.abs(aj - bj) === 1;
  }
  // Quante volte un filo cambia direzione.
  function turns(path, n) {
    let t = 0;
    for (let s = 2; s < path.length; s++) if (path[s] - path[s - 1] !== path[s - 1] - path[s - 2]) t++;
    return t;
  }

  // ---------- controllo ----------
  // L'altro pallino del colore c, dato uno dei due.
  function otherEnd(P, c, cell) { return P.ends[c][0] === cell ? P.ends[c][1] : P.ends[c][0]; }

  // Vero se il filo del colore c va da un suo pallino all'altro passando per caselle vicine.
  function isConnected(path, P, c) {
    if (!path || path.length < 2) return false;
    const [a, b] = P.ends[c], s = path[0], e = path[path.length - 1];
    if (!((s === a && e === b) || (s === b && e === a))) return false;
    for (let t = 1; t < path.length; t++) if (!adjacent(path[t - 1], path[t], P.n)) return false;
    return true;
  }

  // Quante caselle sono coperte dai fili (ogni casella contata una volta).
  function filled(paths, P) {
    const used = new Uint8Array(P.n * P.n);
    let k = 0;
    for (const p of paths) for (const c of p || []) if (c >= 0 && c < used.length && !used[c]) { used[c] = 1; k++; }
    return k;
  }

  // Risolto: ogni coppia di pallini è collegata dal suo filo, i fili non si toccano mai
  // (nessuna casella usata due volte) e coprono tutta la griglia.
  // Accetta qualsiasi soluzione valida, anche diversa da quella generata.
  function isSolved(paths, P) {
    if (!paths || paths.length !== P.k) return false;
    const N = P.n * P.n, used = new Uint8Array(N);
    let tot = 0;
    for (let c = 0; c < P.k; c++) {
      const p = paths[c];
      if (!isConnected(p, P, c)) return false;
      for (const x of p) {
        if (!(x >= 0 && x < N) || used[x]) return false;
        used[x] = 1; tot++;
      }
    }
    return tot === N;
  }

  // ---------- generatore ----------
  // Cammino a serpentina che passa da tutte le caselle, per righe o per colonne.
  function serpentina(n, r) {
    const p = [], perRighe = r() < 0.5;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const jj = i % 2 ? n - 1 - j : j;
        p.push(perRighe ? i * n + jj : jj * n + i);
      }
    }
    return p;
  }

  // Rovescia p[a..b] e aggiorna le posizioni.
  function rovescia(p, pos, a, b) {
    while (a < b) {
      const x = p[a], y = p[b];
      p[a] = y; p[b] = x; pos[y] = a; pos[x] = b;
      a++; b--;
    }
  }

  // Una mossa backbite sul cammino hamiltoniano p (pos[casella] = posizione nel cammino).
  // Si prende un estremo, lo si collega a una casella vicina che non sia già il suo vicino nel cammino,
  // e si rovescia il pezzo tra i due: il risultato è ancora un cammino che passa da tutte le caselle.
  function backbite(p, pos, NB, r) {
    const L = p.length;
    if (r() < 0.5) {
      // estremo finale
      const e = p[L - 1], prev = p[L - 2], nb = NB[e];
      const v = nb[Math.floor(r() * nb.length)];
      if (v === prev) return;
      rovescia(p, pos, pos[v] + 1, L - 1);
    } else {
      // estremo iniziale
      const e = p[0], next = p[1], nb = NB[e];
      const v = nb[Math.floor(r() * nb.length)];
      if (v === next) return;
      rovescia(p, pos, 0, pos[v] - 1);
    }
  }

  // Taglia il cammino in k tratti lunghi da 3 a max caselle.
  function taglia(p, k, max, r) {
    const lens = new Array(k).fill(3);
    let resto = p.length - 3 * k;
    while (resto > 0) {
      const s = Math.floor(r() * k);
      if (lens[s] < max) { lens[s]++; resto--; }
    }
    const segs = [];
    let a = 0;
    for (const l of lens) { segs.push(p.slice(a, a + l)); a += l; }
    return segs;
  }

  // Una mossa sulla copertura: un estremo di un tratto si attacca a una casella vicina.
  //  - se la casella è dello stesso tratto, è una mossa backbite dentro il tratto;
  //  - se è di un altro tratto, quel tratto si spezza lì: un pezzo passa al primo, l'altro resta.
  // Le lunghezze restano tra 3 e max e il numero di tratti non cambia.
  // Non tocca segs: restituisce i tratti cambiati come [[indice, nuovo tratto], ...], o null.
  function proponi(segs, own, pos, max, NB, r) {
    const si = Math.floor(r() * segs.length);
    const giro = r() < 0.5;
    const s = giro ? segs[si].slice().reverse() : segs[si];
    const e = s[s.length - 1], prev = s[s.length - 2], nb = NB[e];
    const v = nb[Math.floor(r() * nb.length)];
    if (v === prev) return null;
    const ti = own[v];
    if (ti === si) {
      // backbite dentro il tratto: si rovescia la coda dopo v
      const j = giro ? s.length - 1 - pos[v] : pos[v];
      return [[si, s.slice(0, j + 1).concat(s.slice(j + 1).reverse())]];
    }
    const t = segs[ti], j = pos[v];
    const opzioni = [];
    // A: il primo tratto prende v e tutto quello che viene dopo; l'altro tiene l'inizio
    if (j >= 3 && s.length + (t.length - j) <= max) opzioni.push(0);
    // B: il primo tratto prende v e tutto quello che viene prima (al contrario); l'altro tiene la fine
    if (t.length - j - 1 >= 3 && s.length + j + 1 <= max) opzioni.push(1);
    if (!opzioni.length) return null;
    if (opzioni[Math.floor(r() * opzioni.length)] === 0) return [[si, s.concat(t.slice(j))], [ti, t.slice(0, j)]];
    return [[si, s.concat(t.slice(0, j + 1).reverse())], [ti, t.slice(j + 1)]];
  }

  // Mescola la copertura con tante mosse. Con «valuta» (quanto il puzzle è lontano dall'essere piacevole)
  // le mosse che peggiorano si accettano solo ogni tanto, e ci si ferma appena il valore arriva a zero.
  function mescolaCopertura(segs, n, max, NB, r, mosse, valuta) {
    const own = new Int16Array(n * n), pos = new Int16Array(n * n);
    const indicizza = s => { const q = segs[s]; for (let t = 0; t < q.length; t++) { own[q[t]] = s; pos[q[t]] = t; } };
    for (let s = 0; s < segs.length; s++) indicizza(s);
    let E = valuta ? valuta(segs) : 0;
    for (let m = 0; m < mosse; m++) {
      if (valuta && E === 0) break;
      const ch = proponi(segs, own, pos, max, NB, r);
      if (!ch) continue;
      const vecchi = ch.map(x => segs[x[0]]);
      for (const [i, q] of ch) segs[i] = q;
      if (valuta) {
        const E2 = valuta(segs);
        if (E2 > E && r() >= Math.exp((E - E2) / 0.4)) {
          ch.forEach((x, t) => { segs[x[0]] = vecchi[t]; });
          continue;
        }
        E = E2;
      }
      for (const [i] of ch) indicizza(i);
    }
    return segs;
  }

  // Coppie di pallini di colori diversi che si toccano.
  function viciniDiversi(segs, n) {
    const ends = [];
    segs.forEach((s, c) => { ends.push([s[0], c], [s[s.length - 1], c]); });
    let k = 0;
    for (let a = 0; a < ends.length; a++) {
      for (let b = a + 1; b < ends.length; b++) {
        if (ends[a][1] !== ends[b][1] && adjacent(ends[a][0], ends[b][0], n)) k++;
      }
    }
    return k;
  }

  // Blocchi 2×2 tutti dello stesso colore: un filo che fa avanti e indietro in poco spazio
  // riempie una zona «a caso» e rende il puzzle meno interessante.
  function blocchi(segs, n) {
    const g = new Int8Array(n * n);
    segs.forEach((s, c) => { for (const x of s) g[x] = c; });
    let k = 0;
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const c = i * n + j, v = g[c];
        if (g[c + 1] === v && g[c + n] === v && g[c + n + 1] === v) k++;
      }
    }
    return k;
  }

  // Quanto il puzzle è lontano dall'essere piacevole (0 = piacevole):
  // ogni tratto dritto o con i pallini attaccati pesa 2, ogni pallino vicino o blocco 2×2 di troppo pesa 1.
  function difetti(segs, n, L) {
    let e = 0;
    for (const s of segs) {
      if (s.length < 3 || s.length > L.max) e += 9;
      if (turns(s, n) < 1) e += 2;
      if (adjacent(s[0], s[s.length - 1], n)) e += 2;
    }
    e += Math.max(0, viciniDiversi(segs, n) - L.vicini);
    e += Math.max(0, blocchi(segs, n) - L.blocchi);
    return e;
  }

  // Il puzzle è piacevole? Tratti tra 3 e max, ognuno gira almeno una volta,
  // i due pallini dello stesso colore non si toccano, pochi pallini diversi attaccati
  // e pochi blocchi 2×2 dello stesso colore.
  function piacevole(segs, n, L) { return difetti(segs, n, L) === 0; }

  // generate(seme, livello) → {
  //   seed, level, n, k,
  //   ends: [[pallino, pallino], ...] per colore,
  //   dots: per ogni casella il colore del pallino che ci sta sopra, -1 se non c'è,
  //   solution: [[caselle dal primo pallino al secondo], ...] per colore (la soluzione generata),
  //   grid: per ogni casella il colore nella soluzione generata,
  //   colori: [{ nome, c, d, l }, ...] = PALETTE[0..k-1]
  // }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const n = L.n, N = n * n, NB = vicinato(n);
    const r = rng('fili|' + levelName + '|' + seed);
    // il numero di fili si sceglie una volta sola, così tutti i valori del livello escono con la stessa frequenza
    const k = L.colori[0] + Math.floor(r() * (L.colori[1] - L.colori[0] + 1));

    const valuta = segs => difetti(segs, n, L);
    for (let attempt = 0; attempt < 40; attempt++) {
      // 1-2. cammino hamiltoniano rimescolato
      const p = serpentina(n, r), pos = new Int16Array(N);
      for (let t = 0; t < N; t++) pos[p[t]] = t;
      for (let m = 0; m < 30 * N; m++) backbite(p, pos, NB, r);
      // 3-4. taglio in tratti e mescolamento libero della copertura
      const segs = mescolaCopertura(taglia(p, k, L.max, r), n, L.max, NB, r, 6 * N);
      // 5. altre mosse, che tolgono i difetti uno alla volta finché il puzzle è piacevole
      mescolaCopertura(segs, n, L.max, NB, r, 60 * N, valuta);
      if (piacevole(segs, n, L)) return pacchetto(seed, levelName, n, segs, r);
    }
    throw new Error('Fili: puzzle non trovato per ' + seed + ' (' + levelName + ')');
  }

  // Dai tratti al puzzle: colori a caso tra i tratti e verso a caso.
  function pacchetto(seed, levelName, n, segs, r) {
    const N = n * n, k = segs.length;
    shuffle(segs, r);
    for (const s of segs) if (r() < 0.5) s.reverse();
    const dots = new Array(N).fill(-1), grid = new Array(N).fill(-1);
    segs.forEach((s, c) => {
      dots[s[0]] = c; dots[s[s.length - 1]] = c;
      for (const x of s) grid[x] = c;
    });
    return {
      seed: String(seed), level: levelName,
      n, k,
      ends: segs.map(s => [s[0], s[s.length - 1]]),
      dots,
      solution: segs.map(s => Array.from(s)),
      grid,
      colori: PALETTE.slice(0, k).map(x => ({ nome: x.nome, c: x.c, d: x.d, l: x.l })),
    };
  }

  // Anteprima testuale (per controllare a occhio nel terminale): lettere = pallini, minuscole = filo.
  function ascii(P) {
    const A = 'ABCDEFGH', a = 'abcdefgh', lines = [];
    for (let i = 0; i < P.n; i++) {
      let s = '';
      for (let j = 0; j < P.n; j++) {
        const c = i * P.n + j;
        s += (P.dots[c] >= 0 ? A[P.dots[c]] : a[P.grid[c]]) + ' ';
      }
      lines.push(s.trimEnd());
    }
    return lines.join('\n');
  }

  const api = {
    LEVELS, PALETTE,
    rng, hashString, shuffle, dayNumber,
    vicinato, adjacent, turns, otherEnd,
    isConnected, filled, isSolved,
    generate, ascii,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fili = api;
})(typeof window !== 'undefined' ? window : globalThis);
