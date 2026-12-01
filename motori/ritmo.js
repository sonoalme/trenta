// Ritmo — motore della sfida del tempo (prototipo, solo logica, niente interfaccia)
// Regola: quattro colpi di attacco, poi 8 battiti col suono (e il cerchio che pulsa) a un tempo del giorno
// (dal seme, tra 80 e 130 battiti al minuto): si tocca insieme ai battiti. Poi il suono si spegne
// e si continua da soli per altri 8. Un solo tentativo.
// Punteggio: precisione in % dallo scarto medio rispetto ai colpi giusti; gli 8 senza suono pesano il doppio.
//
// Livelli:
//  - facile: 80–100 battiti al minuto, nel silenzio il cerchio continua a pulsare piano, tolleranza 300 ms;
//  - medio: 90–120, nel silenzio niente cerchio, tolleranza 250 ms;
//  - difficile: 100–130, nel silenzio niente cerchio, tolleranza 200 ms.
//
// Tutti i tempi sono in millisecondi, nella stessa base (l'interfaccia usa performance.now()).
//
// Uso nel browser: <script src="ritmo.js"></script> → oggetto globale `Ritmo`.
// Uso in Node: const Ritmo = require('./ritmo.js').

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

  // bpm: intervallo dei battiti al minuto; guida: nel silenzio il cerchio continua a pulsare;
  // tolleranza: lo scarto (ms) che vale 0%; oro: precisione minima (%) per la tessera d'oro
  // (dalla calibrazione di test-ritmo.js).
  const LEVELS = {
    facile: { bpm: [80, 100], guida: true, tolleranza: 300, oro: 90 },
    medio: { bpm: [90, 120], guida: false, tolleranza: 250, oro: 88 },
    difficile: { bpm: [100, 130], guida: false, tolleranza: 200, oro: 86 },
  };
  const CONTA = 4;      // colpi di attacco (non si toccano)
  const CON_SUONO = 8;  // battiti col suono
  const SENZA = 8;      // battiti da soli
  const PESO_SENZA = 2; // quanto pesano i battiti senza suono rispetto a quelli col suono
  // Il telefono ha un ritardo fisso tra il suono, il tocco e l'evento (decine di ms, cambia da telefono
  // a telefono). Lo stimiamo dai tocchi col suono (mediana) e lo togliamo a tutti, fino a questo massimo.
  const COMPENSA = 60;

  // ---------- punteggio ----------
  function mediana(a) {
    if (!a.length) return 0;
    const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  // I battiti giusti (ms), dal primo battito da toccare: n colpi a distanza di un periodo.
  function battiti(primo, P) {
    const out = [];
    for (let k = 0; k < P.colpi; k++) out.push(primo + k * P.periodo);
    return out;
  }

  // punteggio(battiti, tocchi, P) → { perc, voci, extra, offset, errSuono, errSenza, deriva, oro }
  // Ogni tocco va al battito più vicino (finestra di mezzo periodo). Per ogni battito conta il tocco
  // più vicino; gli altri tocchi nella stessa finestra sono «in più» e costano mezza tolleranza
  // (così toccare a raffica non conviene). Un battito senza tocco vale la tolleranza intera.
  // I tocchi prima della finestra del primo battito (durante l'attacco) e dopo l'ultima non contano.
  function punteggio(bat, tocchi, P) {
    const n = bat.length, tol = P.tolleranza, mezzo = P.periodo / 2;
    const best = new Array(n).fill(null);
    let extra = 0;
    const ts = tocchi.slice().sort((a, b) => a - b);
    for (const t of ts) {
      if (t < bat[0] - mezzo || t > bat[n - 1] + mezzo) continue;
      let k = 0;
      for (let j = 1; j < n; j++) if (Math.abs(t - bat[j]) < Math.abs(t - bat[k])) k = j;
      const dt = t - bat[k];
      if (best[k] === null) best[k] = dt;
      else {
        extra++;
        if (Math.abs(dt) < Math.abs(best[k])) best[k] = dt;
      }
    }
    // ritardo fisso del telefono, stimato dai battiti col suono
    const conSuono = [];
    for (let k = 0; k < Math.min(P.conSuono, n); k++) if (best[k] !== null) conSuono.push(best[k]);
    const offset = conSuono.length >= 3 ? Math.max(-P.compensa, Math.min(P.compensa, mediana(conSuono))) : 0;

    let somma = 0, pesi = 0;
    const eS = [], eN = [], dN = [];
    const voci = best.map((dt, k) => {
      const suono = k < P.conSuono;
      const w = suono ? 1 : P.pesoSenza;
      const d = dt === null ? null : Math.round(dt - offset);
      const e = d === null ? tol : Math.min(Math.abs(d), tol);
      somma += w * e; pesi += w;
      if (d !== null) { (suono ? eS : eN).push(Math.abs(d)); if (!suono) dN.push(d); }
      return { k, dt: d, suono };
    });
    somma += extra * tol / 2; pesi += extra;
    const errore = pesi ? somma / pesi : tol;
    const perc = Math.max(0, Math.min(100, Math.round(100 * (1 - errore / tol))));
    const media = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
    return {
      perc, voci, extra,
      offset: Math.round(offset),
      errSuono: media(eS), errSenza: media(eN),
      deriva: media(dN), // media col segno dei tocchi da soli: negativa = accelerato, positiva = rallentato
      presi: voci.filter(v => v.dt !== null).length,
      oro: perc >= P.oro,
    };
  }

  // Titolo e frase per la schermata finale.
  function esito(R, P) {
    let titolo;
    if (R.perc >= 96) titolo = 'Metronomo umano!';
    else if (R.oro) titolo = 'A tempo!';
    else if (R.perc >= P.oro - 12) titolo = 'Quasi a tempo';
    else titolo = 'Fuori tempo';
    let dettaglio;
    if (R.presi < 4) dettaglio = 'Hai preso solo ' + R.presi + ' battiti su ' + P.colpi + '.';
    else {
      dettaglio = 'Scarto medio ' + (R.errSuono == null ? '–' : R.errSuono) + ' ms col suono, ' +
        (R.errSenza == null ? '–' : R.errSenza) + ' ms da solo.';
      if (R.deriva != null && R.deriva <= -40) dettaglio += ' Da solo hai accelerato.';
      else if (R.deriva != null && R.deriva >= 40) dettaglio += ' Da solo hai rallentato.';
    }
    if (R.extra >= 3) dettaglio += ' ' + R.extra + ' tocchi in più.';
    return { titolo, dettaglio };
  }

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // ---------- generatore ----------
  // generate(seme, livello) → { bpm, periodo, conta, conSuono, senza, colpi, guida, tolleranza, compensa, pesoSenza, oro }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('ritmo|' + levelName + '|' + seed);
    r();
    const bpm = L.bpm[0] + Math.floor(r() * (L.bpm[1] - L.bpm[0] + 1));
    return {
      seed: String(seed), level: levelName,
      bpm,
      periodo: 60000 / bpm,
      conta: CONTA,
      conSuono: CON_SUONO,
      senza: SENZA,
      colpi: CON_SUONO + SENZA,
      guida: L.guida,
      tolleranza: L.tolleranza,
      compensa: COMPENSA,
      pesoSenza: PESO_SENZA,
      oro: L.oro,
    };
  }

  const api = {
    LEVELS, CONTA, CON_SUONO, SENZA, PESO_SENZA, COMPENSA,
    rng, hashString, dayNumber,
    battiti, punteggio, esito, mediana,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ritmo = api;
})(typeof window !== 'undefined' ? window : globalThis);
