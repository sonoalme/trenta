// Riflessi — motore della sfida dei riflessi (prototipo, solo logica, niente interfaccia)
// Regola: cinque prove. La tavola aspetta un tempo a caso (dal seme, tra 1 e 4 s), poi cambia colore
// di colpo: bisogna toccare il prima possibile. Un tocco prima del cambio è «troppo presto»:
// si aggiunge una penalità e quella prova si ripete una volta (con un'attesa diversa).
// Se anche la ripetizione parte troppo presto, la prova vale il tetto (1 s).
// Punteggio: la media dei cinque tempi in millisecondi (più piccola è meglio).
//
// Livelli:
//  - facile: attese tra 1,5 e 3,5 s, si tocca ovunque, penalità 100 ms, la prova peggiore non conta;
//  - medio: attese tra 1 e 4 s, si tocca ovunque, penalità 150 ms;
//  - difficile: attese tra 1 e 4 s, compare un pallino in un punto a caso e va toccato quello, penalità 200 ms.
//
// Uso nel browser: <script src="riflessi.js"></script> → oggetto globale `Riflessi`.
// Uso in Node: const Riflessi = require('./riflessi.js').

(function (root) {
  'use strict';

  // ---------- numeri casuali da un seme (uguali agli altri motori) ----------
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

  // attesa: intervallo delle attese in ms; penalita: ms aggiunti per ogni tocco troppo presto;
  // bersaglio: in difficile compare un pallino da toccare invece del cambio di tutta la tavola;
  // scarta: quante prove peggiori non contano nella media;
  // oro: media massima (ms) per la tessera d'oro (dalla calibrazione di test-riflessi.js).
  const LEVELS = {
    facile: { prove: 5, attesa: [1500, 3500], penalita: 100, bersaglio: false, scarta: 1, oro: 290 },
    medio: { prove: 5, attesa: [1000, 4000], penalita: 150, bersaglio: false, scarta: 0, oro: 300 },
    difficile: { prove: 5, attesa: [1000, 4000], penalita: 200, bersaglio: true, scarta: 0, oro: 475 },
  };
  const ANTICIPO = 100; // un tocco meno di 100 ms dopo il cambio è un tiro a indovinare: conta come troppo presto
  const TETTO = 1000;   // oltre 1 s la prova si chiude da sola e vale 1000 ms; vale 1000 anche una prova persa
  // Il pallino del livello difficile: raggio e zona in cui può comparire (frazioni della tavola).
  const PALLINO = { r: 0.1, zona: [0.16, 0.84], vicino: 0.2 };

  // ---------- punteggio ----------
  // Una prova è { ms, presto, persa }: ms = tempo di reazione (null se persa),
  // presto = quante volte si è partiti troppo presto (0, 1, 2), persa = due volte troppo presto.
  function valore(prova, P) {
    if (!prova || prova.persa || prova.ms == null) return P.tetto;
    return Math.min(Math.round(prova.ms), P.tetto) + (prova.presto || 0) * P.penalita;
  }
  // Quali prove non contano: le «scarta» peggiori (indici). A parità vale la più tarda.
  function scartate(prove, P) {
    const k = Math.min(P.scarta || 0, prove.length - 1);
    if (k <= 0) return [];
    const ord = prove.map((p, i) => [valore(p, P), i]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    return ord.slice(0, k).map(x => x[1]).sort((a, b) => a - b);
  }
  // Media arrotondata al millisecondo, senza le prove scartate.
  function media(prove, P) {
    if (!prove.length) return 0;
    const via = scartate(prove, P);
    const conta = prove.filter((p, i) => !via.includes(i));
    return Math.round(conta.reduce((t, p) => t + valore(p, P), 0) / conta.length);
  }
  // Come giudicare un tocco dt ms dopo il cambio (negativo = prima del cambio).
  function giudica(dt, P) {
    if (dt < P.anticipo) return 'presto';
    if (dt > P.tetto) return 'lento';
    return 'ok';
  }
  const ms = v => Math.round(v) + ' ms';

  // Tutto quello che serve alla schermata finale.
  function esito(prove, P) {
    const m = media(prove, P);
    const valori = prove.map(p => valore(p, P));
    const via = scartate(prove, P);
    const buoni = prove.filter(p => !p.persa && p.ms != null).map(p => Math.round(p.ms));
    const migliore = buoni.length ? Math.min(...buoni) : null;
    const presti = prove.reduce((t, p) => t + (p.presto || 0), 0);
    const oro = m <= P.oro;
    let titolo;
    if (m <= P.oro - 50) titolo = 'Fulmine!';
    else if (oro) titolo = 'Riflessi d’oro!';
    else if (m <= P.oro + 60) titolo = 'Pronto!';
    else titolo = presti ? 'Calma e sangue freddo' : 'Un po’ assonnato';
    const contate = prove.length - via.length;
    let dettaglio = 'Media di ' + contate + ' prove' + (via.length ? ' (la peggiore non conta)' : '') +
      (migliore != null ? ', la più veloce in ' + ms(migliore) : '') + '.';
    if (presti) dettaglio += ' ' + (presti === 1 ? 'Una partenza' : presti + ' partenze') + ' troppo presto.';
    return { media: m, valori, scartate: via, migliore, presti, oro, titolo, dettaglio };
  }

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // ---------- generatore ----------
  // Attesa a caso nell'intervallo del livello, arrotondata a 10 ms.
  function attesa(r, L) { return Math.round((L.attesa[0] + r() * (L.attesa[1] - L.attesa[0])) / 10) * 10; }
  // Punto a caso per il pallino: dentro la zona, non sotto il pollice (lontano dal centro) e non sul punto di prima.
  function punto(r, prima) {
    const [a, b] = PALLINO.zona;
    for (let k = 0; k < 200; k++) {
      const p = { x: +(a + r() * (b - a)).toFixed(3), y: +(a + r() * (b - a)).toFixed(3) };
      if (Math.hypot(p.x - 0.5, p.y - 0.5) < PALLINO.vicino) continue;
      if (prima && Math.hypot(p.x - prima.x, p.y - prima.y) < 0.25) continue;
      return p;
    }
    return { x: a, y: a };
  }

  // generate(seme, livello) → { prove: [{ attesa, attesa2, pos, pos2 }], penalita, bersaglio, oro, ... }
  // attesa2 e pos2 servono se la prova si ripete dopo un tocco troppo presto.
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('riflessi|' + levelName + '|' + seed);
    const prove = [];
    let prima = null;
    for (let i = 0; i < L.prove; i++) {
      const p = { attesa: attesa(r, L), attesa2: attesa(r, L) };
      p.pos = punto(r, prima);
      p.pos2 = punto(r, p.pos);
      prima = p.pos;
      prove.push(p);
    }
    return {
      seed: String(seed), level: levelName,
      prove,
      penalita: L.penalita,
      scarta: L.scarta,
      bersaglio: L.bersaglio,
      raggio: PALLINO.r,
      oro: L.oro,
      anticipo: ANTICIPO,
      tetto: TETTO,
    };
  }

  const api = {
    LEVELS, ANTICIPO, TETTO, PALLINO,
    rng, hashString, dayNumber,
    valore, scartate, media, giudica, esito,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Riflessi = api;
})(typeof window !== 'undefined' ? window : globalThis);
