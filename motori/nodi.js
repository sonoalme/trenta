// Nodi — motore del rompicapo del groviglio (prototipo, solo logica, niente interfaccia)
// Regola: trascina i nodi finché nessun filo ne incrocia un altro.
// Ogni puzzle nasce da una FIGURA BERSAGLIO già bella e senza incroci (mandala, ragnatela,
// stella, reticolo, esagono): quando il giocatore risolve, l'interfaccia può far scivolare
// i nodi nelle posizioni della figura per il finale.
//
// Convenzioni:
//  - posizioni normalizzate tra 0 e 1 (x verso destra, y verso il basso), con un margine
//  - edges = coppie di indici di nodi [a, b] con a < b
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il puzzle del giorno è uguale per tutti
//
// Uso nel browser: <script src="nodi.js"></script> → oggetto globale `Nodi`.
// Uso in Node: const Nodi = require('./nodi.js').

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
  function range(n) { return Array.from({ length: n }, (_, i) => i); }
  function pick(arr, r) { return arr[Math.floor(r() * arr.length)]; }

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  const TAU = Math.PI * 2;
  const MARGIN = 0.08; // margine attorno alla figura (in unità normalizzate)

  // ---------- costruttore di grafi ----------
  function makeGraph() {
    const pts = [], edges = [], seen = new Set();
    return {
      pts, edges,
      node(x, y) { pts.push({ x, y }); return pts.length - 1; },
      edge(a, b) {
        if (a === b) return;
        const lo = Math.min(a, b), hi = Math.max(a, b);
        const k = lo + ',' + hi;
        if (seen.has(k)) return;
        seen.add(k);
        edges.push([lo, hi]);
      },
    };
  }
  function polar(rad, ang) { return [rad * Math.cos(ang), rad * Math.sin(ang)]; }
  const UP = -Math.PI / 2; // un vertice puntato verso l'alto (y cresce verso il basso)

  // ---------- famiglie di figure ----------

  // Mandala: anelli concentrici di k nodi, ognuno ruotato di mezzo passo rispetto al precedente,
  // collegati a triangoli; centro facoltativo collegato all'anello interno.
  function mandala(o) {
    const { k, rings, centre } = o;
    const g = makeGraph();
    // il rapporto tra raggi garantisce che i triangoli tra anelli non si sovrappongano
    const q = Math.max(1.5, 1.3 / Math.cos(Math.PI / k));
    const rad = [];
    let rr = 1;
    for (let r = 0; r < rings; r++) { rad.push(rr); rr *= q; }
    const ids = [];
    for (let r = 0; r < rings; r++) {
      ids.push([]);
      const off = (r % 2) * Math.PI / k;
      for (let t = 0; t < k; t++) {
        const [x, y] = polar(rad[r], UP + TAU * t / k + off);
        ids[r].push(g.node(x, y));
      }
    }
    let c = -1;
    if (centre) c = g.node(0, 0);
    for (let r = 0; r < rings; r++) {
      for (let t = 0; t < k; t++) g.edge(ids[r][t], ids[r][(t + 1) % k]);
      if (r + 1 < rings) {
        for (let t = 0; t < k; t++) {
          g.edge(ids[r][t], ids[r + 1][t]);
          // anello pari → il vicino esterno «precedente», anello dispari → il «successivo»
          const other = r % 2 === 0 ? (t - 1 + k) % k : (t + 1) % k;
          g.edge(ids[r][t], ids[r + 1][other]);
        }
      }
    }
    if (centre) for (let t = 0; t < k; t++) g.edge(c, ids[0][t]);
    return { g, name: 'mandala a ' + k + ' petali', radial: true };
  }

  // Ragnatela: centro, raggi e anelli allineati; tra due anelli ogni quadrilatero ha una diagonale
  // che gira sempre nello stesso verso (effetto girandola).
  function ragnatela(o) {
    const { k, rings } = o;
    const g = makeGraph();
    const c = g.node(0, 0);
    const ids = [];
    for (let r = 0; r < rings; r++) {
      ids.push([]);
      for (let t = 0; t < k; t++) {
        const [x, y] = polar((r + 1) / rings, UP + TAU * t / k);
        ids[r].push(g.node(x, y));
      }
    }
    for (let t = 0; t < k; t++) g.edge(c, ids[0][t]);
    for (let r = 0; r < rings; r++) {
      for (let t = 0; t < k; t++) {
        g.edge(ids[r][t], ids[r][(t + 1) % k]);
        if (r + 1 < rings) {
          g.edge(ids[r][t], ids[r + 1][t]);
          g.edge(ids[r][t], ids[r + 1][(t + 1) % k]);
        }
      }
    }
    return { g, name: rings === 1 ? 'ruota a ' + k + ' raggi' : 'ragnatela a ' + k + ' raggi', radial: true };
  }

  // Stella: k punte e k valli alternate, con il centro.
  // Variante «poligono»: le valli formano un poligono e il centro è legato alle valli.
  // Variante «raggi»: il centro è legato a tutte le punte e a tutte le valli.
  function stella(o) {
    const { k, variant } = o;
    const g = makeGraph();
    const inner = k === 3 ? 0.5 : (k <= 5 ? 0.45 : 0.55);
    const tips = [], valleys = [];
    for (let t = 0; t < k; t++) {
      const [x, y] = polar(1, UP + TAU * t / k);
      tips.push(g.node(x, y));
    }
    for (let t = 0; t < k; t++) {
      const [x, y] = polar(inner, UP + TAU * t / k + Math.PI / k);
      valleys.push(g.node(x, y));
    }
    const c = g.node(0, 0);
    for (let t = 0; t < k; t++) {
      g.edge(tips[t], valleys[t]);
      g.edge(valleys[t], tips[(t + 1) % k]);
      g.edge(c, valleys[t]);
      if (variant === 'poligono') g.edge(valleys[t], valleys[(t + 1) % k]);
      else g.edge(c, tips[t]);
    }
    const nomi = { 3: 'tre', 4: 'quattro', 5: 'cinque', 6: 'sei', 7: 'sette', 8: 'otto' };
    return { g, name: 'stella a ' + nomi[k] + ' punte', radial: true };
  }

  // Reticolo: griglia di righe×colonne con una diagonale in ogni quadretto, orientata verso il centro
  // (come le bandiere a croce); i quadretti sugli assi seguono una simmetria di mezzo giro.
  function reticolo(o) {
    const { rows, cols } = o;
    const g = makeGraph();
    const id = (r, c) => r * cols + c;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g.node(c, r);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (c + 1 < cols) g.edge(id(r, c), id(r, c + 1));
      if (r + 1 < rows) g.edge(id(r, c), id(r + 1, c));
    }
    // centro dei quadretti: (rows-2)/2, (cols-2)/2
    const cr = (rows - 2) / 2, cc = (cols - 2) / 2;
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
      const dr = r - cr, dc = c - cc;
      let back; // true = «\» (dall'alto a sinistra al basso a destra), false = «/»
      if (dr * dc > 0) back = true;
      else if (dr * dc < 0) back = false;
      else back = (dr + dc) % 2 === 0 ? false : true; // sugli assi: alternate, simmetriche di mezzo giro
      if (back) g.edge(id(r, c), id(r + 1, c + 1));
      else g.edge(id(r, c + 1), id(r + 1, c));
    }
    return { g, name: 'reticolo ' + rows + '×' + cols, radial: false };
  }

  // Esagono: figure dal reticolo triangolare.
  //  - 'diamante' (8 nodi): esagono con due nodi interni, triangolato con simmetria di mezzo giro
  //  - 'sei punte' (12 nodi): esagono interno con sei punte a triangolo e un triangolo dentro
  //  - 'grande' (18 nodi): esagono di lato 2 senza il centro, con un triangolo nell'esagono interno
  function esagono(o) {
    const g = makeGraph();
    const v = o.variant;
    if (v === 'diamante') {
      const hex = [];
      for (let t = 0; t < 6; t++) { const [x, y] = polar(1, TAU * t / 6); hex.push(g.node(x, y)); }
      const d = 0.36;
      const a = g.node(-d, 0), b = g.node(d, 0);
      for (let t = 0; t < 6; t++) g.edge(hex[t], hex[(t + 1) % 6]);
      g.edge(a, b);
      // b verso i vertici a 0°, 60°, 300°; a verso 120°, 180°, 240°
      g.edge(b, hex[0]); g.edge(b, hex[1]); g.edge(b, hex[5]);
      g.edge(a, hex[2]); g.edge(a, hex[3]); g.edge(a, hex[4]);
      // diagonali dei due quadrilateri, simmetriche di mezzo giro
      g.edge(b, hex[2]); g.edge(a, hex[5]);
      return { g, name: 'esagono a diamante', radial: true };
    }
    if (v === 'sei punte') {
      const hex = [], tips = [];
      for (let t = 0; t < 6; t++) { const [x, y] = polar(1, UP + TAU * t / 6 + Math.PI / 6); hex.push(g.node(x, y)); }
      for (let t = 0; t < 6; t++) { const [x, y] = polar(Math.sqrt(3), UP + TAU * t / 6); tips.push(g.node(x, y)); }
      for (let t = 0; t < 6; t++) {
        g.edge(hex[t], hex[(t + 1) % 6]);
        // la punta t sta tra il vertice t-1 e il vertice t
        g.edge(tips[t], hex[t]);
        g.edge(tips[t], hex[(t + 5) % 6]);
      }
      g.edge(hex[0], hex[2]); g.edge(hex[2], hex[4]); g.edge(hex[4], hex[0]);
      return { g, name: 'esagono a sei punte', radial: true };
    }
    // 'grande': coordinate del reticolo triangolare (a, b) → x = a + b/2, y = b·√3/2
    const H = Math.sqrt(3) / 2;
    const key = (a, b) => a + ',' + b;
    const at = new Map();
    const ring = (a, b) => Math.max(Math.abs(a), Math.abs(b), Math.abs(a + b));
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const rr = ring(a, b);
      if (rr === 0 || rr > 2) continue; // niente centro
      at.set(key(a, b), g.node(a + b / 2, b * H));
    }
    const isCorner = (a, b) => ring(a, b) === 2 && (a === 0 || b === 0 || a + b === 0);
    const nb = [[1, 0], [0, 1], [-1, 1]];
    for (const [k0, id0] of at) {
      const [a, b] = k0.split(',').map(Number);
      for (const [da, db] of nb) {
        const k1 = key(a + da, b + db);
        if (!at.has(k1)) continue;
        const r0 = ring(a, b), r1 = ring(a + da, b + db);
        // gli angoli esterni restano legati solo al bordo: la figura respira di più
        if (r0 !== r1 && (isCorner(a, b) || isCorner(a + da, b + db))) continue;
        g.edge(id0, at.get(k1));
      }
    }
    // triangolo dentro l'esagono interno (vertici alternati)
    const inner = [[1, 0], [-1, 1], [0, -1]].map(([a, b]) => at.get(key(a, b)));
    g.edge(inner[0], inner[1]); g.edge(inner[1], inner[2]); g.edge(inner[2], inner[0]);
    return { g, name: 'grande esagono', radial: true };
  }

  // Opzioni di ogni famiglia per livello (il numero di nodi è indicato a fianco).
  const FAMILIES = {
    mandala: {
      build: mandala,
      facile: [{ k: 3, rings: 2, centre: true } /* 7 */, { k: 4, rings: 2, centre: false } /* 8 */],
      medio: [{ k: 5, rings: 2, centre: true } /* 11 */, { k: 6, rings: 2, centre: false } /* 12 */],
      difficile: [{ k: 8, rings: 2, centre: true } /* 17 */, { k: 6, rings: 3, centre: false } /* 18 */, { k: 5, rings: 3, centre: true } /* 16 */],
    },
    ragnatela: {
      build: ragnatela,
      facile: [{ k: 6, rings: 1 } /* 7 */, { k: 7, rings: 1 } /* 8 */],
      medio: [{ k: 5, rings: 2 } /* 11 */],
      difficile: [{ k: 8, rings: 2 } /* 17 */, { k: 5, rings: 3 } /* 16 */],
    },
    stella: {
      build: stella,
      facile: [{ k: 3, variant: 'poligono' } /* 7 */, { k: 3, variant: 'raggi' } /* 7 */],
      medio: [{ k: 5, variant: 'poligono' } /* 11 */, { k: 5, variant: 'raggi' } /* 11 */],
      difficile: [{ k: 8, variant: 'poligono' } /* 17 */, { k: 8, variant: 'raggi' } /* 17 */],
    },
    reticolo: {
      build: reticolo,
      facile: [{ rows: 2, cols: 4 } /* 8 */],
      medio: [{ rows: 3, cols: 4 } /* 12 */],
      difficile: [{ rows: 4, cols: 4 } /* 16 */, { rows: 3, cols: 6 } /* 18 */],
    },
    esagono: {
      build: esagono,
      facile: [{ variant: 'diamante' } /* 8 */],
      medio: [{ variant: 'sei punte' } /* 12 */],
      difficile: [{ variant: 'grande' } /* 18 */],
    },
  };
  const FAMILY_NAMES = Object.keys(FAMILIES);
  const LEVELS = { facile: { nodes: [7, 8] }, medio: { nodes: [11, 12] }, difficile: { nodes: [16, 18] } };

  // ---------- geometria ----------
  // Ruota (e se serve specchia) la figura, poi la adatta al quadrato [MARGIN, 1-MARGIN]
  // mantenendo le proporzioni e centrandola.
  function placeFigure(pts, angle, mirror) {
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const p = pts.map(({ x, y }) => {
      if (mirror) x = -x;
      return { x: x * ca - y * sa, y: x * sa + y * ca };
    });
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const q of p) {
      minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
      minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
    }
    const span = Math.max(maxX - minX, maxY - minY) || 1;
    const s = (1 - 2 * MARGIN) / span;
    const ox = 0.5 - (minX + maxX) / 2 * s, oy = 0.5 - (minY + maxY) / 2 * s;
    return p.map(q => ({ x: round6(q.x * s + ox), y: round6(q.y * s + oy) }));
  }
  function round6(v) { return Math.round(v * 1e6) / 1e6; }

  // Tolleranza (in unità normalizzate) sotto cui un nodo è considerato «sopra» un filo:
  // circa mezzo pixel su un campo di gioco largo 400 px.
  const TOL = 1e-3;

  // Distanza con segno del punto p dalla retta a→b (positiva a sinistra), 0 se la retta è degenere.
  function side(a, b, p) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return 0;
    return (dx * (p.y - a.y) - dy * (p.x - a.x)) / len;
  }
  // Il punto p (già quasi allineato con a→b) cade dentro il segmento, estremi compresi con tolleranza?
  function onSegment(a, b, p, tol) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y) <= tol;
    const len = Math.sqrt(len2);
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len; // proiezione in unità di lunghezza
    return t >= -tol && t <= len + tol;
  }
  function sgn(v, tol) { return v > tol ? 1 : (v < -tol ? -1 : 0); }

  // Due segmenti (senza estremi in comune) si toccano o si incrociano?
  // - incrocio vero: ciascun segmento ha gli estremi dai due lati dell'altro
  // - un nodo che sta sopra un filo altrui (entro la tolleranza) conta come incrocio
  // - due fili allineati che si sovrappongono contano come incrocio; allineati ma separati no
  function segmentsCross(p1, p2, p3, p4, tol) {
    const d1 = sgn(side(p3, p4, p1), tol), d2 = sgn(side(p3, p4, p2), tol);
    const d3 = sgn(side(p1, p2, p3), tol), d4 = sgn(side(p1, p2, p4), tol);
    if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    if (d1 === 0 && onSegment(p3, p4, p1, tol)) return true;
    if (d2 === 0 && onSegment(p3, p4, p2, tol)) return true;
    if (d3 === 0 && onSegment(p1, p2, p3, tol)) return true;
    if (d4 === 0 && onSegment(p1, p2, p4, tol)) return true;
    return false;
  }

  // Elenco delle coppie di fili che si incrociano: [[i, j], ...] con i < j indici in edges.
  // I fili che condividono un nodo non contano.
  function crossings(positions, edges, tol) {
    if (tol == null) tol = TOL;
    const out = [];
    for (let i = 0; i < edges.length; i++) {
      const [a, b] = edges[i];
      for (let j = i + 1; j < edges.length; j++) {
        const [c, d] = edges[j];
        if (a === c || a === d || b === c || b === d) continue;
        if (segmentsCross(positions[a], positions[b], positions[c], positions[d], tol)) out.push([i, j]);
      }
    }
    return out;
  }

  // Risolto: nessun incrocio.
  function isSolved(positions, edges, tol) { return crossings(positions, edges, tol).length === 0; }

  // Il grafo è tutto collegato?
  function isConnected(count, edges) {
    const adj = range(count).map(() => []);
    for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
    const seen = new Uint8Array(count);
    const stack = [0];
    seen[0] = 1;
    let n = 1;
    while (stack.length) {
      const v = stack.pop();
      for (const w of adj[v]) if (!seen[w]) { seen[w] = 1; n++; stack.push(w); }
    }
    return n === count;
  }

  // ---------- scelta della famiglia ----------
  // Con una data: ogni blocco di 5 giorni usa le 5 famiglie una volta sola, in ordine mescolato
  // dal numero del blocco; il primo giorno del blocco non ripete l'ultimo del blocco precedente.
  function blockOrder(block, level) {
    const order = shuffle(FAMILY_NAMES.slice(), rng('nodi-blocco|' + level + '|' + block));
    return order;
  }
  function familyFor(seed, level, r) {
    const day = dayNumber(seed);
    if (day == null) return pick(FAMILY_NAMES, r);
    const F = FAMILY_NAMES.length;
    const block = Math.floor(day / F), pos = ((day % F) + F) % F;
    const order = blockOrder(block, level);
    const prevLast = blockOrder(block - 1, level)[F - 1];
    if (order[0] === prevLast) [order[0], order[1]] = [order[1], order[0]];
    return order[pos];
  }

  // ---------- generatore ----------
  // generate(seme, livello) → { nodes, edges, target:[{x,y}], start:[{x,y}], figure }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const r = rng('nodi|' + levelName + '|' + seed);
    const family = familyFor(seed, levelName, r);
    const F = FAMILIES[family];
    const opt = pick(F[levelName], r);
    const fig = F.build(opt);
    const count = fig.g.pts.length;

    // orientamento: le figure tonde girano di mezzo passo o restano dritte, e si possono specchiare;
    // il reticolo si gira solo di 0° o 90°
    let angle = 0;
    if (family === 'reticolo') angle = r() < 0.5 ? 0 : Math.PI / 2;
    else if (family === 'esagono') angle = r() < 0.5 ? 0 : Math.PI / 6;
    else {
      const k = opt.k || 6;
      angle = r() < 0.6 ? 0 : Math.PI / k;
    }
    const mirror = r() < 0.5;
    const target = placeFigure(fig.g.pts, angle, mirror);
    const edges = fig.g.edges.map(e => e.slice());
    if (crossings(target, edges).length) throw new Error('Nodi: la figura ' + fig.name + ' ha incroci');

    // partenza: nodi su un cerchio in ordine mescolato. Tra 300 prove si tiene quella con gli incroci
    // più vicini a 1,5 per nodo (mai meno di metà dei nodi): un groviglio vero, ma non un muro di fili.
    const need = Math.ceil(count / 2), ideale = Math.round(count * 1.5);
    let start = null, startGap = Infinity, best = null, bestX = -1;
    for (let attempt = 0; attempt < 300; attempt++) {
      const order = shuffle(range(count), r);
      const a0 = r() * TAU;
      const pos = new Array(count);
      order.forEach((node, t) => {
        const ang = a0 + TAU * t / count;
        pos[node] = { x: round6(0.5 + 0.42 * Math.cos(ang)), y: round6(0.5 + 0.42 * Math.sin(ang)) };
      });
      const x = crossings(pos, edges).length;
      if (x > bestX) { bestX = x; best = pos; }
      if (x >= need && Math.abs(x - ideale) < startGap) { startGap = Math.abs(x - ideale); start = pos; }
    }
    if (!start) start = best;

    return {
      seed: String(seed), level: levelName,
      nodes: count,
      edges,
      target,
      start,
      figure: fig.name,
      family,
    };
  }

  const api = {
    LEVELS, FAMILIES: FAMILY_NAMES,
    rng, hashString, shuffle, dayNumber,
    crossings, isSolved, isConnected,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Nodi = api;
})(typeof window !== 'undefined' ? window : globalThis);
