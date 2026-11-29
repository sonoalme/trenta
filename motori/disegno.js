// Disegno nascosto — motore del rompicapo a numeri sui bordi (nonogramma), prototipo, solo logica
// Regola: i numeri su ogni riga e colonna dicono le serie di caselle piene, in ordine.
// Quando la griglia è giusta appare il disegno, e l'interfaccia lo colora.
//
// I disegni sono fatti a mano (una piccola libreria per misura) e ognuno è controllato
// da un risolutore «riga per riga»: si tengono solo i disegni che si risolvono con la sola logica,
// quindi la soluzione è unica e non serve mai tirare a indovinare.
//
// Convenzioni:
//  - la casella (riga y, colonna x) ha indice y*w + x
//  - mask: 1 = piena, 0 = vuota; colors: colore esadecimale per le piene, null per le vuote
//  - una riga o colonna vuota ha come indizio [0]
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il disegno del giorno è uguale per tutti
//
// Uso nel browser: <script src="disegno.js"></script> → oggetto globale `Disegno`.
// Uso in Node: const Disegno = require('./disegno.js').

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

  // ---------- tavolozza ----------
  // Colori vivi e freschi; ogni disegno ne usa da 2 a 4.
  const C = {
    rosso: '#FF5A5F',
    rosa: '#FF9EC7',
    arancio: '#FF9F1C',
    giallo: '#FFD23F',
    verde: '#3BB273',
    menta: '#7BD389',
    blu: '#3A86FF',
    celeste: '#8ECAE6',
    viola: '#9B5DE5',
    marrone: '#A0673C',
    panna: '#FFF1D6',
    scuro: '#3D405B',
    turchese: '#2EC4B6',
    terracotta: '#E76F51',
    grigio: '#C9D3E3',
  };

  const LEVELS = { facile: { size: 8 }, medio: { size: 10 }, difficile: { size: 12 } };

  // ---------- libreria dei disegni ----------
  // Ogni disegno: id, nome italiano, righe di lettere ('.' = vuoto) e tavolozza lettera → colore.
  const LIBRARY = {
    facile: [
      {
        id: 'cuore', name: 'cuore',
        palette: { R: C.rosso, P: C.rosa },
        rows: [
          '.RR..RR.',
          'RPRRRRRR',
          'RPRRRRRR',
          'RRRRRRRR',
          '.RRRRRR.',
          '..RRRR..',
          '...RR...',
          '........',
        ],
      },
      {
        id: 'fungo', name: 'fungo',
        palette: { R: C.rosso, W: C.panna, Y: C.giallo },
        rows: [
          '..RRRR..',
          '.RRWRRR.',
          'RRWWRRWR',
          'RRRRRRRR',
          '.YYYYYY.',
          '...WW...',
          '...WW...',
          '..WWWW..',
        ],
      },
      {
        id: 'mela', name: 'mela',
        palette: { R: C.rosso, G: C.verde, M: C.marrone, P: C.rosa },
        rows: [
          '.....GG.',
          '....M...',
          '.RRRMRR.',
          'RPRRRRRR',
          'RPRRRRRR',
          '.RRRRRR.',
          '.RRRRRR.',
          '..RR.RR.',
        ],
      },
      {
        id: 'tazza', name: 'tazza',
        palette: { C: C.celeste, B: C.turchese, Y: C.giallo },
        rows: [
          '..C..C..',
          '.C..C...',
          'BBBBBB..',
          'BBBBBBBB',
          'BBBBBB.B',
          '.BBBBBB.',
          '..BBBB..',
          '.YYYYYY.',
        ],
      },
      {
        id: 'casa', name: 'casetta',
        palette: { R: C.rosso, Y: C.giallo, M: C.marrone },
        rows: [
          '...RR...',
          '..RRRR..',
          '.RRRRRR.',
          'RRRRRRRR',
          '.Y..YYY.',
          '.Y..YMY.',
          '.YYYYMY.',
          '.YYYYMY.',
        ],
      },
      {
        id: 'pesce', name: 'pesce',
        palette: { O: C.arancio, Y: C.giallo, K: C.scuro },
        rows: [
          '........',
          '..OOO...',
          '.OOYOO.O',
          'OKOYOOOO',
          'OOOYOOOO',
          '.OOYOO.O',
          '..OOO...',
          '........',
        ],
      },
      {
        id: 'gelato', name: 'gelato',
        palette: { R: C.rosso, P: C.rosa, Y: C.giallo, O: C.arancio },
        rows: [
          '...RR...',
          '..PPPP..',
          '.PPPPPP.',
          'PPPPPPPP',
          '.YOYOYO.',
          '..OYOY..',
          '...YO...',
          '...OY...',
        ],
      },
      {
        id: 'nota', name: 'note musicali',
        palette: { B: C.blu, V: C.viola },
        rows: [
          '...BBBBB',
          '..BBBBBB',
          '..B....B',
          '..B....B',
          '.VB...VB',
          'VVV..VVV',
          'VVV..VVV',
          '.V....V.',
        ],
      },
      {
        id: 'abete', name: 'abete',
        palette: { Y: C.giallo, G: C.verde, M: C.marrone, R: C.rosso },
        rows: [
          '...YY...',
          '..GGGG..',
          '.GGRGGG.',
          '..GGGG..',
          '.GGGGRG.',
          'GRGGGGGG',
          '...MM...',
          '...MM...',
        ],
      },
      {
        id: 'barca', name: 'barchetta',
        palette: { Y: C.giallo, C: C.celeste, R: C.rosso },
        rows: [
          '...Y....',
          '...YC...',
          '...YCC..',
          '...YCCC.',
          '...YCCCC',
          'RRRRRRRR',
          '.RRRRRR.',
          '..RRRR..',
        ],
      },
    ],

    medio: [
      {
        id: 'fragola', name: 'fragola',
        palette: { G: C.verde, R: C.rosso, Y: C.giallo },
        rows: [
          '....GG....',
          '..GGGGGG..',
          '.RRGRRGRR.',
          '.RRRRRRRR.',
          'RYRRRYRRYR',
          'RRRRRRRRRR',
          '.RRYRRRYR.',
          '..RRRRRR..',
          '...RRYR...',
          '....RR....',
        ],
      },
      {
        id: 'ombrello', name: 'ombrello',
        palette: { Y: C.giallo, B: C.blu, C: C.celeste, M: C.marrone },
        rows: [
          '....Y.....',
          '..BBCBB...',
          '.BBCCCBB..',
          'BBBCCCBBB.',
          'BBCCCCCBB.',
          'B.BBMBB.B.',
          '....M.....',
          '....M.....',
          '....M..M..',
          '.....MM...',
        ],
      },
      {
        id: 'farfalla', name: 'farfalla',
        palette: { K: C.scuro, V: C.viola, Y: C.giallo, P: C.rosa },
        rows: [
          '.KK....KK.',
          '...K..K...',
          'VV..KK..VV',
          'VVV.KK.VVV',
          'VYVVKKVVYV',
          '.VVVKKVVV.',
          '..PPKKPP..',
          '.PPPKKPPP.',
          '.PYP..PYP.',
          '..P....P..',
        ],
      },
      {
        id: 'nuvola', name: 'nuvola con pioggia',
        palette: { C: C.grigio, W: C.panna, B: C.blu },
        rows: [
          '..........',
          '...CCC....',
          '..CWWCC...',
          '.CCWCCCCC.',
          'CCCCCCCCCC',
          'CCCCCCCCCC',
          '.CCCCCCCC.',
          '..........',
          '..B..B..B.',
          '..B..B..B.',
        ],
      },
      {
        id: 'tulipano', name: 'tulipano nel vaso',
        palette: { R: C.rosso, G: C.verde, O: C.terracotta },
        rows: [
          '..R.RR.R..',
          '..RRRRRR..',
          '..RRRRRR..',
          '...RRRR...',
          '.GG.GG.GG.',
          '..GGGGGG..',
          '....GG....',
          '.OOOOOOOO.',
          '..OOOOOO..',
          '..OOOOOO..',
        ],
      },
      {
        id: 'lumaca', name: 'lumaca',
        palette: { K: C.scuro, G: C.menta, O: C.arancio, Y: C.giallo },
        rows: [
          '..........',
          '.K.K......',
          '.G.G.OOOO.',
          '.GGGOOYYOO',
          '.GGGOYOOYO',
          '..GGOYOYYO',
          '..GGOOYOOO',
          '..GGGOOOOG',
          '..GGGGGGGG',
          '..........',
        ],
      },
      {
        id: 'ciliegie', name: 'ciliegie',
        palette: { M: C.marrone, G: C.verde, R: C.rosso, P: C.rosa },
        rows: [
          '.....MGGG.',
          '....MM.GG.',
          '...M..M...',
          '...M..M...',
          '..M....M..',
          '.RRR..RRR.',
          'RPRRRRPRRR',
          'RRRR.RRRRR',
          'RRRR..RRRR',
          '.RR....RR.',
        ],
      },
      {
        id: 'balena', name: 'balena',
        palette: { C: C.celeste, B: C.blu, K: C.scuro, W: C.panna },
        rows: [
          '..C.C.....',
          '...C......',
          '..BBBB....',
          '.BBBBBB..B',
          'BKBBBBBBBB',
          'BBBBBBBBB.',
          'WWWWWWBB..',
          '.WWWWWW...',
          '..........',
          '..........',
        ],
      },
    ],

    difficile: [
      {
        id: 'luna', name: 'luna e stella',
        palette: { Y: C.giallo, O: C.arancio },
        rows: [
          '....YYYY....',
          '..YYYYY.....',
          '.YYYYY..O...',
          'YYYYY..OOO..',
          'YYYY.OOOOOOO',
          'YYYY..OOOOO.',
          'YYYY...OOO..',
          'YYYY..OO.OO.',
          'YYYYY.O...O.',
          '.YYYYY......',
          '..YYYYY.....',
          '....YYYY....',
        ],
      },
      {
        id: 'casa', name: 'casa con camino',
        palette: { R: C.rosso, Y: C.giallo, M: C.marrone },
        rows: [
          '........MM..',
          '....RR..MM..',
          '...RRRR.MM..',
          '..RRRRRRMM..',
          '.RRRRRRRRRR.',
          'RRRRRRRRRRRR',
          '..YYYYYYYY..',
          '..Y..YY..Y..',
          '..Y..MM..Y..',
          '..YYYMMYYY..',
          '..YYYMMYYY..',
          '..YYYMMYYY..',
        ],
      },
      {
        id: 'veliero', name: 'barca a vela',
        palette: { R: C.rosso, W: C.panna, M: C.marrone, B: C.blu },
        rows: [
          '.....RR.....',
          '.....M......',
          '....WM......',
          '...WWMW.....',
          '..WWWMWW....',
          '.WWWWMWWW...',
          'WWWWWMWWWW..',
          '.....M......',
          'MMMMMMMMMMMM',
          '.MMMMMMMMMM.',
          '..MMMMMMMM..',
          'B.BB.BB.BB.B',
        ],
      },
      {
        id: 'cactus', name: 'cactus nel vaso',
        palette: { G: C.verde, P: C.rosa, O: C.terracotta },
        rows: [
          '.....PP.....',
          '....GGGG....',
          '....GGGG....',
          '.GG.GGGG....',
          '.GG.GGGG.GG.',
          '.GG.GGGG.GG.',
          '.GGGGGGG.GG.',
          '....GGGGGGG.',
          '....GGGG....',
          '..OOOOOOOO..',
          '..OOOOOOOO..',
          '...OOOOOO...',
        ],
      },
      {
        id: 'razzo', name: 'razzo',
        palette: { R: C.rosso, W: C.panna, B: C.celeste, O: C.arancio },
        rows: [
          '.....RR.....',
          '....RRRR....',
          '....WWWW....',
          '...WWBBWW...',
          '...WBBBBW...',
          '...WWBBWW...',
          '...WWWWWW...',
          '..RWWWWWWR..',
          '.RRWWWWWWRR.',
          '.RR.RRRR.RR.',
          '.....OO.....',
          '....OOOO....',
        ],
      },
      {
        id: 'tartaruga', name: 'tartaruga',
        palette: { G: C.verde, M: C.menta, Y: C.giallo, K: C.scuro },
        rows: [
          '............',
          '............',
          '....GGGG....',
          '..GGMMGGGG..',
          '.GMMGGMMGG..',
          '.GGGMMGGMGG.',
          'GGMGGGMGGGYY',
          'GGGGGGGGGGYK',
          'YYYYYYYYYYYY',
          '.YY.....YY..',
          '.YY.....YY..',
          '............',
        ],
      },
      {
        id: 'lampadina', name: 'lampadina',
        palette: { Y: C.giallo, W: C.panna, G: C.grigio, K: C.scuro },
        rows: [
          '....YYYY....',
          '..YYYYYYYY..',
          '.YYWWYYYYYY.',
          '.YWYYYYYYYY.',
          'YYWYYYYYYYYY',
          'YYYYYYYYYYYY',
          '.YYYYYYYYYY.',
          '..YYYYYYYY..',
          '...YYYYYY...',
          '....GGGG....',
          '....KKKK....',
          '.....GG.....',
        ],
      },
      {
        id: 'gatto', name: 'gatto di spalle',
        palette: { O: C.arancio, Y: C.giallo, P: C.rosa },
        rows: [
          '..O....O....',
          '..PO..OP....',
          '..OOOOOO....',
          '..OOOOOO....',
          '...OOOO.....',
          '..OOYOOO....',
          '.OOOYOOOO...',
          '.OOOYOOOO.O.',
          'OOOOYOOOOO.O',
          'OOOOOOOOOO.O',
          'OOOOOOOOOOOO',
          '.OOOOOOOOOO.',
        ],
      },
    ],
  };

  // ---------- indizi ----------
  // Serie di caselle piene in una sequenza di 0/1; [0] se non ce n'è nessuna.
  function runsOf(line) {
    const out = [];
    let run = 0;
    for (const v of line) {
      if (v === 1) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out.length ? out : [0];
  }
  // cluesOf(mask, w, h) → { rowClues, colClues }
  function cluesOf(mask, w, h) {
    const rowClues = [], colClues = [];
    for (let y = 0; y < h; y++) {
      const line = [];
      for (let x = 0; x < w; x++) line.push(mask[y * w + x] ? 1 : 0);
      rowClues.push(runsOf(line));
    }
    for (let x = 0; x < w; x++) {
      const line = [];
      for (let y = 0; y < h; y++) line.push(mask[y * w + x] ? 1 : 0);
      colClues.push(runsOf(line));
    }
    return { rowClues, colClues };
  }

  // ---------- risolutore riga per riga ----------
  // Una linea: -1 = ignota, 0 = vuota, 1 = piena.
  // Con la programmazione dinamica trova, fra tutti i modi di disporre le serie compatibili
  // con ciò che si sa già, quali caselle possono essere piene e quali vuote:
  // quelle che possono essere solo in un modo diventano certe.
  // Restituisce la linea aggiornata, oppure null se non esiste nessuna disposizione (contraddizione).
  function solveLine(line, cluesIn) {
    const clues = cluesIn.filter(c => c > 0);
    const n = line.length, m = clues.length;
    // zeri[i] = quante caselle vuote certe tra 0 e i-1; uni[i] = idem per le piene
    const zeros = new Int32Array(n + 1), ones = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) {
      zeros[i + 1] = zeros[i] + (line[i] === 0 ? 1 : 0);
      ones[i + 1] = ones[i] + (line[i] === 1 ? 1 : 0);
    }
    const noOneFrom = pos => ones[n] - ones[pos] === 0;
    const blockFits = (pos, len) => pos + len <= n && zeros[pos + len] - zeros[pos] === 0 &&
      (pos + len === n || line[pos + len] !== 1);
    // F[pos*(m+1)+k] = dalla casella pos, con k serie già messe, si può completare la linea?
    const W = m + 1;
    const F = new Uint8Array((n + 2) * W);
    for (let pos = n; pos >= 0; pos--) {
      for (let k = m; k >= 0; k--) {
        let ok = 0;
        if (k === m) ok = noOneFrom(pos) ? 1 : 0;
        else {
          if (pos < n && line[pos] !== 1 && F[(pos + 1) * W + k]) ok = 1;
          if (!ok && blockFits(pos, clues[k])) {
            const end = pos + clues[k];
            const next = end === n ? n : end + 1;
            if (F[next * W + k + 1]) ok = 1;
          }
        }
        F[pos * W + k] = ok;
      }
    }
    if (!F[0]) return null;
    // seconda passata in avanti: segno cosa è possibile in ogni casella
    const reach = new Uint8Array((n + 2) * W);
    const canFill = new Uint8Array(n), canEmpty = new Uint8Array(n);
    reach[0] = 1;
    for (let pos = 0; pos <= n; pos++) {
      for (let k = 0; k <= m; k++) {
        if (!reach[pos * W + k] || !F[pos * W + k]) continue;
        if (k === m) { for (let i = pos; i < n; i++) canEmpty[i] = 1; continue; }
        if (pos < n && line[pos] !== 1 && F[(pos + 1) * W + k]) {
          canEmpty[pos] = 1;
          reach[(pos + 1) * W + k] = 1;
        }
        if (blockFits(pos, clues[k])) {
          const end = pos + clues[k];
          const next = end === n ? n : end + 1;
          if (F[next * W + k + 1]) {
            for (let i = pos; i < end; i++) canFill[i] = 1;
            if (end < n) canEmpty[end] = 1;
            reach[next * W + k + 1] = 1;
          }
        }
      }
    }
    const out = line.slice();
    for (let i = 0; i < n; i++) {
      if (canFill[i] && !canEmpty[i]) out[i] = 1;
      else if (canEmpty[i] && !canFill[i]) out[i] = 0;
      else if (!canFill[i] && !canEmpty[i]) return null;
    }
    return out;
  }

  // lineSolve(rowClues, colClues) → { ok, grid, steps }
  // Ripete righe e colonne finché qualcosa cambia. ok = tutte le caselle decise senza contraddizioni.
  // grid: 1 piena, 0 vuota, -1 ancora ignota. steps = quante linee hanno portato novità.
  function lineSolve(rowClues, colClues) {
    const h = rowClues.length, w = colClues.length;
    const grid = new Array(w * h).fill(-1);
    const dirtyRow = new Uint8Array(h).fill(1), dirtyCol = new Uint8Array(w).fill(1);
    let steps = 0, contradiction = false, again = true;
    while (again && !contradiction) {
      again = false;
      for (let y = 0; y < h && !contradiction; y++) {
        if (!dirtyRow[y]) continue;
        dirtyRow[y] = 0;
        const line = [];
        for (let x = 0; x < w; x++) line.push(grid[y * w + x]);
        const res = solveLine(line, rowClues[y]);
        if (!res) { contradiction = true; break; }
        let changed = false;
        for (let x = 0; x < w; x++) {
          if (res[x] !== line[x]) { grid[y * w + x] = res[x]; dirtyCol[x] = 1; changed = true; }
        }
        if (changed) { steps++; again = true; }
      }
      for (let x = 0; x < w && !contradiction; x++) {
        if (!dirtyCol[x]) continue;
        dirtyCol[x] = 0;
        const line = [];
        for (let y = 0; y < h; y++) line.push(grid[y * w + x]);
        const res = solveLine(line, colClues[x]);
        if (!res) { contradiction = true; break; }
        let changed = false;
        for (let y = 0; y < h; y++) {
          if (res[y] !== line[y]) { grid[y * w + x] = res[y]; dirtyRow[y] = 1; changed = true; }
        }
        if (changed) { steps++; again = true; }
      }
    }
    const ok = !contradiction && grid.every(v => v !== -1);
    return { ok, grid, steps, contradiction };
  }

  // ---------- disegni → puzzle ----------
  function build(pic) {
    const h = pic.rows.length, w = pic.rows[0].length;
    const mask = [], colors = [];
    for (let y = 0; y < h; y++) {
      const row = pic.rows[y];
      if (row.length !== w) throw new Error('Disegno «' + pic.id + '»: riga ' + y + ' lunga ' + row.length);
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.') { mask.push(0); colors.push(null); }
        else {
          if (!pic.palette[ch]) throw new Error('Disegno «' + pic.id + '»: lettera senza colore ' + ch);
          mask.push(1); colors.push(pic.palette[ch]);
        }
      }
    }
    const { rowClues, colClues } = cluesOf(mask, w, h);
    return { id: pic.id, w, h, name: pic.name, mask, colors, rowClues, colClues };
  }

  // Controlla tutta la libreria: per ogni disegno dice se il risolutore lo chiude,
  // quanto è pieno e quanti colori usa.
  function checkLibrary() {
    const out = {};
    for (const level of Object.keys(LIBRARY)) {
      out[level] = LIBRARY[level].map(pic => {
        const p = build(pic);
        const size = LEVELS[level].size;
        const solve = lineSolve(p.rowClues, p.colClues);
        const same = solve.ok && solve.grid.every((v, i) => v === p.mask[i]);
        const filled = p.mask.reduce((a, b) => a + b, 0) / p.mask.length;
        const colours = new Set(p.colors.filter(Boolean)).size;
        return {
          id: p.id, name: p.name, ok: same && p.w === size && p.h === size,
          sizeOk: p.w === size && p.h === size, solved: same, filled, colours,
          grid: solve.grid, puzzle: p,
        };
      });
    }
    return out;
  }

  // Libreria buona per livello (solo i disegni che il risolutore chiude), calcolata una volta sola.
  const cache = {};
  function library(level) {
    if (!cache[level]) {
      cache[level] = LIBRARY[level].map(build).filter(p => {
        const s = lineSolve(p.rowClues, p.colClues);
        return s.ok && s.grid.every((v, i) => v === p.mask[i]) && p.w === LEVELS[level].size;
      });
    }
    return cache[level];
  }

  // ---------- generatore ----------
  // generate(seme, livello) → { w, h, name, mask, colors, rowClues, colClues }
  // Con una data il disegno scorre la libreria giorno per giorno (mai lo stesso due giorni di fila);
  // con un altro seme lo sceglie dal seme.
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const lib = library(levelName);
    const day = dayNumber(seed);
    let index;
    if (day != null) {
      // ordine fisso della libreria, rimescolato una volta per livello, così non segue l'ordine di scrittura
      const order = shuffle(lib.map((_, i) => i), rng('disegno-ordine|' + levelName));
      index = order[((day % lib.length) + lib.length) % lib.length];
    } else {
      index = Math.floor(rng('disegno|' + levelName + '|' + seed)() * lib.length);
    }
    const p = lib[index];
    return {
      seed: String(seed), level: levelName, id: p.id,
      w: p.w, h: p.h, name: p.name,
      mask: p.mask.slice(),
      colors: p.colors.slice(),
      rowClues: p.rowClues.map(r => r.slice()),
      colClues: p.colClues.map(c => c.slice()),
    };
  }

  // Risolto: le caselle piene del giocatore sono esattamente quelle del disegno.
  // Qualsiasi valore diverso da 1/true (vuoto, crocetta, segno) conta come non pieno.
  function isSolved(playerGrid, puzzle) {
    const mask = puzzle.mask;
    if (!playerGrid || playerGrid.length !== mask.length) return false;
    for (let i = 0; i < mask.length; i++) {
      const filled = playerGrid[i] === 1 || playerGrid[i] === true;
      if (filled !== (mask[i] === 1)) return false;
    }
    return true;
  }

  // Anteprima testuale di un disegno (per controllarlo a occhio nel terminale).
  function ascii(puzzleOrPic) {
    if (puzzleOrPic.rows) return puzzleOrPic.rows.join('\n');
    const { w, h, mask } = puzzleOrPic;
    const lines = [];
    for (let y = 0; y < h; y++) {
      let s = '';
      for (let x = 0; x < w; x++) s += mask[y * w + x] ? '██' : '··';
      lines.push(s);
    }
    return lines.join('\n');
  }

  const api = {
    LEVELS, COLORS: C, LIBRARY,
    rng, hashString, shuffle, dayNumber,
    cluesOf, solveLine, lineSolve, isSolved,
    library, checkLibrary, ascii,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Disegno = api;
})(typeof window !== 'undefined' ? window : globalThis);
