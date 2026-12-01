// Calcolo — motore della sfida «Calcolo lampo» (prototipo, solo logica, niente interfaccia)
// Regola: 30 secondi di operazioni veloci; per ognuna tre risposte, tocchi quella giusta.
// Il punteggio è quante giuste in 30 secondi. Ogni errore ferma i tasti per un momento,
// e la pausa cresce a ogni errore: toccare a caso non conviene.
//
// Convenzioni:
//  - ogni domanda è { a, op, b, r, testo, opzioni:[3 numeri in ordine crescente], giusta: indice }
//  - op è '+', '-' o '×' (nel testo il meno è il segno tipografico «−»)
//  - il seme è la data 'AAAA-MM-GG': la sequenza del giorno è uguale per tutti
//
// Uso nel browser: <script src="calcolo.js"></script> → oggetto globale `Calcolo`.
// Uso in Node: const Calcolo = require('./calcolo.js').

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
  const intero = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  function pesca(r, pesi) {
    let x = r() * pesi.reduce((s, p) => s + p[1], 0);
    for (const [v, p] of pesi) { x -= p; if (x < 0) return v; }
    return pesi[pesi.length - 1][0];
  }

  // Livelli: tipi di domanda con il loro peso, soglia d'oro (giuste in 30 s, calibrata con i test).
  //  facile: somme e sottrazioni entro il 20 · medio: entro il 100 · difficile: entro il 150 con riporto, e tabelline
  const LEVELS = {
    facile: { secondi: 30, oro: 25, tipi: [['somma1', 1], ['diff1', 1]] },
    medio: { secondi: 30, oro: 15, tipi: [['somma21', 3], ['diff21', 3], ['decine', 1.5], ['somma22', 2.5]] },
    difficile: { secondi: 30, oro: 12, tipi: [['somma22r', 3.5], ['diff22', 3], ['per', 3.5]] },
  };
  const ERRORI_ORO = 3;
  const QUANTE = 120; // più domande di quante se ne possano fare in 30 secondi

  // La pausa dopo l'errore numero k (1, 2, 3…): 1 s, poi mezzo secondo in più ogni volta, al massimo 3 s.
  function multa(k) { return Math.min(3000, 1000 + 500 * (Math.max(1, k) - 1)); }

  // ---------- le domande ----------
  function domanda(tipo, r) {
    let a, b, op;
    switch (tipo) {
      case 'somma1': op = '+'; a = intero(r, 1, 9); b = intero(r, 1, 9); if (a + b < 4) b += 3; break;
      case 'diff1': { op = '-'; const ris = intero(r, 1, 9); b = intero(r, 1, 9); a = ris + b; break; }
      case 'somma21': op = '+'; a = intero(r, 12, 89); b = intero(r, 3, 9); if (a + b > 99) a -= 10; break;
      case 'diff21': op = '-'; a = intero(r, 13, 99); b = intero(r, 3, 9); break;
      case 'decine': {
        const d = 10 * intero(r, 1, 4);
        if (r() < 0.5) { op = '+'; a = intero(r, 11, 99 - d); b = d; }
        else { op = '-'; a = intero(r, d + 5, 99); b = d; }
        break;
      }
      case 'somma22': op = '+'; a = intero(r, 11, 59); b = intero(r, 11, Math.min(39, 99 - a)); break;
      case 'somma22r': {
        // due cifre più due cifre, quasi sempre col riporto
        op = '+'; a = intero(r, 15, 89); b = intero(r, 15, 89);
        if ((a % 10) + (b % 10) < 10 && r() < 0.8) b = b - (b % 10) + (9 - (a % 10)) + intero(r, 1, a % 10 || 1);
        if (b > 89) b -= 10;
        if (a + b > 150) a -= 30;
        break;
      }
      case 'diff22': { op = '-'; a = intero(r, 31, 99); b = intero(r, 12, a - 6); break; }
      case 'per': {
        // tabelline dal 2 al 9, un po' più spesso quelle difficili (6, 7, 8, 9)
        const f = () => (r() < 0.6 ? intero(r, 6, 9) : intero(r, 2, 9));
        op = '×'; a = f(); b = f();
        break;
      }
      default: throw new Error('Calcolo: tipo sconosciuto ' + tipo);
    }
    const ris = op === '+' ? a + b : op === '-' ? a - b : a * b;
    return { a, op, b, r: ris, tipo, testo: a + ' ' + (op === '-' ? '−' : op) + ' ' + b };
  }

  // Due risposte sbagliate credibili, vicine a quella giusta: ±1, ±2, ±10 (riporto dimenticato),
  // per le tabelline la riga o la colonna accanto. La posizione della giusta (prima, in mezzo, ultima)
  // si sceglie prima, così è uniforme anche se le opzioni si mostrano in ordine crescente.
  function opzioni(q, level, r) {
    const R = q.r;
    let vicini;
    if (q.op === '×') vicini = [R - q.a, R + q.a, R - q.b, R + q.b, R + 10, R - 10, R + 1, R - 1];
    else if (level === 'facile') vicini = [R - 1, R + 1, R - 2, R + 2, R - 3, R + 3];
    else vicini = [R - 1, R + 1, R - 10, R + 10, R - 2, R + 2, R - 11, R + 11, R - 9, R + 9];
    vicini = vicini.filter((v, i, a) => v >= 0 && v !== R && a.indexOf(v) === i);
    const sotto = vicini.filter(v => v < R), sopra = vicini.filter(v => v > R);
    const pos = [0, 1, 2].filter(p => sotto.length >= 2 - p && sopra.length >= p);
    const p = pos[Math.floor(r() * pos.length)];
    // i primi vicini della lista sono i più credibili: si pesca tra i primi tre di ogni lato
    const prendi = (lista, k) => {
      const l = lista.slice(), out = [];
      while (out.length < k) out.push(l.splice(Math.floor(r() * Math.min(3, l.length)), 1)[0]);
      return out;
    };
    const valori = prendi(sotto, 2 - p).concat([R], prendi(sopra, p)).sort((x, y) => x - y);
    return { opzioni: valori, giusta: valori.indexOf(R) };
  }

  // ---------- generatore ----------
  // generate(seme, livello) → { secondi, oro, domande:[…] }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('calcolo|' + levelName + '|' + seed);
    const domande = [];
    while (domande.length < QUANTE) {
      const q = domanda(pesca(r, L.tipi), r);
      const prima = domande[domande.length - 1];
      // niente doppioni di fila: né la stessa domanda né la stessa risposta
      if (prima && (prima.testo === q.testo || prima.r === q.r)) continue;
      if (domande.slice(-6).some(d => d.testo === q.testo)) continue;
      Object.assign(q, opzioni(q, levelName, r));
      domande.push(q);
    }
    return { seed: String(seed), level: levelName, secondi: L.secondi, oro: L.oro, erroriOro: ERRORI_ORO, domande };
  }

  // ---------- il punteggio ----------
  const virgola = (x, d) => x.toFixed(d).replace('.', ',');
  const errTesto = e => e === 0 ? 'senza errori' : e + (e === 1 ? ' errore' : ' errori');

  // dati = { giuste, errori }
  function esito(P, dati) {
    const giuste = dati.giuste | 0, errori = dati.errori | 0;
    const veloce = giuste >= P.oro, oro = veloce && errori <= ERRORI_ORO;
    const rapporto = giuste / P.oro;
    const titolo = oro ? 'Mente lampo!' : rapporto >= 0.85 ? 'Che velocità!' : rapporto >= 0.6 ? 'Bei conti!' : 'Conti in riscaldamento!';
    const dettaglio = giuste
      ? 'Una risposta giusta ogni ' + virgola(P.secondi / giuste, 1) + ' secondi.'
      : 'Nessuna giusta questa volta: domani si rifà.';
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

  const api = { LEVELS, ERRORI_ORO, rng, hashString, multa, domanda, opzioni, esito, generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calcolo = api;
})(typeof window !== 'undefined' ? window : globalThis);
