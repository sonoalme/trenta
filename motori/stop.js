// Stop — motore della sfida del cronometro (prototipo, solo logica, niente interfaccia)
// Regola: il cronometro parte dal tocco su «Via». Le cifre si vedono solo all'inizio, poi spariscono:
// bisogna fermarlo con un tocco esattamente al tempo del giorno (per esempio 9,00 s).
// Un solo tentativo. Punteggio: lo scarto in centesimi di secondo (più piccolo è meglio).
//
// Livelli:
//  - facile: obiettivo intero tra 6 e 9 s, cifre visibili per 5 s, poi un pallino pulsa a ogni secondo pieno;
//  - medio: obiettivo intero tra 7 e 12 s, cifre visibili per 3 s, poi il pallino resta fermo;
//  - difficile: obiettivo a mezzi secondi tra 8 e 14 s, cifre visibili per 1,5 s, pallino fermo.
//
// Tutti i tempi sono in millisecondi; lo scarto è in centesimi interi con il segno
// (positivo = fermato dopo l'obiettivo, negativo = prima).
//
// Uso nel browser: <script src="stop.js"></script> → oggetto globale `Stop`.
// Uso in Node: const Stop = require('./stop.js').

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

  // min/max: obiettivo in secondi; passo: 1 = secondi interi, 0.5 = mezzi secondi.
  // visibile: per quanti ms si vedono le cifre. battito: il pallino pulsa a ogni secondo pieno.
  // oro: scarto massimo (in centesimi, in valore assoluto) per la tessera d'oro.
  // Le soglie vengono dalla calibrazione di test-stop.js (circa il 25-35% dei tentativi buoni).
  const LEVELS = {
    facile: { min: 6, max: 9, passo: 1, visibile: 5000, battito: true, oro: 3 },
    medio: { min: 7, max: 12, passo: 1, visibile: 3000, battito: false, oro: 10 },
    difficile: { min: 8, max: 14, passo: 0.5, visibile: 1500, battito: false, oro: 15 },
  };
  // Se nessuno tocca, il cronometro si ferma da solo dopo l'obiettivo più questo margine.
  const MARGINE = 5000;
  // Un tocco prima di questo tempo dal via non ferma niente (è il dito che si stacca da «Via»).
  const GUARDIA = 250;

  // ---------- formati ----------
  const pad2 = n => String(n).padStart(2, '0');
  // Centesimi interi → '9,13'
  function cifre(c) {
    c = Math.max(0, Math.round(c));
    return Math.floor(c / 100) + ',' + pad2(c % 100);
  }
  // Il cronometro che corre: si tronca ai centesimi (non arriva mai a 9,00 prima del tempo).
  function vivo(ms) { return cifre(Math.floor(Math.max(0, ms) / 10)); }
  // Obiettivo in ms → '9,00 s'
  function tempo(ms) { return cifre(Math.round(ms / 10)) + ' s'; }
  // Scarto in centesimi col segno → '+0,13 s', '−0,08 s', '0,00 s'
  function testoScarto(c) {
    const s = c > 0 ? '+' : c < 0 ? '−' : '';
    return s + cifre(Math.abs(c)) + ' s';
  }

  // ---------- punteggio ----------
  // Scarto col segno, in centesimi interi, tra il tempo fermato e l'obiettivo.
  function scarto(fermato, obiettivo) { return Math.round((fermato - obiettivo) / 10); }

  // Tutto quello che serve alla schermata finale, da un tempo fermato (ms dal via).
  // Il tempo mostrato si ricava dallo scarto, così «9,13» e «+0,13» tornano sempre.
  function esito(fermato, P) {
    const c = scarto(fermato, P.obiettivo);
    const ass = Math.abs(c);
    const oro = ass <= P.oro;
    const mostrato = P.obiettivo + c * 10;
    let titolo;
    if (ass === 0) titolo = 'Perfetto!';
    else if (oro) titolo = 'Centrato!';
    else if (ass <= 3 * P.oro) titolo = c < 0 ? 'Quasi, un filo presto' : 'Quasi, un filo tardi';
    else titolo = c < 0 ? 'Troppo presto!' : 'Troppo tardi!';
    const quanto = ass === 1 ? 'un centesimo' : ass + ' centesimi';
    const dettaglio = ass === 0
      ? 'Fermato a ' + tempo(mostrato) + ' spaccati, senza vedere le cifre.'
      : 'Fermato a ' + tempo(mostrato) + ': ' + quanto + (c < 0 ? ' prima' : ' dopo') + ' dei ' + tempo(P.obiettivo) + '.';
    return { cent: c, ass, oro, mostrato, testo: testoScarto(c), titolo, dettaglio };
  }

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // ---------- generatore ----------
  function shuffle(arr, r) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  // Quale degli obiettivi possibili tocca a questo giorno. Con una data i giorni vanno a blocchi:
  // in ogni blocco di «scelte» giorni ogni obiettivo esce una volta sola, in un ordine mescolato dal seme,
  // e il primo di un blocco non è mai uguale all'ultimo del blocco prima: mai lo stesso obiettivo due giorni di fila.
  function scelta(seed, levelName, scelte) {
    const d = dayNumber(seed);
    if (d === null) { const r = rng('stop|' + levelName + '|' + seed); r(); return Math.floor(r() * scelte); }
    const ordine = b => shuffle(Array.from({ length: scelte }, (_, i) => i), rng('stop|' + levelName + '|blocco|' + b));
    const b = Math.floor(d / scelte), o = ordine(b);
    if (scelte >= 3 && o[0] === ordine(b - 1)[scelte - 1]) [o[0], o[1]] = [o[1], o[0]];
    return o[d - b * scelte];
  }

  // generate(seme, livello) → { obiettivo, visibile, battito, oro, limite, guardia }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const scelte = Math.round((L.max - L.min) / L.passo) + 1;
    const obiettivo = Math.round((L.min + scelta(seed, levelName, scelte) * L.passo) * 1000);
    return {
      seed: String(seed), level: levelName,
      obiettivo,
      visibile: L.visibile,
      battito: L.battito,
      oro: L.oro,
      limite: obiettivo + MARGINE,
      guardia: GUARDIA,
    };
  }

  const api = {
    LEVELS, MARGINE, GUARDIA,
    rng, hashString, dayNumber,
    cifre, vivo, tempo, testoScarto,
    scarto, esito,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stop = api;
})(typeof window !== 'undefined' ? window : globalThis);
