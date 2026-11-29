// Sagoma — motore del rompicapo dei pezzi (polimini), prototipo, solo logica
// Regola: riempi la sagoma con tutti i pezzi, senza avanzi. I pezzi si girano di 90° ma non si capovolgono.
//
// Le sagome sono i disegni di Disegno nascosto (motori/disegno.js): si tengono solo quelli con la maschera
// tutta collegata (4-vicinanza), quindi senza pezzetti isolati. La sagoma viene divisa in pezzi con una
// crescita guidata dal seme: si parte sempre dalla casella libera più «stretta» (meno vicine libere),
// così punte e angoli vengono assorbiti subito, e dopo ogni pezzo si controlla che il resto si possa
// ancora dividere. Fra molti tentativi si tiene il primo senza pezzi uguali (a meno di una rotazione).
// Vale come soluzione qualsiasi copertura completa senza sovrapposizioni, non solo quella generata.
//
// Convenzioni:
//  - la casella (riga y, colonna x) ha indice y*w + x; mask: 1 = piena (dentro la sagoma), 0 = fuori
//  - un pezzo è una lista di caselle [x, y] normalizzata (x e y minimi = 0), ordinata per riga e colonna
//  - rotazione = quarti di giro in senso orario sullo schermo (y verso il basso): (x, y) → (h-1-y, x)
//  - ogni pezzo di P.pieces è già nella posizione di partenza del vassoio (rotazione 0 per l'interfaccia);
//    sol = { rot, x, y }: girandolo di rot quarti e spostandolo in (x, y) cade nella divisione generata
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il puzzle del giorno è uguale per tutti
//
// Uso nel browser: <script src="disegno.js"></script><script src="sagoma.js"></script> → oggetto globale `Sagoma`.
// Uso in Node: const Sagoma = require('./sagoma.js') (carica da solo ./disegno.js).

