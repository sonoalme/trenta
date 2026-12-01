// Ricalca — motore della sfida di precisione (prototipo, solo logica, niente interfaccia)
// Regola: un percorso lungo e morbido è disegnato tenue nella tavola. Appoggi il dito sul pallino
// di partenza e lo segui fino in fondo senza staccare, il più preciso e veloce possibile.
// Se stacchi il dito il tentativo finisce lì. Il punteggio è la precisione in percentuale,
// ridotta in proporzione se non arrivi in fondo; il tempo è il secondo numero.
//
// Convenzioni:
//  - tutto vive in un riquadro 100×100 (x verso destra, y verso il basso)
//  - il percorso è campionato ogni PASSO unità: P.punti[0] è la partenza, l'ultimo è l'arrivo
//  - tre famiglie di percorsi, scelte dal seme: serpentina, spirale, riccioli
//
// Uso nel browser: <script src="ricalca.js"></script> → oggetto globale `Ricalca`.
// Uso in Node: const Ricalca = require('./ricalca.js').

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
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------- livelli ----------
  // righe/onda/giri/riccioli ([quanti per fila, raggio]): quanto è lungo e attorcigliato il percorso; vel: la velocità media
  // (unità al secondo) che serve per finire nel tempo; pista: larghezza della pista disegnata;
  // tol: larghezza della curva della precisione; oro: la percentuale della tessera d'oro.
  const LIVELLI = {
    facile: { righe: 3, onda: [5, 7], giri: [1.75, 2], riccioli: [3, 6.8], vel: 34, pista: 8, tol: 1.15, oro: 92 },
    medio: { righe: 4, onda: [3.5, 5], giri: [2.25, 2.5], riccioli: [3, 7.8], vel: 44, pista: 7, tol: 1, oro: 90 },
    difficile: { righe: 5, onda: [2.5, 3.2], giri: [2.75, 3], riccioli: [4, 6.4], vel: 54, pista: 6, tol: 0.9, oro: 88 },
  };
  const FAMIGLIE = ['serpentina', 'spirale', 'riccioli'];
  const NOMI = { serpentina: 'la serpentina', spirale: 'la spirale', riccioli: 'i riccioli' };
  const PASSO = 0.5;      // passo di campionamento del percorso (unità)
  const AVANTI = 10;      // quanto avanti (unità di percorso) può saltare il dito tra un campione e l'altro
  const INDIETRO = 6;     // quanto indietro cerca il punto più vicino
  const PRESA = 8;        // oltre questa distanza dal percorso il dito non fa avanzare
  const PARTENZA = 8;     // raggio del pallino di partenza in cui va appoggiato il dito
  const ARRIVO = 2;       // unità prima della fine in cui il percorso conta come finito
  const TETTO = 20;       // distanza massima registrata per un campione

  // ---------- i percorsi (spezzate fitte, poi ricampionate) ----------
  // Serpentina: righe orizzontali con un'onda, collegate da mezze ellissi ai lati.
  function serpentina(r, L) {
    const R = L.righe, x0 = 20, x1 = 80, y0 = 15, y1 = 85;
    const gap = (y1 - y0) / (R - 1);
    const A = lerp(L.onda[0], L.onda[1], r()) * (r() < 0.5 ? 1 : -1);
    const m = 2 + Math.floor(r() * 2);
    const pts = [];
    for (let k = 0; k < R; k++) {
      const y = y0 + k * gap, dir = k % 2 ? -1 : 1, amp = A * (k % 2 ? -1 : 1);
      for (let i = 0; i <= 480; i++) {
        const u = i / 480;
        const x = dir > 0 ? lerp(x0, x1, u) : lerp(x1, x0, u);
        pts.push([x, y + amp * Math.sin(Math.PI * m * u) * Math.sin(Math.PI * u)]);
      }
      if (k < R - 1) {
        const xs = dir > 0 ? x1 : x0, rx = 11 * dir, ym = y + gap / 2;
        for (let i = 1; i < 240; i++) {
          const ph = -Math.PI / 2 + Math.PI * i / 240;
          pts.push([xs + rx * Math.cos(ph), ym + gap / 2 * Math.sin(ph)]);
        }
      }
    }
    // a volte parte dal basso: si capovolge in verticale
    return r() < 0.5 ? pts : pts.map(([x, y]) => [x, 100 - y]);
  }

  // Spirale di Archimede: dal bordo verso il centro (o al contrario), in senso orario o antiorario.
  function spirale(r, L) {
    const giri = lerp(L.giri[0], L.giri[1], r());
    const R0 = 42, R1 = 8, th0 = r() * Math.PI * 2, verso = r() < 0.5 ? 1 : -1;
    const N = Math.round(giri * 640), pts = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, th = th0 + verso * u * giri * Math.PI * 2, rr = lerp(R0, R1, u);
      pts.push([50 + rr * Math.cos(th), 50 + rr * Math.sin(th)]);
    }
    return r() < 0.35 ? pts.reverse() : pts;
  }

  // Riccioli: due file di anelli (cicloide allungata), la seconda torna indietro dopo una curva.
  // Ogni fila parte e finisce sul fondo della sua fascia, dove la curva va in avanti; gli anelli
  // stanno in alto, dove la curva torna un po' indietro.
  function riccioli(r, L) {
    const n = L.riccioli[0], xs = 18, xe = 74, b = L.riccioli[1];
    const a = (xe - xs) / (2 * Math.PI * n);
    const yc1 = 29, yc2 = 71;
    const pts = [];
    const fila = (yc, verso, xa) => {
      const N = n * 600;
      for (let i = 0; i <= N; i++) {
        const t = 2 * Math.PI * n * i / N;
        pts.push([xa + verso * (a * t + b * Math.sin(t)), yc + b * Math.cos(t)]);
      }
    };
    fila(yc1, 1, xs);
    // curva a destra: dal fondo della prima fila al fondo della seconda
    const ya = yc1 + b, yb = yc2 + b, rr = (yb - ya) / 2;
    for (let i = 1; i < 300; i++) {
      const ph = -Math.PI / 2 + Math.PI * i / 300;
      pts.push([xe + rr * 0.55 * Math.cos(ph), ya + rr + rr * Math.sin(ph)]);
    }
    fila(yc2, -1, xe);
    return r() < 0.5 ? pts : pts.map(([x, y]) => [100 - x, y]);
  }

  // Ricampiona una spezzata aperta a passo costante.
  function ricampiona(pts, passo) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const tot = cum[cum.length - 1], n = Math.max(2, Math.round(tot / passo) + 1);
    const out = [];
    let j = 1;
    for (let k = 0; k < n; k++) {
      const s = tot * k / (n - 1);
      while (j < pts.length - 1 && cum[j] < s) j++;
      const l = cum[j] - cum[j - 1] || 1, t = Math.min(1, Math.max(0, (s - cum[j - 1]) / l));
      out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t]);
    }
    return { punti: out, lung: tot };
  }

  const f1 = v => Math.round(v * 10) / 10;
  const f2 = v => Math.round(v * 100) / 100;

  // generate(seme, livello) → { seed, level, forma, nome, d, punti, lung, inizio, fine, tempo, pista, tol, oro }
  // La famiglia del giorno gira ogni giorno (serpentina, spirale, riccioli), i dettagli vengono dal seme.
  function generate(seed, level) {
    const levelName = LIVELLI[level] ? level : 'medio';
    const L = LIVELLI[levelName];
    const r = rng('ricalca|' + levelName + '|' + seed);
    const g = dayNumber(seed);
    const forma = FAMIGLIE[g === null ? hashString('ricalca|' + seed) % 3 : ((g % 3) + 3) % 3];
    const grezzi = forma === 'serpentina' ? serpentina(r, L) : forma === 'spirale' ? spirale(r, L) : riccioli(r, L);
    const R = ricampiona(grezzi, PASSO);
    const punti = R.punti.map(([x, y]) => [f2(x), f2(y)]);
    // il tracciato SVG: una spezzata ogni 1,5 unità circa (basta per vederlo liscio)
    let d = '';
    for (let i = 0; i < punti.length; i += 3) d += (i ? 'L' : 'M') + f1(punti[i][0]) + ' ' + f1(punti[i][1]);
    const ul = punti[punti.length - 1];
    d += 'L' + f1(ul[0]) + ' ' + f1(ul[1]);
    const tempo = Math.ceil(R.lung / L.vel) * 1000;
    return {
      seed: String(seed), level: levelName,
      forma, nome: NOMI[forma],
      d, punti, lung: f2(R.lung),
      inizio: punti[0], fine: ul,
      tempo, pista: L.pista, tol: L.tol, oro: L.oro,
    };
  }

  // ---------- seguire il dito ----------
  // Inseguitore: riceve le posizioni del dito una alla volta (dopo l'appoggio sulla partenza) e tiene
  // il conto di fin dove sei arrivato lungo il percorso, di quali pezzi hai davvero percorso e di
  // quanto ti sei allontanato. Cerca il punto più vicino poco avanti (AVANTI) e poco indietro;
  // se ti sei perso ma rientri sul percorso più avanti (entro RIPRESA, ben dentro la pista), riparte
  // da lì: il pezzo saltato resta non percorso e non conta.
  //   passo(x, y) → { prog (0–1, fin dove sei arrivato), d (distanza dal percorso), finito }
  //   stato()     → { prog, fatto (0–1, quanto percorso hai coperto), dMedia, campioni, finito, visti }
  const RIPRESA = 40, DENTRO = 3.5;
  function inseguitore(P) {
    const pts = P.punti, K = pts.length;
    const avanti = Math.round(AVANTI / PASSO), indietro = Math.round(INDIETRO / PASSO), ripresa = Math.round(RIPRESA / PASSO);
    const fineIdx = K - 1 - Math.round(ARRIVO / PASSO);
    const visti = new Uint8Array(K);
    let idx = 0, ultimo = null, somma2 = 0, n = 0, finito = false, dUlt = 0, contati = 0;
    const segna = (a, b) => { for (let j = a; j <= b; j++) if (!visti[j]) { visti[j] = 1; contati++; } };
    function vicino(a, b, x, y) {
      let best = Infinity, bj = a;
      for (let j = a; j <= b; j++) {
        const dx = pts[j][0] - x, dy = pts[j][1] - y, d2 = dx * dx + dy * dy;
        if (d2 < best) { best = d2; bj = j; }
      }
      return [Math.sqrt(best), bj];
    }
    function campione(x, y) {
      let [d, bj] = vicino(Math.max(0, idx - indietro), Math.min(K - 1, idx + avanti), x, y);
      if (d <= PRESA) {
        if (bj > idx) { segna(idx, bj); idx = bj; } else segna(bj, bj);
      } else {
        const [d2, bj2] = vicino(Math.min(K - 1, idx + avanti), Math.min(K - 1, idx + ripresa), x, y);
        if (d2 <= DENTRO) { segna(bj2, bj2); idx = bj2; d = d2; }
      }
      d = Math.min(TETTO, d);
      somma2 += d * d; n++; dUlt = d;
      if (idx >= fineIdx) finito = true;
    }
    function passo(x, y) {
      if (finito) return { prog: 1, d: dUlt, finito };
      if (!ultimo) { campione(x, y); ultimo = [x, y]; }
      else {
        const l = Math.hypot(x - ultimo[0], y - ultimo[1]);
        const k = Math.floor(l / PASSO);
        for (let i = 1; i <= k && !finito; i++) campione(lerp(ultimo[0], x, i * PASSO / l), lerp(ultimo[1], y, i * PASSO / l));
        if (k > 0) ultimo = [lerp(ultimo[0], x, k * PASSO / l), lerp(ultimo[1], y, k * PASSO / l)];
      }
      return { prog: finito ? 1 : idx / fineIdx, d: dUlt, finito };
    }
    function stato() {
      // all'arrivo conta anche il pezzetto finale dentro il pallino
      const fatto = Math.min(1, contati / (fineIdx + 1));
      return { prog: finito ? 1 : idx / fineIdx, fatto, dMedia: n ? Math.sqrt(somma2 / n) : 0, campioni: n, finito, visti };
    }
    return { passo, stato };
  }

  // La precisione dalla distanza media (quadratica) dal percorso: 100·e^(−(d / (SCALA·tol))^ESP).
  const CAL = { SCALA: 6.5, ESP: 1.55 };
  function precisione(dMedia, livello) {
    const L = LIVELLI[livello] || LIVELLI.medio;
    return 100 * Math.exp(-Math.pow(dMedia / (CAL.SCALA * L.tol), CAL.ESP));
  }

  // È sulla partenza? (per far cominciare il tentativo solo lì)
  function suPartenza(P, x, y) {
    return Math.hypot(x - P.inizio[0], y - P.inizio[1]) <= PARTENZA;
  }

  // Valuta un tentativo intero: traccia = array di [x, y] del dito, dall'appoggio al distacco.
  //   perc: il punteggio (precisione × percorso coperto), prec: la precisione sola,
  //   prog: fin dove sei arrivato (0–1), fatto: quanto percorso hai coperto davvero (0–1)
  function valuta(traccia, P) {
    const I = inseguitore(P);
    for (const [x, y] of traccia || []) { I.passo(x, y); if (I.stato().finito) break; }
    const s = I.stato();
    if (!s.campioni) return { perc: 0, prec: 0, prog: 0, fatto: 0, dMedia: 0, finito: false };
    const prec = precisione(s.dMedia, P.level);
    return { perc: Math.round(prec * s.fatto), prec, prog: s.prog, fatto: s.fatto, dMedia: s.dMedia, finito: s.finito };
  }

  const api = {
    LIVELLI, FAMIGLIE, CAL, PASSO, PARTENZA, PRESA,
    rng, hashString, dayNumber, ricampiona,
    generate, inseguitore, precisione, suPartenza, valuta,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ricalca = api;
})(typeof window !== 'undefined' ? window : globalThis);
