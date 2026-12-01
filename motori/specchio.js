// Specchio — motore della sfida del disegno allo specchio (prototipo, solo logica, niente interfaccia)
// Regola: metà di un disegno simmetrico (vaso, farfalla, casetta, razzo…) è disegnata a sinistra
// di una linea verticale; col dito si disegna l'altra metà a destra. Il punteggio dice quanto
// la tua metà assomiglia allo specchio di quella data, in percentuale.
//
// Convenzioni:
//  - la tavola è L×A unità (viewBox 0 0 L A), y verso il basso, l'asse dello specchio è x = ASSE
//  - ogni disegno è scritto a mano in un riquadro con l'asse in x = 0 e la metà a sinistra (x ≤ 0),
//    y da 0 (in alto) a 200 (in basso), con comandi SVG assoluti (M L C Z)
//  - ogni tratto ha un tipo:
//      contorno  da asse ad asse: con il suo specchio chiude la sagoma (si colora alla fine)
//      pezzo     come il contorno, ma è una parte interna (porta, oblò): si colora di un altro tono
//      chiuso    una figura chiusa tutta a sinistra (finestra, macchia): il suo specchio sta a destra
//      linea     una linea e basta (antenna, corda, nervatura)
//  - il punteggio confronta i tratti del giocatore con lo specchio della metà data: distanza media
//    in due versi (quanto del disegno giusto hai coperto, quanto di quello che hai disegnato è giusto)
//
// Uso nel browser: <script src="specchio.js"></script> → oggetto globale `Specchio`.
// Uso in Node: const Specchio = require('./specchio.js').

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
  const L = 300, A = 330, ASSE = 150;
  const ALTO = 272, MEZZO = 124;   // il disegno sta in 2×MEZZO per ALTO unità

  // ---------- i disegni (la metà sinistra) ----------
  const DISEGNI = {
    vaso: { nome: 'il vaso', tratti: [
      ['contorno', 'M0 18 L-34 18 C-34 24 -28 30 -26 36 C-24 46 -28 56 -40 66 C-66 88 -72 118 -66 146 C-60 172 -42 186 -30 190 L0 190'],
    ] },
    coppa: { nome: 'la coppa', tratti: [
      ['contorno', 'M0 16 L-62 16 C-62 64 -44 96 -12 108 L-12 150 C-12 158 -22 164 -40 168 L-40 186 L0 186'],
    ] },
    cuore: { nome: 'il cuore', tratti: [
      ['contorno', 'M0 52 C-8 30 -30 18 -50 22 C-76 28 -86 58 -74 86 C-60 118 -26 146 0 178'],
    ] },
    foglia: { nome: 'la foglia', tratti: [
      ['contorno', 'M0 10 C-20 30 -64 70 -64 112 C-64 142 -36 162 0 168'],
      ['linea', 'M0 60 L-30 40'],
      ['linea', 'M0 100 L-40 78'],
      ['linea', 'M0 138 L-34 120'],
    ] },
    campana: { nome: 'la campana', tratti: [
      ['contorno', 'M0 22 C-26 22 -42 40 -44 70 C-46 104 -52 134 -74 152 L-74 162 L0 162'],
      ['pezzo', 'M0 162 C-10 162 -14 168 -14 174 C-14 182 -8 186 0 186'],
    ] },
    bottiglia: { nome: 'la bottiglia', tratti: [
      ['contorno', 'M0 10 L-12 10 L-12 50 C-12 62 -40 70 -40 96 L-40 180 C-40 186 -36 190 -30 190 L0 190'],
    ] },
    goccia: { nome: 'la goccia', tratti: [
      ['contorno', 'M0 10 C-14 40 -58 90 -58 128 C-58 160 -32 180 0 180'],
    ] },
    abete: { nome: 'l’abete', tratti: [
      ['contorno', 'M0 8 L-36 56 L-20 56 L-56 104 L-34 104 L-76 156 L-14 156 L-14 186 L0 186'],
    ] },
    clessidra: { nome: 'la clessidra', tratti: [
      ['contorno', 'M0 14 L-60 14 L-60 26 L-52 26 C-52 70 -12 86 -10 100 C-12 114 -52 130 -52 174 L-60 174 L-60 186 L0 186'],
    ] },
    lampada: { nome: 'la lampada', tratti: [
      ['contorno', 'M0 10 L-26 10 L-58 74 L-6 74 L-6 168 C-30 170 -46 178 -46 190 L0 190'],
    ] },
    casetta: { nome: 'la casetta', tratti: [
      ['contorno', 'M0 20 L-86 92 L-66 92 L-66 190 L0 190'],
      ['chiuso', 'M-52 112 L-24 112 L-24 140 L-52 140 Z'],
      ['pezzo', 'M0 140 L-16 140 L-16 190'],
    ] },
    razzo: { nome: 'il razzo', tratti: [
      ['contorno', 'M0 8 C-16 22 -28 46 -28 74 L-28 146 L-56 174 L-56 188 L-28 172 L-20 180 L0 180'],
      ['pezzo', 'M0 70 C-12 70 -16 80 -16 86 C-16 92 -12 102 0 102'],
    ] },
    fungo: { nome: 'il fungo', tratti: [
      ['contorno', 'M0 24 C-46 24 -88 48 -90 96 C-90 104 -84 108 -76 108 L-26 108 C-28 130 -32 158 -36 182 C-36 188 -30 190 -24 190 L0 190'],
      ['chiuso', 'M-62 66 C-62 60 -58 56 -52 56 C-46 56 -42 60 -42 66 C-42 72 -46 76 -52 76 C-58 76 -62 72 -62 66 Z'],
      ['pezzo', 'M0 40 C-8 40 -12 46 -12 52 C-12 58 -8 64 0 64'],
    ] },
    corona: { nome: 'la corona', tratti: [
      ['contorno', 'M0 40 L-20 90 L-44 44 L-58 96 L-88 56 L-74 150 L0 150'],
      ['linea', 'M-77 126 L0 126'],
    ] },
    mongolfiera: { nome: 'la mongolfiera', tratti: [
      ['contorno', 'M0 10 C-50 10 -80 46 -80 84 C-80 118 -50 140 -28 156 L-26 164 L0 164'],
      ['linea', 'M0 10 C-28 30 -36 100 -26 158'],
      ['linea', 'M-26 164 L-22 180'],
      ['pezzo', 'M0 180 L-24 180 L-22 198 L0 198'],
    ] },
    albero: { nome: 'l’albero', tratti: [
      ['contorno', 'M0 14 C-26 14 -40 30 -42 48 C-66 52 -80 76 -72 100 C-84 118 -70 146 -44 144 C-34 150 -20 150 -14 146 L-14 190 L0 190'],
    ] },
    tulipano: { nome: 'il tulipano', tratti: [
      ['contorno', 'M0 70 L-20 30 L-34 72 L-52 26 C-58 70 -54 104 -40 116 C-30 124 -16 126 -6 126 L-6 190 L0 190'],
      ['chiuso', 'M-6 176 C-20 166 -38 158 -48 138 C-30 140 -14 150 -6 160 Z'],
    ] },
    lampadina: { nome: 'la lampadina', tratti: [
      ['contorno', 'M0 14 C-40 14 -66 42 -66 78 C-66 104 -50 118 -40 132 C-34 140 -32 148 -32 156 L-32 180 C-32 186 -26 190 -20 190 L0 190'],
      ['linea', 'M-32 164 L0 164'],
      ['linea', 'M-32 174 L0 174'],
    ] },
    ombrello: { nome: 'l’ombrello', tratti: [
      ['contorno', 'M0 20 C-50 20 -90 54 -94 100 C-86 92 -74 92 -66 100 C-58 92 -44 92 -36 100 C-28 92 -14 92 -4 98 L-4 186 L0 186'],
      ['linea', 'M0 20 C-20 36 -34 64 -36 100'],
    ] },
    farfalla: { nome: 'la farfalla', tratti: [
      ['contorno', 'M0 52 C-10 30 -40 6 -70 10 C-96 14 -96 50 -82 72 C-72 88 -40 94 -14 98 C-40 104 -66 120 -66 148 C-66 172 -40 180 -24 168 C-12 160 -6 140 0 128'],
      ['pezzo', 'M0 44 C-6 44 -8 52 -8 60 L-8 150 C-8 160 -4 164 0 164'],
      ['linea', 'M-3 45 C-6 30 -14 20 -26 14'],
      ['chiuso', 'M-70 44 C-70 38 -66 34 -60 34 C-54 34 -50 38 -50 44 C-50 50 -54 54 -60 54 C-66 54 -70 50 -70 44 Z'],
      ['chiuso', 'M-50 146 C-50 141 -47 138 -42 138 C-37 138 -34 141 -34 146 C-34 151 -37 154 -42 154 C-47 154 -50 151 -50 146 Z'],
    ] },
    castello: { nome: 'il castello', tratti: [
      ['contorno', 'M0 70 L-14 70 L-14 58 L-28 58 L-28 70 L-40 70 L-40 40 L-48 40 L-48 28 L-58 28 L-58 40 L-68 40 L-68 28 L-78 28 L-78 40 L-86 40 L-86 190 L0 190'],
      ['pezzo', 'M0 136 C-14 136 -22 146 -22 158 L-22 190'],
      ['chiuso', 'M-70 66 L-56 66 L-56 90 L-70 90 Z'],
    ] },
    aereo: { nome: 'l’aereo', tratti: [
      ['contorno', 'M0 6 C-8 6 -12 20 -12 40 L-12 70 L-92 104 L-92 116 L-12 104 L-10 160 L-36 178 L-36 188 L-6 182 L0 186'],
      ['pezzo', 'M0 24 C-5 24 -7 30 -7 36 L-7 44 L0 44'],
    ] },
    chitarra: { nome: 'la chitarra', tratti: [
      ['contorno', 'M0 8 L-10 8 L-12 30 L-6 34 L-6 92 C-30 92 -44 104 -42 120 C-40 132 -30 136 -32 146 C-52 152 -60 166 -56 180 C-50 194 -24 198 0 198'],
      ['pezzo', 'M0 132 C-10 132 -14 138 -14 146 C-14 154 -10 160 0 160'],
      ['linea', 'M-16 176 L0 176'],
    ] },
    scarabeo: { nome: 'lo scarabeo', tratti: [
      ['contorno', 'M0 18 C-10 18 -16 26 -16 34 C-16 38 -14 42 -12 44 C-26 46 -36 56 -36 68 C-36 74 -32 78 -28 80 C-44 86 -52 104 -52 128 C-52 160 -30 186 0 190'],
      ['linea', 'M-34 70 L-58 58 L-66 40'],
      ['linea', 'M-51 110 L-74 110 L-86 98'],
      ['linea', 'M-47 150 L-70 164 L-76 184'],
      ['linea', 'M-8 20 C-12 10 -20 4 -30 4'],
    ] },
  };

  // Livelli: quali disegni, quanto li variamo, e la scala del punteggio.
  //  D: la distanza (unità della tavola) che fa scendere il voto al 37% (vedi punteggio);
  //  oro: il voto della tessera d'oro (calibrato con test-specchio.js).
  const LEVELS = {
    facile: {
      disegni: ['vaso', 'coppa', 'cuore', 'goccia', 'bottiglia', 'campana', 'abete', 'clessidra', 'lampada', 'foglia'],
      varia: 0.06, D: 20, oro: 90,
    },
    medio: {
      disegni: ['casetta', 'razzo', 'fungo', 'corona', 'mongolfiera', 'albero', 'tulipano', 'lampadina', 'ombrello', 'foglia', 'campana'],
      varia: 0.08, D: 19, oro: 89,
    },
    difficile: {
      disegni: ['farfalla', 'castello', 'aereo', 'chitarra', 'scarabeo', 'mongolfiera', 'razzo', 'fungo'],
      varia: 0.1, D: 18, oro: 88,
    },
  };

  // ---------- geometria ----------
  const r1 = v => Math.round(v * 10) / 10;

  // Legge un tracciato SVG assoluto (M L C Z) e restituisce { punti, chiuso }.
  function leggiTracciato(d) {
    const tok = d.match(/[MLCZ]|-?\d*\.?\d+/g);
    const out = [];
    let i = 0, cur = null, start = null, cmd = null, chiuso = false;
    const num = () => +tok[i++];
    while (i < tok.length) {
      if (/[MLCZ]/.test(tok[i])) cmd = tok[i++];
      if (cmd === 'M') { cur = [num(), num()]; start = cur; out.push(cur); cmd = 'L'; }
      else if (cmd === 'L') {
        const p = [num(), num()], n = Math.max(1, Math.ceil(Math.hypot(p[0] - cur[0], p[1] - cur[1]) / 4));
        for (let k = 1; k <= n; k++) out.push([cur[0] + (p[0] - cur[0]) * k / n, cur[1] + (p[1] - cur[1]) * k / n]);
        cur = p;
      } else if (cmd === 'C') {
        const c1 = [num(), num()], c2 = [num(), num()], p = [num(), num()];
        for (let k = 1; k <= 20; k++) {
          const t = k / 20, u = 1 - t;
          out.push([
            u * u * u * cur[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p[0],
            u * u * u * cur[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p[1],
          ]);
        }
        cur = p;
      } else if (cmd === 'Z') {
        chiuso = true;
        const n = Math.max(1, Math.ceil(Math.hypot(start[0] - cur[0], start[1] - cur[1]) / 4));
        for (let k = 1; k < n; k++) out.push([cur[0] + (start[0] - cur[0]) * k / n, cur[1] + (start[1] - cur[1]) * k / n]);
        cmd = null;
      } else i++;
    }
    return { punti: out, chiuso };
  }

  // Ricampiona una spezzata (aperta o chiusa) con un punto ogni «passo» unità.
  function ricampiona(pts, passo, chiuso) {
    const p = chiuso ? pts.concat([pts[0]]) : pts;
    if (p.length < 2) return p.slice();
    const out = [p[0]];
    let resto = 0;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let s = passo - resto;
      while (s <= l) { const t = s / l; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); s += passo; }
      resto = l - (s - passo);
    }
    const z = p[p.length - 1], q = out[out.length - 1];
    if (!chiuso && Math.hypot(z[0] - q[0], z[1] - q[1]) > 0.5) out.push(z);
    return out;
  }
  function lunghezza(pts) {
    let s = 0;
    for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return s;
  }
  function riquadro(liste) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const pts of liste) for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  const specchia = (pts) => pts.map(([x, y]) => [r1(2 * ASSE - x), y]);

  // Tracciato SVG di una spezzata.
  function tracciato(pts, chiuso) {
    if (!pts.length) return '';
    let d = 'M' + r1(pts[0][0]) + ' ' + r1(pts[0][1]);
    for (let i = 1; i < pts.length; i++) d += 'L' + r1(pts[i][0]) + ' ' + r1(pts[i][1]);
    return d + (chiuso ? 'Z' : '');
  }

  // ---------- distanze ----------
  // Distanza dal punto (px, py) al segmento a–b.
  function distSeg(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    let t = l ? ((px - a[0]) * dx + (py - a[1]) * dy) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - a[0] - t * dx, ey = py - a[1] - t * dy;
    return Math.sqrt(ex * ex + ey * ey);
  }
  // Distanza da un punto all'insieme di spezzate (con i riquadri per saltare quelle lontane).
  function distanza(px, py, linee) {
    let m = Infinity;
    for (const ln of linee) {
      const b = ln.b;
      const fuori = Math.max(b.x0 - px, px - b.x1, b.y0 - py, py - b.y1, 0);
      if (fuori >= m) continue;
      const p = ln.p;
      if (p.length === 1) { const d = Math.hypot(px - p[0][0], py - p[0][1]); if (d < m) m = d; continue; }
      for (let i = 1; i < p.length; i++) { const d = distSeg(px, py, p[i - 1], p[i]); if (d < m) m = d; }
    }
    return m;
  }
  function preparaLinee(liste) {
    return liste.filter(p => p.length).map(p => ({ p, b: riquadro([p]) }));
  }

  // punteggio(tratti, P) → { voto, d, copertura, precisione }
  //  tratti: le spezzate del giocatore ([[x, y], …] in unità della tavola)
  //  copertura: distanza media dei punti del disegno giusto dai tuoi tratti (quanto ne hai fatto)
  //  precisione: distanza media dei tuoi punti dal disegno giusto (quanto è giusto quello che hai fatto)
  //  voto: 100·e^(−(d/D)^1,25) con d = la peggiore delle due, arrotondato a un decimale
  //  (la peggiore, non la media: così uno scarabocchio fitto che copre tutto non conviene)
  function punteggio(tratti, P) {
    const miei = (tratti || []).filter(t => t && t.length).map(t => ricampiona(t, 2, false));
    if (!miei.length) return { voto: 0, d: Infinity, copertura: Infinity, precisione: Infinity };
    const giusti = P.giusta.map(t => t.punti);
    const lm = preparaLinee(miei), lg = preparaLinee(giusti);
    let s1 = 0, n1 = 0;
    for (const t of P.giusta) for (const [x, y] of ricampiona(t.punti, 2, t.chiuso)) { s1 += distanza(x, y, lm); n1++; }
    let s2 = 0, n2 = 0;
    for (const t of miei) for (const [x, y] of t) { s2 += distanza(x, y, lg); n2++; }
    const copertura = s1 / n1, precisione = s2 / n2, d = Math.max(copertura, precisione);
    const voto = r1(100 * Math.exp(-Math.pow(d / P.D, 1.25)));
    return { voto, d, copertura, precisione };
  }

  // ---------- il generatore ----------
  // Mette la metà del disegno nella tavola, con una piccola variazione dal seme
  // (più largo o più stretto, più alto o più basso, un'onda leggera che lascia fermi i punti sull'asse).
  function prepara(nome, Lv, r) {
    const D = DISEGNI[nome];
    let tratti = D.tratti.map(([tipo, d]) => Object.assign({ tipo }, leggiTracciato(d)));
    const sx = 1 + (r() * 2 - 1) * Lv.varia, sy = 1 + (r() * 2 - 1) * Lv.varia * 0.7;
    const a = Lv.varia * 0.6 * (r() * 2 - 1), f = 0.02 + 0.02 * r(), p = r() * 6.283;
    tratti.forEach(t => {
      t.punti = t.punti.map(([x, y]) => [x * sx * (1 + a * Math.sin(f * y + p)), y * sy]);
    });
    // nella tavola: alto al massimo ALTO, largo al massimo MEZZO per parte, centrato in verticale
    const b = riquadro(tratti.map(t => t.punti));
    const k = Math.min(ALTO / b.h, MEZZO / Math.max(1, -b.x0));
    const oy = A / 2 - (b.y0 + b.y1) / 2 * k;
    tratti.forEach(t => { t.punti = ricampiona(t.punti.map(([x, y]) => [r1(ASSE + x * k), r1(oy + y * k)]), 2.5, t.chiuso).map(([x, y]) => [r1(x), r1(y)]); });
    return tratti;
  }

  // generate(seme, livello) → { L, A, asse, disegno, nome, meta:[tratti], giusta:[tratti], sagoma, pezzi, D, oro }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const Lv = LEVELS[levelName];
    const r = rng('specchio|' + levelName + '|' + seed);
    // il disegno del giorno: si gira tutta la lista prima di ripeterne uno
    const dn = dayNumber(seed);
    let nome;
    if (dn != null) {
      const giro = Math.floor(dn / Lv.disegni.length), ordine = shuffle(Lv.disegni.slice(), rng('specchio-giro|' + levelName + '|' + giro));
      nome = ordine[((dn % Lv.disegni.length) + Lv.disegni.length) % Lv.disegni.length];
    } else nome = Lv.disegni[Math.floor(r() * Lv.disegni.length)];
    const meta = prepara(nome, Lv, r);
    const giusta = meta.map(t => ({ tipo: t.tipo, chiuso: t.chiuso, punti: specchia(t.punti) }));
    // le figure da colorare alla fine: la sagoma intera e i pezzi interni
    const intero = (t, g) => t.punti.concat(g.punti.slice().reverse());
    let sagoma = null;
    const pezzi = [];
    meta.forEach((t, i) => {
      if (t.tipo === 'contorno') sagoma = intero(t, giusta[i]);
      else if (t.tipo === 'pezzo') pezzi.push(intero(t, giusta[i]));
      else if (t.tipo === 'chiuso') { pezzi.push(t.punti); pezzi.push(giusta[i].punti); }
    });
    return {
      seed: String(seed), level: levelName,
      L, A, asse: ASSE,
      disegno: nome, nome: DISEGNI[nome].nome,
      meta, giusta, sagoma, pezzi,
      D: Lv.D, oro: Lv.oro,
    };
  }

  const api = {
    LEVELS, DISEGNI, L, A, ASSE,
    rng, hashString, shuffle, dayNumber,
    leggiTracciato, ricampiona, lunghezza, riquadro, specchia, tracciato, distanza,
    punteggio, generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Specchio = api;
})(typeof window !== 'undefined' ? window : globalThis);