(function (root) {
  'use strict';

  const Disegno = typeof module !== 'undefined' && module.exports ? require('./disegno.js') : root.Disegno;
  if (!Disegno) throw new Error('Sagoma: serve disegno.js, caricato prima di sagoma.js');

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

  // ---------- livelli ----------
  // from: da quali livelli di Disegno nascosto prendere le sagome (8×8, 10×10, 12×12)
  // pieces: quanti pezzi; min/max: caselle per pezzo; side: lato massimo del riquadro di un pezzo
  // tries: quante divisioni complete provare al massimo per trovarne una senza pezzi uguali
  const LEVELS = {
    facile: { from: ['facile'], pieces: [5, 6], min: 4, max: 7, side: 4, tries: 300 },
    medio: { from: ['facile', 'medio'], pieces: [7, 9], min: 4, max: 8, side: 4, tries: 300 },
    difficile: { from: ['medio', 'difficile'], pieces: [10, 12], min: 4, max: 9, side: 4, tries: 300 },
  };
  // A ogni livello il disegno del giorno è diverso da quello del livello prima (condividono delle sagome).
  const BELOW = { medio: 'facile', difficile: 'medio' };

  // ---------- caselle e pezzi ----------
  const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];

  // Parti collegate (4-vicinanza) delle caselle piene: elenco delle grandezze.
  function components(mask, w, h) {
    const seen = new Uint8Array(w * h), sizes = [];
    for (let i = 0; i < w * h; i++) {
      if (!mask[i] || seen[i]) continue;
      const stack = [i]; seen[i] = 1; let n = 0;
      while (stack.length) {
        const c = stack.pop(); n++;
        const x = c % w, y = (c / w) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (mask[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
        }
      }
      sizes.push(n);
    }
    return sizes;
  }

  function normalize(cells) {
    let mx = Infinity, my = Infinity;
    for (const [x, y] of cells) { if (x < mx) mx = x; if (y < my) my = y; }
    return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }
  function dims(cells) {
    let w = 0, h = 0;
    for (const [x, y] of cells) { if (x + 1 > w) w = x + 1; if (y + 1 > h) h = y + 1; }
    return [w, h];
  }
  // Un quarto di giro in senso orario (sullo schermo): (x, y) → (h-1-y, x).
  function rotate1(cells) {
    const h = dims(cells)[1];
    return normalize(cells.map(([x, y]) => [h - 1 - y, x]));
  }
  function rotateCells(cells, k) {
    k = ((k % 4) + 4) % 4;
    let c = normalize(cells);
    for (let t = 0; t < k; t++) c = rotate1(c);
    return c;
  }
  const keyOf = cells => cells.map(([x, y]) => x + ',' + y).join(' ');
  // Forma «a meno di una rotazione» (niente capovolgimenti): la più piccola delle quattro scritture.
  function shapeKey(cells) {
    let best = null;
    for (let k = 0; k < 4; k++) { const s = keyOf(rotateCells(cells, k)); if (best === null || s < best) best = s; }
    return best;
  }
  // Quante posizioni diverse ha un pezzo girandolo: 1 (quadrato), 2 (simmetrico a mezzo giro) o 4.
  function orientations(cells) {
    const set = new Set();
    for (let k = 0; k < 4; k++) set.add(keyOf(rotateCells(cells, k)));
    return set.size;
  }
  function isConnectedCells(cells) {
    const set = new Set(cells.map(([x, y]) => x + ',' + y));
    const stack = [cells[0]], seen = new Set([cells[0][0] + ',' + cells[0][1]]);
    while (stack.length) {
      const [x, y] = stack.pop();
      for (let d = 0; d < 4; d++) {
        const k = (x + DX[d]) + ',' + (y + DY[d]);
        if (set.has(k) && !seen.has(k)) { seen.add(k); stack.push([x + DX[d], y + DY[d]]); }
      }
    }
    return seen.size === cells.length;
  }

  // Caselle (indici) occupate dal pezzo girato di rot e messo con l'angolo in alto a sinistra in (x, y);
  // null se esce dalla griglia w×h.
  function cellsAt(cells, rot, x, y, w, h) {
    const out = [];
    for (const [cx, cy] of rotateCells(cells, rot)) {
      const gx = x + cx, gy = y + cy;
      if (gx < 0 || gy < 0 || gx >= w || gy >= h) return null;
      out.push(gy * w + gx);
    }
    return out;
  }
  // Il pezzo sta lì? Tutte le caselle dentro la sagoma e libere (occ[i] < 0 oppure uguale a ignore).
  function fits(P, occ, cells, rot, x, y, ignore) {
    const idx = cellsAt(cells, rot, x, y, P.w, P.h);
    if (!idx) return false;
    for (const i of idx) {
      if (!P.mask[i]) return false;
      if (occ && occ[i] >= 0 && occ[i] !== ignore) return false;
    }
    return true;
  }

  // Risolto: places[k] = { rot, x, y } per ogni pezzo; tutti posati, dentro la sagoma, senza sovrapposizioni,
  // e ogni casella della sagoma coperta. Qualsiasi copertura completa va bene.
  function isSolved(P, places) {
    if (!places || places.length !== P.pieces.length) return false;
    const cover = new Int16Array(P.w * P.h).fill(-1);
    for (let k = 0; k < places.length; k++) {
      const pl = places[k];
      if (!pl) return false;
      const idx = cellsAt(P.pieces[k].cells, pl.rot, pl.x, pl.y, P.w, P.h);
      if (!idx) return false;
      for (const i of idx) {
        if (!P.mask[i] || cover[i] >= 0) return false;
        cover[i] = k;
      }
    }
    for (let i = 0; i < P.mask.length; i++) if (P.mask[i] && cover[i] < 0) return false;
    return true;
  }

  // ---------- libreria delle sagome ----------
  const libCache = {};
  function library(level) {
    const levelName = LEVELS[level] ? level : 'medio';
    if (!libCache[levelName]) {
      const out = [];
      for (const src of LEVELS[levelName].from) {
        for (const p of Disegno.library(src)) {
          const parts = components(p.mask, p.w, p.h);
          if (parts.length === 1) out.push(p);
        }
      }
      libCache[levelName] = out;
    }
    return libCache[levelName];
  }
  const picKey = p => p.w + 'x' + p.h + ':' + p.id;

  // Il disegno del giorno. Con una data: la libreria viene rimescolata a blocchi di tanti giorni quanti
  // sono i disegni, così dentro un blocco non si ripete mai e col tempo escono tutti, qualunque sia il
  // passo con cui Sagoma torna nel calendario. Con un altro seme lo sceglie dal seme.
  function pickIndex(seed, levelName) {
    const lib = library(levelName), n = lib.length;
    const day = dayNumber(seed);
    let index;
    if (day != null) {
      const block = Math.floor(day / n), pos = ((day % n) + n) % n;
      const order = shuffle(lib.map((_, i) => i), rng('sagoma-ordine|' + levelName + '|' + block));
      index = order[pos];
    } else {
      index = Math.floor(rng('sagoma-disegno|' + levelName + '|' + seed)() * n);
    }
    const below = BELOW[levelName];
    if (below && n > 1) {
      const other = library(below)[pickIndex(seed, below)];
      if (picKey(lib[index]) === picKey(other)) index = (index + 1) % n;
    }
    return index;
  }

  // ---------- divisione in pezzi ----------
  // Il resto (caselle libere) si può ancora dividere in rem pezzi da min a max caselle?
  // Ogni parte collegata deve avere almeno min caselle e insieme devono poter fare esattamente rem pezzi.
  function feasible(owner, w, h, rem, L, seen) {
    seen.fill(0);
    let lo = 0, hi = 0, any = false;
    for (let i = 0; i < w * h; i++) {
      if (owner[i] !== -1 || seen[i]) continue;
      any = true;
      const stack = [i]; seen[i] = 1; let n = 0;
      while (stack.length) {
        const c = stack.pop(); n++;
        const x = c % w, y = (c / w) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (owner[j] === -1 && !seen[j]) { seen[j] = 1; stack.push(j); }
        }
      }
      if (n < L.min) return false;
      lo += Math.ceil(n / L.max);
      hi += Math.floor(n / L.min);
    }
    if (!any) return rem === 0;
    return lo <= rem && rem <= hi;
  }

  function freeNeighbours(owner, w, h, c) {
    const x = c % w, y = (c / w) | 0;
    let n = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && owner[ny * w + nx] === -1) n++;
    }
    return n;
  }

  // La casella libera più stretta (meno vicine libere); a pari merito decide il seme.
  function tightest(owner, w, h, r) {
    let best = -1, bestN = 9, bestT = 2;
    for (let i = 0; i < w * h; i++) {
      if (owner[i] !== -1) continue;
      const n = freeNeighbours(owner, w, h, i), t = r();
      if (n < bestN || (n === bestN && t < bestT)) { best = i; bestN = n; bestT = t; }
    }
    return best;
  }

  // Fa crescere un pezzo di s caselle da start dentro le caselle libere, restando in un riquadro side×side.
  // Preferisce le caselle che toccano già il pezzo su più lati (pezzi raccolti) e quelle che altrimenti
  // resterebbero chiuse (nessuna o una sola vicina libera).
  function grow(owner, w, h, start, s, side, r) {
    const cells = [start], inP = new Set([start]);
    let x0 = start % w, x1 = x0, y0 = (start / w) | 0, y1 = y0;
    while (cells.length < s) {
      const cand = [], wt = [];
      const seenC = new Set();
      for (const c of cells) {
        const cx = c % w, cy = (c / w) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = cx + DX[d], ny = cy + DY[d];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (owner[j] !== -1 || inP.has(j) || seenC.has(j)) continue;
          seenC.add(j);
          if (Math.max(x1, nx) - Math.min(x0, nx) + 1 > side || Math.max(y1, ny) - Math.min(y0, ny) + 1 > side) continue;
          let nIn = 0, nFree = 0;
          for (let e = 0; e < 4; e++) {
            const mx = nx + DX[e], my = ny + DY[e];
            if (mx < 0 || my < 0 || mx >= w || my >= h) continue;
            const m = my * w + mx;
            if (inP.has(m)) nIn++;
            else if (owner[m] === -1) nFree++;
          }
          cand.push(j);
          wt.push((nIn >= 3 ? 3 : nIn === 2 ? 2.2 : 1) * (nFree === 0 ? 6 : nFree === 1 ? 1.8 : 1));
        }
      }
      if (!cand.length) return null;
      let tot = 0;
      for (const v of wt) tot += v;
      let pick = r() * tot, k = 0;
      while (k < cand.length - 1 && pick >= wt[k]) { pick -= wt[k]; k++; }
      const j = cand[k];
      cells.push(j); inP.add(j);
      const jx = j % w, jy = (j / w) | 0;
      if (jx < x0) x0 = jx; if (jx > x1) x1 = jx; if (jy < y0) y0 = jy; if (jy > y1) y1 = jy;
    }
    return cells;
  }

  // Un tentativo di divisione completa in k pezzi: elenco di pezzi (indici delle caselle) oppure null.
  function carve(mask, w, h, total, k, L, r) {
    const owner = new Int16Array(w * h);
    for (let i = 0; i < w * h; i++) owner[i] = mask[i] ? -1 : -2;
    const seen = new Uint8Array(w * h);
    const pieces = [];
    let free = total;
    for (let p = 0; p < k; p++) {
      const left = k - p;
      const lo = Math.max(L.min, free - (left - 1) * L.max);
      const hi = Math.min(L.max, free - (left - 1) * L.min);
      if (lo > hi) return null;
      let done = null;
      for (let t = 0; t < 14 && !done; t++) {
        const avg = free / left;
        const s = Math.max(lo, Math.min(hi, Math.round(avg + (r() + r() - 1) * 1.6)));
        const start = tightest(owner, w, h, r);
        const cells = grow(owner, w, h, start, s, L.side, r);
        if (!cells) continue;
        for (const c of cells) owner[c] = p;
        if (feasible(owner, w, h, left - 1, L, seen)) done = cells;
        else for (const c of cells) owner[c] = -1;
      }
      if (!done) return null;
      pieces.push(done);
      free -= done.length;
    }
    return free === 0 ? pieces : null;
  }

  // ---------- generatore ----------
  // generate(seme, livello) → {
  //   seed, level, id, name, w, h, mask, colors, total,
  //   pieces: [{ cells, w, h, size, shape, orientations, sol: { rot, x, y } }],
  //   solution: indice del pezzo per ogni casella (-1 fuori), duplicates: quante coppie di pezzi uguali
  // }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const lib = library(levelName);
    if (!lib.length) throw new Error('Sagoma: nessuna sagoma per il livello ' + levelName);
    const pic = lib[pickIndex(seed, levelName)];
    const { w, h, mask } = pic;
    const total = mask.reduce((a, b) => a + b, 0);
    const r = rng('sagoma|' + levelName + '|' + seed);

    // quanti pezzi: fra quelli possibili, preferisco una media comoda (né tutti minimi né tutti massimi)
    const counts = [];
    for (let k = L.pieces[0]; k <= L.pieces[1]; k++) if (k * L.min <= total && total <= k * L.max) counts.push(k);
    if (!counts.length) throw new Error('Sagoma: «' + pic.name + '» (' + total + ' caselle) non si divide in ' + L.pieces.join('–') + ' pezzi');
    const comfy = counts.filter(k => total / k >= L.min + 0.6 && total / k <= L.max - 0.3);
    const mid = (L.min + L.max) / 2;
    const pool = comfy.length ? comfy : [counts.slice().sort((a, b) => Math.abs(total / a - mid) - Math.abs(total / b - mid))[0]];
    const first = pool[Math.floor(r() * pool.length)];
    // se con quel numero non si trova una divisione, provo gli altri numeri possibili
    const tryCounts = [first, ...pool.filter(c => c !== first), ...counts.filter(c => !pool.includes(c))];

    // tanti tentativi con lo stesso generatore: tengo il primo senza pezzi uguali, se no il migliore
    let best = null, bestDup = Infinity;
    for (const k of tryCounts) {
      for (let a = 0; a < L.tries && bestDup > 0; a++) {
        if (a === 80 && !best) break; // con questo numero di pezzi non viene: passo al prossimo
        const res = carve(mask, w, h, total, k, L, r);
        if (!res) continue;
        const keys = res.map(cells => shapeKey(cells.map(c => [c % w, (c / w) | 0])));
        const dup = keys.length - new Set(keys).size;
        if (dup < bestDup) { best = res; bestDup = dup; }
      }
      if (best) break;
    }
    if (!best) throw new Error('Sagoma: divisione in ' + tryCounts.join(' o ') + ' pezzi non trovata per «' + pic.name + '» (' + seed + ', ' + levelName + ')');

    // ordine del vassoio rimescolato e rotazione di partenza a caso, mai già quella giusta
    const order = shuffle(best.map((_, i) => i), r);
    const solution = new Array(w * h).fill(-1);
    const pieces = order.map((src, idx) => {
      const abs = best[src].map(c => [c % w, (c / w) | 0]);
      for (const c of best[src]) solution[c] = idx;
      let mx = Infinity, my = Infinity;
      for (const [x, y] of abs) { if (x < mx) mx = x; if (y < my) my = y; }
      const solved = normalize(abs);
      const o = orientations(solved);
      let t = 0;
      if (o === 4) t = 1 + Math.floor(r() * 3);
      else if (o === 2) t = r() < 0.5 ? 1 : 3;
      const cells = rotateCells(solved, t);
      const [pw, ph] = dims(cells);
      return {
        cells, w: pw, h: ph, size: cells.length,
        shape: shapeKey(cells), orientations: o,
        sol: { rot: (4 - t) % 4, x: mx, y: my },
      };
    });

    return {
      seed: String(seed), level: levelName, id: pic.id, name: pic.name,
      w, h, mask: mask.slice(), colors: pic.colors.slice(), total,
      pieces, solution, duplicates: bestDup,
    };
  }

  // Le posizioni della divisione generata, nel formato di isSolved.
  function solutionPlaces(P) { return P.pieces.map(p => ({ rot: p.sol.rot, x: p.sol.x, y: p.sol.y })); }

  // Anteprima testuale della divisione (una lettera per pezzo), per controllarla a occhio nel terminale.
  function ascii(P) {
    const lines = [];
    for (let y = 0; y < P.h; y++) {
      let s = '';
      for (let x = 0; x < P.w; x++) {
        const k = P.solution[y * P.w + x];
        s += k < 0 ? '· ' : String.fromCharCode(65 + k) + ' ';
      }
      lines.push(s);
    }
    return lines.join('\n');
  }

  const api = {
    LEVELS,
    rng, hashString, shuffle, dayNumber,
    components, normalize, dims, rotateCells, shapeKey, orientations, isConnectedCells,
    cellsAt, fits, isSolved, solutionPlaces,
    library, ascii,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sagoma = api;
})(typeof window !== 'undefined' ? window : globalThis);
