// A metà — motore della sfida del taglio (prototipo, solo logica, niente interfaccia)
// Regola: compare una forma piena e con un solo trascinamento si traccia un taglio dritto che
// la divide in due. Bisogna fare due parti uguali. Tre forme di fila; il punteggio è la media
// di quanto ci si è avvicinati al 50/50, in percentuale (100% = perfetto).
//
// Convenzioni:
//  - la tavola è un quadrato di LATO unità (viewBox 0 0 LATO LATO), y verso il basso
//  - ogni forma è un poligono chiuso di N punti [x, y], ricavato da una sagoma disegnata a mano
//    (frutti, foglie, nuvole, pesci…) e deformato dal seme: niente cerchi né quadrati
//  - le aree sono esatte: formula del laccio sul poligono, e il taglio è un ritaglio del poligono
//    con un semipiano (Sutherland–Hodgman), che resta esatto anche per le forme concave
//  - il taglio vale solo se attraversa tutta la forma: la retta del taglio, dentro la forma,
//    deve stare tutta tra il punto di partenza e quello di arrivo del trascinamento
//
// Uso nel browser: <script src="meta.js"></script> → oggetto globale `Meta`.
// Uso in Node: const Meta = require('./meta.js').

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
  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // ---------- la tavola ----------
  const LATO = 300;        // la tavola è LATO×LATO unità
  const N = 240;           // punti di ogni forma
  const FORME = 3;         // forme di fila

  // ---------- le sagome ----------
  // Disegnate a mano in un riquadro 200×200 (comandi SVG assoluti M L C Z). Le forme lunghe
  // stanno distese in orizzontale: le deformazioni del livello difficile le allungano e le piegano.
  const SAGOME = {
    uovo: 'M100 20 C135 20 160 75 160 120 C160 160 133 185 100 185 C67 185 40 160 40 120 C40 75 65 20 100 20 Z',
    limone: 'M18 100 C22 92 30 90 36 84 C55 58 80 50 105 50 C130 50 150 60 166 82 C172 88 180 92 184 100 C180 108 172 112 166 118 C150 140 130 150 105 150 C80 150 55 142 36 116 C30 110 22 108 18 100 Z',
    mela: 'M97 57 L98 32 C98 28 104 28 104 32 L103 57 C110 47 122 44 134 46 C160 50 172 78 170 106 C168 142 144 178 118 180 C110 181 105 176 100 176 C95 176 90 181 82 180 C56 178 32 142 30 106 C28 78 40 50 66 46 C78 44 90 47 97 57 Z',
    pera: 'M96 40 L95 22 C95 18 101 18 101 22 L102 40 C116 42 124 56 126 72 C128 90 138 100 148 116 C160 136 158 168 136 182 C116 194 84 194 64 182 C42 168 40 136 52 116 C62 100 72 90 74 72 C76 56 82 42 96 40 Z',
    goccia: 'M100 15 C108 40 150 85 152 125 C154 160 130 185 100 185 C70 185 46 160 48 125 C50 85 92 40 100 15 Z',
    nuvola: 'M40 140 C20 140 12 120 22 106 C30 94 44 94 50 98 C50 78 66 64 84 68 C92 50 118 44 132 60 C140 52 160 54 166 72 C186 74 194 96 186 112 C192 128 180 142 162 140 C140 146 62 146 40 140 Z',
    fagiolo: 'M40 95 C40 60 80 48 105 62 C115 68 125 68 135 62 C160 48 190 64 188 100 C186 140 150 158 112 158 C74 158 40 135 40 95 Z',
    patata: 'M38 98 C34 70 58 52 88 56 C104 58 112 48 132 50 C160 52 176 76 170 104 C166 122 174 136 162 150 C146 166 114 160 96 156 C74 152 50 150 42 130 C38 120 40 110 38 98 Z',
    cuore: 'M100 70 C90 46 52 40 40 70 C28 100 60 134 100 168 C140 134 172 100 160 70 C148 40 110 46 100 70 Z',
    fragola: 'M100 186 C70 170 40 130 40 98 C40 76 54 64 70 62 L66 50 L82 56 L90 42 L100 54 L110 42 L118 56 L134 50 L130 62 C146 64 160 76 160 98 C160 130 130 170 100 186 Z',
    foglia: 'M20 104 L44 102 C64 70 110 56 150 70 C164 76 174 88 184 98 C172 112 160 124 144 132 C108 146 66 134 44 108 L20 110 Z',
    pesce: 'M182 102 C178 82 156 66 128 64 C120 56 112 48 104 46 C100 52 98 60 98 68 C80 74 66 84 56 94 L30 70 C26 67 21 70 23 75 L38 104 L23 133 C21 138 26 141 30 138 L56 114 C70 128 96 140 128 140 C156 140 178 124 182 102 Z',
    fungo: 'M24 100 C24 56 62 30 100 30 C138 30 176 56 176 100 C176 110 166 114 156 112 L122 108 C124 130 128 158 132 178 C120 186 80 186 68 178 C72 158 76 130 78 108 L44 112 C34 114 24 110 24 100 Z',
    ghianda: 'M96 26 L98 14 C99 10 104 10 104 14 L104 26 C130 26 156 40 160 64 C162 72 156 76 150 78 C150 120 130 160 100 186 C70 160 50 120 50 78 C44 76 38 72 40 64 C44 40 70 26 96 26 Z',
    melanzana: 'M14 93 L36 92 C40 84 48 80 56 80 L72 72 L68 84 C96 80 128 74 156 80 C180 86 192 106 184 124 C176 142 150 148 124 142 C102 137 84 130 70 124 L74 136 L56 124 C48 124 40 118 36 108 L14 107 Z',
    banana: 'M20 70 L30 60 C40 66 50 78 62 90 C86 114 130 120 166 100 C174 96 182 96 186 100 C186 114 178 126 166 136 C128 166 68 158 38 118 C28 104 22 88 20 70 Z',
    carota: 'M70 74 C100 72 150 88 186 104 C150 116 100 128 70 126 C64 126 58 122 56 116 L40 128 C32 132 26 124 32 118 L46 106 L22 104 C14 103 14 96 22 95 L46 94 L32 82 C26 76 32 68 40 72 L56 84 C58 78 64 74 70 74 Z',
    peperoncino: 'M40 76 C36 68 30 60 22 56 C18 54 15 58 18 61 C25 65 29 70 31 78 C24 84 23 96 30 102 C38 108 46 106 52 108 C82 126 132 136 170 116 C180 110 188 98 190 86 C184 94 176 98 166 98 C130 100 92 88 62 76 C56 72 46 70 40 76 Z',
    stivale: 'M60 20 L120 20 C124 20 126 24 126 28 L124 120 C150 124 176 132 182 150 C186 164 178 174 164 174 L60 174 C54 174 50 170 50 164 L54 28 C54 24 56 20 60 20 Z',
    cornetto: 'M22 142 C14 134 18 120 30 116 C28 100 38 88 52 86 C56 68 72 58 88 60 C94 50 106 50 112 60 C128 58 144 68 148 86 C162 88 172 100 170 116 C182 120 186 134 178 142 C168 148 156 144 148 136 C134 124 118 118 100 118 C82 118 66 124 52 136 C44 144 32 148 22 142 Z',
    osso: 'M20 70 C20 50 44 46 52 62 C56 72 60 82 72 82 L128 82 C140 82 144 72 148 62 C156 46 180 50 180 70 C180 84 170 90 170 100 C170 110 180 116 180 130 C180 150 156 154 148 138 C144 128 140 118 128 118 L72 118 C60 118 56 128 52 138 C44 154 20 150 20 130 C20 116 30 110 30 100 C30 90 20 84 20 70 Z',
    balena: 'M188 118 C188 86 160 68 124 68 C96 68 76 80 62 96 C54 86 48 74 44 62 C36 60 24 58 16 62 C26 66 36 70 40 76 C34 82 30 92 28 100 C36 96 42 90 46 86 C50 100 54 112 62 122 C80 142 110 150 140 148 C170 146 188 136 188 118 Z',
    lumaca: 'M30 150 C28 140 40 136 52 134 C44 120 42 100 50 82 C62 56 100 46 122 64 C140 78 142 104 132 120 C150 112 164 96 172 84 L176 78 C180 74 186 78 184 84 L178 100 C176 116 168 130 160 140 C170 146 180 150 186 158 C140 162 70 162 30 150 Z',
    uccellino: 'M150 70 C164 70 174 78 176 88 L192 94 L176 100 C174 120 160 140 130 148 C110 154 84 150 66 136 L20 128 L56 112 C56 90 76 74 104 76 C116 76 126 80 132 84 C134 76 140 70 150 70 Z',
    gatto: 'M70 186 C50 186 40 170 42 150 C44 124 56 104 70 94 C66 84 64 74 66 64 L62 36 L80 50 C88 46 100 46 108 50 L126 36 L122 64 C126 78 120 92 110 98 C124 112 132 132 132 154 C132 166 128 176 120 182 C136 184 150 178 158 168 C164 160 172 162 170 170 C164 186 140 192 120 190 Z',
  };

  // Le sagome lunghe e distese (asse lungo in orizzontale): solo queste si allungano e si piegano.
  // Le altre (gatto, stivale, fungo…) restano com'erano, salvo l'onda e la rotazione.
  const LUNGHE = { banana: 1, carota: 1, peperoncino: 1, melanzana: 1, pesce: 1, balena: 1, foglia: 1, osso: 1, limone: 1 };

  // Livelli: quali sagome, quanto le deformiamo e quanto le allunghiamo e pieghiamo.
  //  ruota: rotazione massima in gradi; onda: ampiezza della deformazione morbida (frazione del lato);
  //  allunga: [min, max] dell'allungamento lungo l'asse lungo; piega: curvatura massima (0 = dritta).
  //  oro: la media da raggiungere per la tessera d'oro (calibrata con test-meta.js).
  const LEVELS = {
    facile: {
      sagome: ['uovo', 'limone', 'mela', 'pera', 'goccia', 'nuvola', 'fagiolo', 'patata', 'cuore', 'fragola'],
      ruota: 14, onda: 0.035, allunga: [1, 1.08], piega: 0, riquadro: 200, oro: 96,
    },
    medio: {
      sagome: ['pera', 'mela', 'foglia', 'pesce', 'fungo', 'ghianda', 'fragola', 'nuvola', 'melanzana', 'uccellino', 'balena', 'cornetto', 'patata'],
      ruota: 40, onda: 0.05, allunga: [1, 1.2], piega: 0.2, riquadro: 220, oro: 95,
    },
    difficile: {
      sagome: ['banana', 'carota', 'peperoncino', 'stivale', 'cornetto', 'osso', 'pesce', 'melanzana', 'balena', 'lumaca', 'gatto', 'uccellino', 'foglia'],
      ruota: 180, onda: 0.06, allunga: [1.2, 1.5], piega: 0.5, riquadro: 228, oro: 94,
    },
  };

  // ---------- geometria di base ----------
  const r1 = v => Math.round(v * 10) / 10;

  // Legge un tracciato SVG assoluto (M L C Z) e lo trasforma in una spezzata fitta e chiusa.
  function leggiTracciato(d) {
    const tok = d.match(/[MLCZ]|-?\d*\.?\d+/g);
    const out = [];
    let i = 0, cur = null, start = null, cmd = null;
    const num = () => +tok[i++];
    while (i < tok.length) {
      if (/[MLCZ]/.test(tok[i])) cmd = tok[i++];
      if (cmd === 'M') { cur = [num(), num()]; start = cur; out.push(cur); cmd = 'L'; }
      else if (cmd === 'L') {
        const p = [num(), num()];
        for (let k = 1; k <= 8; k++) out.push([cur[0] + (p[0] - cur[0]) * k / 8, cur[1] + (p[1] - cur[1]) * k / 8]);
        cur = p;
      } else if (cmd === 'C') {
        const c1 = [num(), num()], c2 = [num(), num()], p = [num(), num()];
        for (let k = 1; k <= 24; k++) {
          const t = k / 24, u = 1 - t;
          out.push([
            u * u * u * cur[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p[0],
            u * u * u * cur[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p[1],
          ]);
        }
        cur = p;
      } else if (cmd === 'Z') {
        if (start && (cur[0] !== start[0] || cur[1] !== start[1])) {
          for (let k = 1; k < 8; k++) out.push([cur[0] + (start[0] - cur[0]) * k / 8, cur[1] + (start[1] - cur[1]) * k / 8]);
        }
        cmd = null;
      } else i++;
    }
    // via i punti doppi e l'ultimo se coincide col primo
    const pulito = [];
    for (const p of out) {
      const q = pulito[pulito.length - 1];
      if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) pulito.push(p);
    }
    const a = pulito[0], z = pulito[pulito.length - 1];
    if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 1e-6) pulito.pop();
    return pulito;
  }

  // Ricampiona una spezzata chiusa in n punti alla stessa distanza l'uno dall'altro.
  function ricampiona(pts, n) {
    const m = pts.length, cum = [0];
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % m];
      cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const tot = cum[m], out = [];
    let j = 0;
    for (let k = 0; k < n; k++) {
      const s = tot * k / n;
      while (cum[j + 1] < s) j++;
      const a = pts[j], b = pts[(j + 1) % m], seg = cum[j + 1] - cum[j] || 1, t = (s - cum[j]) / seg;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
  }

  // Area con segno (positiva se i punti girano in senso orario sullo schermo, y in basso).
  function areaSegno(poly) {
    let s = 0;
    for (let i = 0, n = poly.length; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  }
  function area(poly) { return Math.abs(areaSegno(poly)); }
  function centroide(poly) {
    let cx = 0, cy = 0, s = 0;
    for (let i = 0, n = poly.length; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], c = a[0] * b[1] - b[0] * a[1];
      s += c; cx += (a[0] + b[0]) * c; cy += (a[1] + b[1]) * c;
    }
    if (Math.abs(s) < 1e-9) return [poly[0][0], poly[0][1]];
    return [cx / (3 * s), cy / (3 * s)];
  }
  function riquadro(poly) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  // Area dell'inviluppo convesso (per misurare quanto una forma è «storta»).
  function areaConvessa(poly) {
    const p = poly.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    return area(lo.slice(0, -1).concat(hi.slice(0, -1)));
  }

  // Due segmenti si toccano? (servono per controllare che il contorno non si incroci)
  function siIncrociano(a, b, c, d) {
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
  }
  // Il poligono è semplice (nessun lato ne incrocia un altro)?
  function semplice(poly) {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        if (siIncrociano(a, b, poly[j], poly[(j + 1) % n])) return false;
      }
    }
    return true;
  }

  // Punto dentro il poligono (regola pari-dispari).
  function dentro(poly, x, y) {
    let c = false;
    for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function distSeg(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    let t = l ? ((px - a[0]) * dx + (py - a[1]) * dy) / l : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  }
  function distBordo(poly, x, y) {
    let m = Infinity;
    for (let i = 0, n = poly.length; i < n; i++) { const d = distSeg(x, y, poly[i], poly[(i + 1) % n]); if (d < m) m = d; }
    return m;
  }
  // Il punto più «comodo» dentro un pezzo, lontano dai bordi: lì si scrive la percentuale.
  // Ricerca su una griglia e poi una seconda griglia più fine attorno al migliore.
  function puntoComodo(poly) {
    const b = riquadro(poly);
    let best = null, bd = -1;
    const prova = (x, y) => {
      if (!dentro(poly, x, y)) return;
      const d = distBordo(poly, x, y);
      if (d > bd) { bd = d; best = [x, y]; }
    };
    const G = 18;
    for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) prova(b.x0 + b.w * i / G, b.y0 + b.h * j / G);
    if (!best) return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, r: 0 };
    const sx = b.w / G, sy = b.h / G, c = best.slice();
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) prova(c[0] + sx * i / 4, c[1] + sy * j / 4);
    return { x: best[0], y: best[1], r: bd };
  }

  // Ritaglio del poligono con il semipiano n·p ≥ c (Sutherland–Hodgman su un solo lato).
  // Per le forme concave il risultato può avere «ponti» di area nulla lungo la retta: l'area resta esatta.
  function ritaglia(poly, nx, ny, c) {
    const out = [], n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      const da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }

  // Frazione dell'area dal lato n·p ≥ c della retta con normale (cos θ, sin θ).
  function frazioneRetta(poly, theta, c, tot) {
    const nx = Math.cos(theta), ny = Math.sin(theta);
    const pz = ritaglia(poly, nx, ny, c);
    return (pz.length >= 3 ? area(pz) : 0) / (tot || area(poly));
  }
  // La retta di direzione data (normale θ) che divide l'area esattamente a metà: restituisce c.
  function bisettrice(poly, theta) {
    const nx = Math.cos(theta), ny = Math.sin(theta), tot = area(poly);
    let lo = Infinity, hi = -Infinity;
    for (const p of poly) { const v = nx * p[0] + ny * p[1]; if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let k = 0; k < 50; k++) {
      const mid = (lo + hi) / 2;
      // la frazione dal lato ≥ c scende quando c sale
      if (frazioneRetta(poly, theta, mid, tot) > 0.5) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // ---------- il taglio ----------
  const CORTO = 24;   // sotto questa lunghezza il trascinamento è un tocco, non un taglio

  // taglia(poligono, A, B) → il risultato del taglio dal punto A al punto B.
  //  { ok:false, motivo:'corto'|'fuori'|'dentro' } se non vale:
  //    corto = trascinamento troppo breve; fuori = la retta non tocca la forma;
  //    dentro = il taglio non va da parte a parte (comincia o finisce dentro la forma)
  //  { ok:true, frazione, parti:[a, b], normale:[nx, ny], c, ideale } se vale:
  //    frazione = quota dell'area dal lato della normale (parte a); parti[k] = { poligono, area, quota, etichetta }
  //    ideale = offset c della retta parallela che avrebbe fatto 50/50
  // attraversa(poligono, A, B) → il controllo leggero, da fare a ogni movimento del dito:
  // { ok } se il taglio da A a B vale, altrimenti { ok:false, motivo }.
  function attraversa(poly, A, B) {
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
    if (L < CORTO) return { ok: false, motivo: 'corto' };
    const nx = dy / L, ny = -dx / L, c = nx * A[0] + ny * A[1];
    let n = 0, tmin = Infinity, tmax = -Infinity;
    for (let i = 0, m = poly.length; i < m; i++) {
      const a = poly[i], b = poly[(i + 1) % m];
      const da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        const u = ((x - A[0]) * dx + (y - A[1]) * dy) / (L * L);
        n++; if (u < tmin) tmin = u; if (u > tmax) tmax = u;
      }
    }
    if (n < 2) return { ok: false, motivo: 'fuori' };
    if (tmin <= 0 || tmax >= 1) return { ok: false, motivo: 'dentro', tmin, tmax };
    return { ok: true, tmin, tmax };
  }

  function taglia(poly, A, B) {
    const v = attraversa(poly, A, B);
    if (!v.ok) return v;
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
    // normale unitaria (a sinistra della direzione del trascinamento sullo schermo)
    const nx = dy / L, ny = -dx / L, c = nx * A[0] + ny * A[1];
    const tmin = v.tmin, tmax = v.tmax;
    const tot = area(poly);
    const pa = ritaglia(poly, nx, ny, c), pb = ritaglia(poly, -nx, -ny, -c);
    const aa = pa.length >= 3 ? area(pa) : 0, ab = pb.length >= 3 ? area(pb) : 0;
    const f = aa / tot;
    const theta = Math.atan2(ny, nx);
    return {
      ok: true,
      frazione: f,
      normale: [nx, ny], c,
      ideale: bisettrice(poly, theta),
      ingresso: [A[0] + dx * tmin, A[1] + dy * tmin],
      uscita: [A[0] + dx * tmax, A[1] + dy * tmax],
      parti: [
        { poligono: pa, area: aa, quota: f, etichetta: puntoComodo(pa) },
        { poligono: pb, area: ab, quota: 1 - f, etichetta: puntoComodo(pb) },
      ],
    };
  }

  // Il voto di un taglio: 100 se è 50/50 esatto, 96 se è 48/52, 0 se non taglia niente.
  function voto(frazione) {
    const f = Math.max(0, Math.min(1, frazione));
    return 100 - 200 * Math.abs(f - 0.5);
  }
  // Il punteggio della giornata: la media dei voti, con un decimale.
  function punteggio(voti) {
    if (!voti.length) return 0;
    return r1(voti.reduce((s, v) => s + v, 0) / voti.length);
  }
  // Le due percentuali da mostrare, con un decimale, che sommano sempre 100.
  function quote(frazione) {
    const a = r1(frazione * 100);
    return [a, r1(100 - a)];
  }
  // Numero all'italiana con un decimale: 49.6 → «49,6».
  function virgola(v, dec) { return (dec === 0 ? String(Math.round(v)) : v.toFixed(dec == null ? 1 : dec)).replace('.', ','); }

  // ---------- il generatore ----------
  // Prepara una sagoma: la legge, la centra, la deforma dal seme e la mette nella tavola.
  function preparaForma(nome, L, r) {
    let pts = ricampiona(leggiTracciato(SAGOME[nome]), N);
    // centro e misura in unità «1 = metà del lato più lungo»
    let b = riquadro(pts);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, s = Math.max(b.w, b.h) / 2;
    pts = pts.map(([x, y]) => [(x - cx) / s, (y - cy) / s]);
    // allungamento lungo x (l'asse lungo delle sagome distese)
    const lunga = !!LUNGHE[nome];
    const k = lunga ? L.allunga[0] + (L.allunga[1] - L.allunga[0]) * r() : 1;
    pts = pts.map(([x, y]) => [x * k, y / Math.pow(k, 0.25)]);
    // piega: l'asse x diventa un arco di raggio R (curvatura casuale, verso casuale)
    const curv = lunga ? L.piega * (0.45 + 0.55 * r()) * (r() < 0.5 ? -1 : 1) : 0;
    if (Math.abs(curv) > 1e-3) {
      const R = 1 / curv;
      pts = pts.map(([x, y]) => {
        const th = x / R, rr = R - y;
        return [rr * Math.sin(th), R - rr * Math.cos(th)];
      });
    }
    // onda morbida: spostamento a bassa frequenza (deformazione senza strappi, toglie le simmetrie)
    const a1 = L.onda * (0.6 + 0.4 * r()), a2 = L.onda * (0.6 + 0.4 * r());
    const f1 = 1.6 + 1.4 * r(), f2 = 1.6 + 1.4 * r(), p1 = r() * 6.283, p2 = r() * 6.283;
    pts = pts.map(([x, y]) => [x + a1 * Math.sin(f1 * y + p1), y + a2 * Math.sin(f2 * x + p2)]);
    // specchio e rotazione
    if (r() < 0.5) pts = pts.map(([x, y]) => [-x, y]);
    const ang = (r() * 2 - 1) * L.ruota * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    pts = pts.map(([x, y]) => [x * ca - y * sa, x * sa + y * ca]);
    // nella tavola: il riquadro più grande che sta nel quadrato del livello, centrato
    b = riquadro(pts);
    const sc = L.riquadro / Math.max(b.w, b.h);
    const ox = LATO / 2 - (b.x0 + b.x1) / 2 * sc, oy = LATO / 2 - (b.y0 + b.y1) / 2 * sc;
    pts = pts.map(([x, y]) => [r1(x * sc + ox), r1(y * sc + oy)]);
    // giro sempre nello stesso verso (orario sullo schermo)
    if (areaSegno(pts) < 0) pts.reverse();
    return pts;
  }

  // Tracciato SVG di un poligono.
  function tracciato(poly) {
    if (!poly.length) return '';
    let d = 'M' + r1(poly[0][0]) + ' ' + r1(poly[0][1]);
    for (let i = 1; i < poly.length; i++) d += 'L' + r1(poly[i][0]) + ' ' + r1(poly[i][1]);
    return d + 'Z';
  }

  // generate(seme, livello) → { lato, forme:[{ nome, punti, d, area, convessita }×3], oro }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('meta|' + levelName + '|' + seed);
    const nomi = shuffle(L.sagome.slice(), r).slice(0, FORME);
    const forme = nomi.map(nome => {
      let pts = null;
      for (let t = 0; t < 12 && !pts; t++) {
        const p = preparaForma(nome, L, r);
        if (semplice(p)) pts = p;
      }
      if (!pts) throw new Error('Meta: forma non riuscita per ' + seed + ' (' + nome + ')');
      const a = area(pts);
      return { nome, punti: pts, d: tracciato(pts), area: a, convessita: a / areaConvessa(pts), centro: centroide(pts) };
    });
    return { seed: String(seed), level: levelName, lato: LATO, forme, oro: L.oro };
  }

  const api = {
    LEVELS, SAGOME, LUNGHE, LATO, N, FORME, CORTO,
    rng, hashString, shuffle, dayNumber,
    leggiTracciato, ricampiona, area, centroide, riquadro, areaConvessa, semplice, dentro, puntoComodo,
    ritaglia, frazioneRetta, bisettrice, attraversa, taglia, voto, punteggio, quote, virgola, tracciato,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Meta = api;
})(typeof window !== 'undefined' ? window : globalThis);
