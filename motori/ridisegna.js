// Ridisegna — motore della sfida di memoria e disegno (prototipo, solo logica, niente interfaccia)
// Regola: per pochi secondi vedi il contorno di un disegno (un gatto, un faro, una chitarra…),
// poi sparisce e lo ridisegni a memoria con il dito, nello stesso punto e alla stessa grandezza.
// Il punteggio dice quanto il tuo disegno somiglia al contorno, in percentuale.
//
// Convenzioni:
//  - tutto vive in un riquadro 100×100 (x verso destra, y verso il basso)
//  - ogni contorno della libreria è scritto come una fila di punti "x,y" percorsa in senso orario:
//      "x,y"     punto morbido (la curva ci passa in modo liscio)
//      "x,y!"    spigolo vivo
//      "x,y!r"   spigolo arrotondato con raggio r
//    il motore ne ricava un tracciato SVG di curve di Bézier e lo campiona a passo costante
//  - il soggetto del giorno viene dal seme (la data 'AAAA-MM-GG') ed è uguale a tutti i livelli:
//    i livelli cambiano solo i tempi e la tolleranza del punteggio
//
// Uso nel browser: <script src="ridisegna.js"></script> → oggetto globale `Ridisegna`.
// Uso in Node: const Ridisegna = require('./ridisegna.js').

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

  // ---------- la libreria dei contorni ----------
  // nome: per i titoli; art: con l'articolo, per le frasi ("Hai ridisegnato il gatto").
  const LIBRERIA = [
    { id: 'gatto', nome: 'Gatto', art: 'il gatto',
      punti: '30,7!1 37,17! 45,7!1 50,20 52,29 56,38 64,48 73,58 78,70 77,81 73,87 82,86 89,82 91,75 94,70 97,73 96,81 91,88 82,91 70,91!2 30,91 26,91!2 26,87 29,80 30,66 31,52 30,44 25,40 21,36 19,31!1.5 22,24 26,17' },
    { id: 'cane', nome: 'Cane', art: 'il cane',
      punti: '6,34!1.5 14,32 22,35 28,38 46,40 62,38 67,33 68,30!1 65,27 66,21 71,16 78,13 86,14 90,19 92,23 99,24 102,26!1.5 102,32!1.5 95,35 88,36 82,40 78,48 76,56 77,62 77,86 81,90!1.5 71,90!1.5 71,70 69.5,67!1 68,70 68,87 70,90!1.5 62,90!1.5 62,68 58,62 44,60 38,62 37,87 39,90!1.5 32,90!1.5 32,70 30.5,67!1 29,70 28,87 30,90!1.5 22,90!1.5 21,76 19,62 20,50 24,45 20,42 14,40 7,39' },
    { id: 'palazzo', nome: 'Grattacielo', art: 'il grattacielo',
      punti: '50,3! 51.3,13! 54,13!1 54,20!1 58,20!1 58,30!1 63,30!1 63,44!1 69,44!1 69,92!1.5 31,92!1.5 31,44!1 37,44!1 37,30!1 42,30!1 42,20!1 46,20!1 46,13!1 48.7,13!' },
    { id: 'casa', nome: 'Casa', art: 'la casa',
      punti: '50,10!2 64,23.3! 64,14!1 72,14!1 72,30.9! 91,49!1.5 80,49! 80,90!2 57,90! 57,70!2 43,70!2 43,90! 20,90!2 20,49! 9,49!1.5' },
    { id: 'pesce', nome: 'Pesce', art: 'il pesce',
      punti: '8,52 13,42 24,34 38,30 44,29! 54,17!1.5 60,32 70,40 78,47! 86,38 93,30!1.5 87,50! 93,70!1.5 86,62 78,54! 68,61 55,66 50,67! 44,76!1.2 40,67 26,66 15,60' },
    { id: 'uccellino', nome: 'Uccellino', art: 'l’uccellino',
      punti: '93,36!1 85,39 82,44 84,54 80,66 72,74 67,76! 67,87! 71,88!0.8 71,90.5!0.8 64.5,90.5! 64.5,77! 60,78! 60,87! 64,88!0.8 64,90.5!0.8 57.5,90.5! 57.5,78! 48,77! 22,63!1.5 20,56!1.5 42,54 50,44 58,32 66,24 76,22 84,28' },
    { id: 'balena', nome: 'Balena', art: 'la balena',
      punti: '6,60 8,46 18,36 34,30 54,32 68,38 78,43 83,38 84,31 79,24 71,19!1.5 83,17 90,21! 95,13 105,10!1.5 101,22 92,31 90,44 86,56 72,66 54,72 46,72! 40,82!1.5 36,72 22,72 10,68' },
    { id: 'coniglio', nome: 'Coniglio', art: 'il coniglio',
      punti: '20,45 25,36 30,28 32,12 36,5 40,10 40,26 42,27! 46,14 52,6 54,12 48,30 54,40 70,44 84,58 90,64 92,70 88,76 84,84 82,90!2 40,91 30,90!2 32,84 36,70 30,58 22,52' },
    { id: 'elefante', nome: 'Elefante', art: 'l’elefante',
      punti: '46,18 62,19 78,25 87,35 90,46 92,50! 95,60 96,66!1 93,66!1 92,54 89,52! 88,62 87,90!1.5 75,90!1.5 75,73 62,71 48,73 47,90!1.5 35,90!1.5 35,70 32,58 28,66 25,76 21,84 15,88 9,85!2 9,80!1.5 13,81 17,77 19,70 20,60 16,48 16,36 22,24 32,18' },
    { id: 'tartaruga', nome: 'Tartaruga', art: 'la tartaruga',
      punti: '8,66! 16,62 22,42 36,30 50,27 64,31 76,44 80,58 84,52 91,49 97,55 93,62 84,64 78,66 79,78!2 70,78!2 68,68 36,68 32,70 31,78!2 22,78!2 20,68 14,68' },
    { id: 'chiocciola', nome: 'Chiocciola', art: 'la chiocciola',
      punti: '5,88!1.5 13,84 18,78 15,64 18,48 27,36 42,30 57,33 67,44 70,58 67,70 63,76 71,76 77,69 79,61 77,52 73,41 76,39 81,52 84,51 86,40 89,40 87,56 89,68 93,78 93,87!2 60,90 20,90' },
    { id: 'fungo', nome: 'Fungo', art: 'il fungo',
      punti: '10,52 14,34 30,18 50,13 70,18 86,34 90,52!3 78,56 62,56! 66,80 64,90!3 36,90!3 34,80 38,56! 22,56' },
    { id: 'albero', nome: 'Albero', art: 'l’albero',
      punti: '50,4 60,6 66,12!4 76,12 84,19 85,28!4 90,36 89,46 82,54 76,56!3 74,63 66,67 58,66!2 56,72 58,90!2 42,90!2 44,72 42,66!2 34,67 26,63 24,56!3 18,54 11,46 10,36 15,28!4 16,19 24,12 34,12!4 40,6' },
    { id: 'barca', nome: 'Barca a vela', art: 'la barca a vela',
      punti: '6,68! 18,86!3 82,86!3 96,68! 84,68! 55,12! 55,66! 51.5,66! 49,6! 30,30 16,68!' },
    { id: 'tazza', nome: 'Tazza', art: 'la tazza',
      punti: '20,28!2 72,28!2 72,36! 82,34 90,42 90,54 84,62 76,64!1 78,60 84,54 84,44 79,40 72,42! 72,80 66,88!3 26,88!3 20,80' },
    { id: 'lampadina', nome: 'Lampadina', art: 'la lampadina',
      punti: '50,6 66,10 76,22 77,36 70,50 63,58 62,64!1 64,67 62,70 64,73 62,76 60,80!2 55,86 45,86 40,80!2 38,76 36,73 38,70 36,67 38,64!1 37,58 30,50 23,36 24,22 34,10' },
    { id: 'chitarra', nome: 'Chitarra', art: 'la chitarra',
      punti: '50,3 55,4!1 56,14!1 52.5,16! 52.5,49! 58,49.5 64,53 65,59 62,66 66,72 70,80 67,90 58,95 50,96 42,95 33,90 30,80 34,72 38,66 35,59 36,53 42,49.5 47.5,49! 47.5,16! 44,14!1 45,4!1' },
    { id: 'cactus', nome: 'Cactus', art: 'il cactus',
      punti: '50,7 57,9 58,14 58,36!2 66,36 68,34 68,22 73,17 78,22 78,40 74,48 58,48!2 58,90!1.5 42,90!1.5 42,62!2 28,62 22,56 22,36 27,30 32,36 32,50 36,53 42,53!2 42,14 43,9' },
    { id: 'mela', nome: 'Mela', art: 'la mela',
      punti: '54,26! 60,22 72,18 84,24 90,38 89,56 82,74 70,88 60,90 52,87! 42,90 30,88 18,74 11,56 10,38 16,24 28,18 40,22 48,26! 48,17 49,10 50,8!1 54,10 53.5,16 60,10 70,7 76,9!1 68,16 58,18 53.5,19' },
    { id: 'faro', nome: 'Faro', art: 'il faro',
      punti: '50,4!1 56,8 59,15!1 57,16.5! 57,28! 63,28!1 63,32!1 60,32! 68,86! 74,86!1 74,92!1.5 26,92!1.5 26,86!1 32,86! 40,32! 37,32!1 37,28!1 43,28! 43,16.5! 41,15!1 44,8' },
    { id: 'ombrellone', nome: 'Ombrellone', art: 'l’ombrellone',
      punti: '8,42! 14,26 30,14 50,10 70,14 86,26 92,42! 81,37 70,42! 60,37 51.5,41! 51.5,92!1 48.5,92!1 48.5,41! 40,37 30,42! 19,37' },
    { id: 'dinosauro', nome: 'Dinosauro', art: 'il dinosauro',
      punti: '95,12!1.5 97,18!1.5 88,21 81,24 77,34 73,48 72,56 74,62 74,86 77,90!1.5 68,90!1.5 68,70 66.5,67!1 65,70 65,87 66.5,90!1.5 59,90!1.5 59,68 54,66 40,66 36,68 36,87 38,90!1.5 30,90!1.5 30,72 28.5,69!1 27,72 27,87 28.5,90!1.5 21,90!1.5 21,72 18,66 9,68 1,71!1 6,62 16,54 28,44 44,36 58,38 66,32 71,20 77,11 85,8 91,8' },
    { id: 'razzo', nome: 'Razzo', art: 'il razzo',
      punti: '50,4 58,11 62,24 62,58! 74,72 76,86!1.5 62,80! 58,80! 59,88!1.5 41,88!1.5 42,80! 38,80! 24,86!1.5 26,72 38,58! 38,24 42,11' },
    { id: 'gelato', nome: 'Gelato', art: 'il gelato',
      punti: '50,4 66,9 76,22 77,36 76,46!1.5 71,51 67,52! 51,95!1 49,95!1 33,52! 29,51 24,46!1.5 23,36 24,22 34,9' },
  ];

  // ---------- geometria dei contorni ----------
  const f2 = v => Math.round(v * 100) / 100;
  function unit(x, y) { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }

  // Legge la fila di punti: [{x, y, ang (spigolo), r (raggio dello spigolo)}]
  function leggi(spec) {
    return spec.trim().split(/\s+/).map(t => {
      const m = /^(-?[\d.]+),(-?[\d.]+)(!([\d.]*))?$/.exec(t);
      if (!m) throw new Error('Ridisegna: punto non valido ' + t);
      return { x: +m[1], y: +m[2], ang: !!m[3], r: m[4] ? +m[4] : 0 };
    });
  }

  // Dai punti alle curve: ogni tratto da un nodo al successivo è una Bézier cubica.
  // Nei punti morbidi la tangente è la bisettrice delle due direzioni; negli spigoli vivi
  // la curva arriva e riparte dritta; gli spigoli arrotondati diventano un piccolo arco.
  function curve(punti) {
    const n0 = punti.length, L = [];
    for (let i = 0; i < n0; i++) {
      const v = punti[i], a = punti[(i - 1 + n0) % n0], b = punti[(i + 1) % n0];
      if (v.ang && v.r > 0) {
        const ua = unit(a.x - v.x, a.y - v.y), ub = unit(b.x - v.x, b.y - v.y);
        const ra = Math.min(v.r, Math.hypot(a.x - v.x, a.y - v.y) * 0.45);
        const rb = Math.min(v.r, Math.hypot(b.x - v.x, b.y - v.y) * 0.45);
        const p1 = { x: v.x + ua[0] * ra, y: v.y + ua[1] * ra, tipo: 'fisso', t: [-ua[0], -ua[1]] };
        const p2 = { x: v.x + ub[0] * rb, y: v.y + ub[1] * rb, tipo: 'fisso', t: [ub[0], ub[1]] };
        p1.arco = [p1.x + (v.x - p1.x) * 0.55, p1.y + (v.y - p1.y) * 0.55, p2.x + (v.x - p2.x) * 0.55, p2.y + (v.y - p2.y) * 0.55];
        L.push(p1, p2);
      } else L.push({ x: v.x, y: v.y, tipo: v.ang ? 'angolo' : 'liscio' });
    }
    const n = L.length;
    for (let i = 0; i < n; i++) {
      const p = L[i], a = L[(i - 1 + n) % n], b = L[(i + 1) % n];
      if (p.tipo === 'fisso') { p.tin = p.t; p.tout = p.t; continue; }
      const ua = unit(p.x - a.x, p.y - a.y), ub = unit(b.x - p.x, b.y - p.y);
      if (p.tipo === 'angolo') { p.tin = ua; p.tout = ub; continue; }
      const t = unit(ua[0] + ub[0], ua[1] + ub[1]);
      p.tin = t; p.tout = t;
    }
    const seg = [];
    for (let i = 0; i < n; i++) {
      const p = L[i], q = L[(i + 1) % n];
      if (p.arco) { seg.push([p.x, p.y, p.arco[0], p.arco[1], p.arco[2], p.arco[3], q.x, q.y]); continue; }
      const k = Math.hypot(q.x - p.x, q.y - p.y) / 3;
      seg.push([p.x, p.y, p.x + p.tout[0] * k, p.y + p.tout[1] * k, q.x - q.tin[0] * k, q.y - q.tin[1] * k, q.x, q.y]);
    }
    return seg;
  }

  // Spezza le curve in una spezzata fitta.
  function spezzata(seg, passi) {
    const out = [];
    for (const s of seg) {
      for (let k = 0; k < passi; k++) {
        const t = k / passi, u = 1 - t;
        const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        out.push([a * s[0] + b * s[2] + c * s[4] + d * s[6], a * s[1] + b * s[3] + c * s[5] + d * s[7]]);
      }
    }
    return out;
  }

  // Ricampiona una spezzata a passo costante (chiusa o aperta). Restituisce n punti.
  function ricampionaN(pts, n, chiusa) {
    const P = chiusa ? pts.concat([pts[0]]) : pts;
    const cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const tot = cum[cum.length - 1];
    const out = [];
    let j = 1;
    const m = chiusa ? n : n - 1;
    for (let k = 0; k < n; k++) {
      const s = tot * k / m;
      while (j < P.length - 1 && cum[j] < s) j++;
      const l = cum[j] - cum[j - 1] || 1, t = Math.min(1, Math.max(0, (s - cum[j - 1]) / l));
      out.push([P[j - 1][0] + (P[j][0] - P[j - 1][0]) * t, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * t]);
    }
    return { punti: out, lung: tot };
  }

  function riquadro(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }

  const LATO = 84;     // il lato più lungo di ogni disegno, nel riquadro 100×100
  const CAMPIONI = 240; // punti del contorno usati dal punteggio

  // Costruisce un soggetto: lo centra nel riquadro, lo porta alla grandezza giusta,
  // ne ricava il tracciato SVG e i punti campionati.
  function costruisci(sog) {
    let pts = leggi(sog.punti);
    const b = riquadro(spezzata(curve(pts), 16));
    const s = LATO / Math.max(b.w, b.h), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    pts = pts.map(p => ({ x: 50 + (p.x - cx) * s, y: 50 + (p.y - cy) * s, ang: p.ang, r: p.r * s }));
    const seg = curve(pts);
    let d = 'M' + f2(seg[0][0]) + ' ' + f2(seg[0][1]);
    for (const c of seg) d += 'C' + f2(c[2]) + ' ' + f2(c[3]) + ' ' + f2(c[4]) + ' ' + f2(c[5]) + ' ' + f2(c[6]) + ' ' + f2(c[7]);
    d += 'Z';
    const fitta = spezzata(seg, 24);
    const R = ricampionaN(fitta, CAMPIONI, true);
    return { id: sog.id, nome: sog.nome, art: sog.art, d, punti: R.punti.map(([x, y]) => [f2(x), f2(y)]), lung: f2(R.lung), box: riquadro(R.punti) };
  }

  const cache = {};
  function soggetto(id) {
    if (!cache[id]) {
      const s = LIBRERIA.find(x => x.id === id);
      if (!s) throw new Error('Ridisegna: soggetto sconosciuto ' + id);
      cache[id] = costruisci(s);
    }
    return cache[id];
  }

  // ---------- il punteggio ----------
  // Distanza di un punto da un segmento.
  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t - px, qy = ay + dy * t - py;
    return Math.sqrt(qx * qx + qy * qy);
  }
  // Distanza di un punto da un insieme di spezzate (ognuna aperta, oppure chiusa se chiusa = true).
  function distSpezzate(px, py, linee, chiusa) {
    let best = Infinity;
    for (const l of linee) {
      if (l.length === 1) { const d = Math.hypot(px - l[0][0], py - l[0][1]); if (d < best) best = d; continue; }
      const n = chiusa ? l.length : l.length - 1;
      for (let i = 0; i < n; i++) {
        const a = l[i], b = l[(i + 1) % l.length];
        // scarto veloce: se il segmento è lontano più del migliore trovato, salto il calcolo
        if ((a[0] - px) * (b[0] - px) > 0 && Math.abs(a[0] - px) > best && Math.abs(b[0] - px) > best) continue;
        const d = distSeg(px, py, a[0], a[1], b[0], b[1]);
        if (d < best) best = d;
      }
    }
    return best;
  }

  // Ricampiona i tratti del giocatore a passo costante (in unità del riquadro).
  // Un tocco senza movimento resta un punto solo.
  function campionaTratti(tratti, passo) {
    const out = [];
    for (const t of tratti || []) {
      if (!t || !t.length) continue;
      let lung = 0;
      for (let i = 1; i < t.length; i++) lung += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]);
      if (lung < passo) { out.push([[t[0][0], t[0][1]]]); continue; }
      const n = Math.max(2, Math.round(lung / passo) + 1);
      out.push(ricampionaN(t, n, false).punti);
    }
    return out;
  }
  function baricentro(pts) {
    let x = 0, y = 0;
    for (const p of pts) { x += p[0]; y += p[1]; }
    return [x / pts.length, y / pts.length];
  }

  // Il punteggio separa tre cose, come le giudicherebbe un amico che guarda i due disegni:
  //  - la FORMA: il disegno viene messo sopra il contorno (stessi baricentri, stessa grandezza)
  //    e si misura la distanza nei due sensi: quanto del contorno hai coperto e quanto del tuo
  //    disegno sta sul contorno (media «potenziata», così le parti mancanti pesano di più);
  //  - lo SPOSTAMENTO: il disegno si riallinea da solo solo in parte (metà dello scarto tra i
  //    baricentri, al massimo 8 unità); quello che resta conta;
  //  - la GRANDEZZA: lo scarto tra il raggio medio del tuo disegno e quello del contorno.
  // D = √(forma² + PESO·spostamento² + PESO_G·grandezza²), poi percentuale = 100·e^(−(D / (SCALA·tol))^ESP).
  const CAL = { ALLINEA: 0.5, ALLINEA_MAX: 8, POT: 3, PESO: 0.5, PESO_G: 0.3, SCALA: 7.6, ESP: 1.38 };

  // Media «potenziata» (media delle potenze, poi la radice): con POT = 2 è la media quadratica.
  function mediaPot(v, p) {
    let s = 0;
    for (const x of v) s += Math.pow(x, p);
    return Math.pow(s / v.length, 1 / p);
  }
  function raggio(pts, c) {
    let s = 0;
    for (const p of pts) s += (p[0] - c[0]) * (p[0] - c[0]) + (p[1] - c[1]) * (p[1] - c[1]);
    return Math.sqrt(s / pts.length);
  }

  // Confronta i tratti del giocatore (array di tratti, ognuno array di [x, y] nel riquadro 100×100)
  // con il contorno del soggetto. Restituisce:
  //   perc      la somiglianza 0–100 (intera); esatta: la stessa senza arrotondare
  //   copre     distanza dal contorno al disegno (quanto del contorno hai coperto), a forma sovrapposta
  //   sta       distanza dal disegno al contorno (quanto del disegno sta sul contorno), a forma sovrapposta
  //   forma, sposta, grande   le tre parti (in unità del riquadro); D la distanza combinata
  function punteggio(tratti, sog, livello) {
    const L = LIVELLI[livello] || LIVELLI.medio;
    const U = campionaTratti(tratti, 1);
    const tutti = [].concat(...U);
    const vuoto = { perc: 0, esatta: 0, copre: 99, sta: 99, forma: 99, sposta: 99, grande: 99, D: 99 };
    if (tutti.length < 2) return vuoto;
    const cT = baricentro(sog.punti), cU = baricentro(tutti);
    const rT = raggio(sog.punti, cT), rU = raggio(tutti, cU);
    if (rU < 0.5) return vuoto;
    // spostamento che resta dopo il riallineamento parziale
    const gap = Math.hypot(cT[0] - cU[0], cT[1] - cU[1]);
    const sposta = gap - Math.min(gap * CAL.ALLINEA, CAL.ALLINEA_MAX);
    const grande = Math.abs(rU - rT);
    // forma: il disegno sovrapposto al contorno, alla stessa grandezza
    const k = rT / rU;
    const V = U.map(t => t.map(([x, y]) => [cT[0] + (x - cU[0]) * k, cT[1] + (y - cU[1]) * k]));
    const dc = sog.punti.map(([x, y]) => distSpezzate(x, y, V, false));
    const dd = [];
    for (const t of V) for (const [x, y] of t) dd.push(distSpezzate(x, y, [sog.punti], true));
    const copre = mediaPot(dc, CAL.POT), sta = mediaPot(dd, CAL.POT);
    const forma = Math.sqrt((copre * copre + sta * sta) / 2);
    const D = Math.sqrt(forma * forma + CAL.PESO * sposta * sposta + CAL.PESO_G * grande * grande);
    const esatta = 100 * Math.exp(-Math.pow(D / (CAL.SCALA * L.tol), CAL.ESP));
    return { perc: Math.round(esatta), esatta, copre, sta, forma, sposta, grande, D };
  }

  // Per il finale: la distanza dal contorno di ogni punto dei tratti (nel punto vero, senza spostamento).
  function distanze(tratti, sog) {
    return (tratti || []).map(t => t.map(([x, y]) => distSpezzate(x, y, [sog.punti], true)));
  }

  // ---------- livelli e soggetto del giorno ----------
  // vista: quanto resta visibile il contorno (ms); disegno: il tempo massimo per ridisegnarlo (ms);
  // tol: larghezza della curva del punteggio; oro: la percentuale della tessera d'oro.
  const LIVELLI = {
    facile: { vista: 3500, disegno: 12000, tol: 1.1, oro: 86 },
    medio: { vista: 2500, disegno: 10000, tol: 1, oro: 85 },
    difficile: { vista: 1500, disegno: 8000, tol: 0.92, oro: 82 },
  };

  // Ordine dei soggetti: a giri, ogni giro è un mescolamento della libreria, così nessun soggetto
  // torna prima che siano passati tutti gli altri. A cavallo tra due giri, i primi STACCO del giro
  // nuovo non possono essere tra gli ultimi STACCO del giro prima: un soggetto non torna mai prima
  // di una settimana. Gli scambi avvengono solo nel mezzo del giro, così la sua coda resta quella
  // del mescolamento e il controllo non dipende dai giri ancora precedenti.
  const STACCO = 6;
  function mescolaGiro(giro) {
    return shuffle(Array.from({ length: LIBRERIA.length }, (_, i) => i), rng('ridisegna|giro|' + giro));
  }
  function ordineGiro(giro) {
    const N = LIBRERIA.length, ord = mescolaGiro(giro);
    const coda = mescolaGiro(giro - 1).slice(N - STACCO);
    for (let i = 0; i < STACCO; i++) {
      if (!coda.includes(ord[i])) continue;
      for (let j = STACCO; j < N - STACCO; j++) {
        if (!coda.includes(ord[j])) { [ord[i], ord[j]] = [ord[j], ord[i]]; break; }
      }
    }
    return ord;
  }
  function soggettoDelGiorno(seed) {
    const N = LIBRERIA.length, g = dayNumber(seed);
    if (g === null) return LIBRERIA[hashString('ridisegna|' + seed) % N].id;
    const giro = Math.floor(g / N), k = ((g % N) + N) % N;
    return LIBRERIA[ordineGiro(giro)[k]].id;
  }

  // generate(seme, livello) → { seed, level, soggetto: {id, nome, art, d, punti, lung, box}, vista, disegno, tol, oro }
  // Il soggetto è lo stesso per tutti i livelli dello stesso giorno.
  function generate(seed, level) {
    const levelName = LIVELLI[level] ? level : 'medio';
    const L = LIVELLI[levelName];
    return {
      seed: String(seed), level: levelName,
      soggetto: soggetto(soggettoDelGiorno(seed)),
      vista: L.vista, disegno: L.disegno, tol: L.tol, oro: L.oro,
    };
  }

  const api = {
    LIBRERIA, LIVELLI, LATO, CAMPIONI, CAL,
    rng, hashString, shuffle, dayNumber,
    leggi, curve, spezzata, ricampionaN, riquadro, costruisci, soggetto,
    distSeg, distSpezzate, campionaTratti, baricentro, mediaPot, raggio,
    punteggio, distanze, soggettoDelGiorno, generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ridisegna = api;
})(typeof window !== 'undefined' ? window : globalThis);
