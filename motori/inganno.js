// Inganno — motore della sfida «Che colore?» (effetto Stroop; prototipo, solo logica, niente interfaccia)
// Regola: compare il nome di un colore scritto con l'inchiostro di un altro colore.
// Tocchi il colore dell'inchiostro, non quello scritto, tra quattro tondi. 30 secondi, quante giuste.
// Ogni errore ferma i tondi per un momento, e la pausa cresce a ogni errore.
//
// Convenzioni:
//  - quattro colori fissi, scelti per restare distinti anche a chi vede male rosso e verde
//    (distanza in OKLab controllata nel test simulando protanopia, deuteranopia e tritanopia);
//    dentro ogni tondo c'è anche l'iniziale del colore
//  - ogni prova è { parola, inchiostro, ordine }: indici nei COLORI; ordine = colori dei tondi da sinistra
//  - il seme è la data 'AAAA-MM-GG': la sequenza del giorno è uguale per tutti
//
// Uso nel browser: <script src="inganno.js"></script> → oggetto globale `Inganno`.
// Uso in Node: const Inganno = require('./inganno.js').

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

  // I quattro colori: tinta per il tema chiaro e per quello scuro (un poco più accesa sul fondo scuro);
  // inchiostro della lettera dentro il tondo.
  const COLORI = [
    { id: 'rosso', nome: 'ROSSO', lettera: 'R', chiaro: '#C21F2A', scuro: '#E8302C', letteraColore: '#FFFFFF' },
    { id: 'blu', nome: 'BLU', lettera: 'B', chiaro: '#1356E6', scuro: '#3F82FA', letteraColore: '#FFFFFF' },
    { id: 'giallo', nome: 'GIALLO', lettera: 'G', chiaro: '#F5C000', scuro: '#FFDA2E', letteraColore: '#3A2C00' },
    { id: 'verde', nome: 'VERDE', lettera: 'V', chiaro: '#18AE87', scuro: '#30D0A6', letteraColore: '#FFFFFF' },
  ];

  // Livelli: quante prove «oneste» (parola e inchiostro uguali), se i tondi cambiano posto a ogni prova,
  // soglia d'oro (giuste in 30 s, calibrata con i test).
  const LEVELS = {
    facile: { secondi: 30, congruenti: 0.3, mescola: false, oro: 34 },
    medio: { secondi: 30, congruenti: 0.2, mescola: false, oro: 32 },
    difficile: { secondi: 30, congruenti: 0.15, mescola: true, oro: 24 },
  };
  const ERRORI_ORO = 3;
  const QUANTE = 150; // più prove di quante se ne possano fare in 30 secondi

  // La pausa dopo l'errore numero k (1, 2, 3…): 1 s, poi mezzo secondo in più ogni volta, al massimo 3 s.
  function multa(k) { return Math.min(3000, 1000 + 500 * (Math.max(1, k) - 1)); }

  // ---------- generatore ----------
  // generate(seme, livello) → { colori, secondi, oro, mescola, prove:[{ parola, inchiostro, ordine }] }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('inganno|' + levelName + '|' + seed);
    const fisso = [0, 1, 2, 3];
    const prove = [];
    while (prove.length < QUANTE) {
      const ink = Math.floor(r() * 4);
      let parola = ink;
      if (r() >= L.congruenti) parola = (ink + 1 + Math.floor(r() * 3)) % 4;
      const prima = prove[prove.length - 1], primaPrima = prove[prove.length - 2];
      // niente prova uguale alla precedente, la stessa parola due volte di fila,
      // né lo stesso inchiostro tre volte di fila
      if (prima && (prima.parola === parola || (prima.inchiostro === ink && prima.parola === parola))) continue;
      if (prima && primaPrima && prima.inchiostro === ink && primaPrima.inchiostro === ink) continue;
      // la parola non deve essere l'inchiostro di prima (troppo facile da confondere col tocco appena fatto)
      if (prima && parola === prima.inchiostro && parola !== ink && r() < 0.5) continue;
      let ordine = fisso;
      if (L.mescola) {
        // i tondi cambiano posto, ma mai uguali alla prova prima
        do { ordine = shuffle(fisso.slice(), r); } while (prima && ordine.join() === prima.ordine.join());
      }
      prove.push({ parola, inchiostro: ink, ordine: ordine.slice() });
    }
    return { seed: String(seed), level: levelName, colori: COLORI, secondi: L.secondi, oro: L.oro, mescola: L.mescola, erroriOro: ERRORI_ORO, prove };
  }

  // ---------- il punteggio ----------
  const virgola = (x, d) => x.toFixed(d).replace('.', ',');
  const errTesto = e => e === 0 ? 'senza errori' : e + (e === 1 ? ' errore' : ' errori');

  // dati = { giuste, errori }
  function esito(P, dati) {
    const giuste = dati.giuste | 0, errori = dati.errori | 0;
    const veloce = giuste >= P.oro, oro = veloce && errori <= ERRORI_ORO;
    const rapporto = giuste / P.oro;
    const titolo = oro ? 'Occhio di falco!' : rapporto >= 0.85 ? 'Non ti fai ingannare!' : rapporto >= 0.6 ? 'Bella mira!' : 'Che confusione!';
    const dettaglio = giuste
      ? 'Un colore giusto ogni ' + virgola(P.secondi / giuste, 2) + ' secondi' + (errori ? '; ' + errTesto(errori) + '.' : ', senza farti ingannare.')
      : 'Nessun colore giusto: l’inganno ha vinto, domani si rifà.';
    return {
      titolo, dettaglio, oro,
      punti: {
        v: String(giuste), l: (giuste === 1 ? 'giusta' : 'giuste') + ' in ' + P.secondi + ' s',
        riga: giuste + (giuste === 1 ? ' giusta' : ' giuste') + ' in ' + P.secondi + ' s · ' + errTesto(errori),
        oro,
        notaOro: 'Almeno ' + P.oro + ' giuste con al massimo ' + ERRORI_ORO + ' errori: tessera d’oro.',
        nota: veloce
          ? 'Velocità da oro, ma con più di ' + ERRORI_ORO + ' errori la tessera non è d’oro.'
          : 'Con ' + P.oro + ' giuste o più (e al massimo ' + ERRORI_ORO + ' errori) sarebbe stata d’oro.',
        v2: { v: String(errori), l: errori === 1 ? 'errore' : 'errori' },
      },
    };
  }

  const api = { COLORI, LEVELS, ERRORI_ORO, rng, hashString, shuffle, multa, esito, generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Inganno = api;
})(typeof window !== 'undefined' ? window : globalThis);
