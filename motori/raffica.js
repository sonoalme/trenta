// Raffica — motore della sfida «Parola a raffica» (prototipo, solo logica, niente interfaccia)
// Regola: c'è una parola del giorno; la scrivi più volte che puoi in 30 secondi (modalità «tempo»)
// oppure la scrivi giusta un certo numero di volte nel minor tempo possibile (modalità «volte»).
//
// Convenzioni:
//  - le parole sono minuscole, senza accenti né apostrofi, solo lettere a-z
//  - il testo scritto si confronta senza maiuscole e senza spazi (normalizza)
//  - il seme è la data 'AAAA-MM-GG': parola e modalità del giorno sono uguali per tutti
//
// Uso nel browser: <script src="raffica.js"></script> → oggetto globale `Raffica`.
// Uso in Node: const Raffica = require('./raffica.js').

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

  // ---------- le parole ----------
  // Divertenti da scrivere: animali, cibi, giochi, cose di casa. Niente parole volgari, tristi o a doppio senso.
  // facile 5–7 lettere, medio 8–10, difficile 11–14 (quasi tutte con doppie o gruppi come «gli», «sc», «ch»).
  const PAROLE = {
    facile: [
      'gatto', 'pizza', 'zebra', 'mango', 'koala', 'panda', 'tigre', 'polpo', 'cocco', 'bolla',
      'pallone', 'fragola', 'limone', 'gelato', 'cannolo', 'torta', 'zucca', 'carota', 'anguria', 'melone',
      'ananas', 'tazza', 'ruota', 'barca', 'treno', 'razzo', 'robot', 'drago', 'magia', 'stella',
      'nuvola', 'lumaca', 'grillo', 'formica', 'vespa', 'riccio', 'volpe', 'giraffa', 'canguro', 'criceto',
      'delfino', 'balena', 'medusa', 'vongola', 'ciuffo', 'baffo', 'tappo', 'gomma', 'pappa', 'cuccia',
      'zigzag', 'bombo', 'palla', 'bambola', 'trenino', 'scivolo', 'giostra', 'pupazzo', 'tamburo', 'violino',
      'flauto', 'ravioli', 'lasagna', 'gnocchi', 'panino', 'gazzosa', 'scimmia', 'civetta', 'pavone', 'struzzo',
      'pulcino', 'papera', 'mucca', 'cavallo', 'lontra', 'castoro', 'gattino', 'iguana', 'zanzara', 'calzino',
      'sciarpa', 'pigiama', 'cuscino', 'ciotola', 'padella', 'divano', 'tappeto', 'lampada', 'bottone', 'matita',
      'zaino', 'forbici', 'pallina', 'biglia', 'domino', 'fischio', 'salame', 'biscia', 'orsetto', 'pecora',
    ],
    medio: [
      'pinguino', 'ciliegia', 'biscotto', 'pomodoro', 'mirtillo', 'farfalla', 'cammello', 'coniglio', 'topolino', 'granchio',
      'aquilone', 'altalena', 'chitarra', 'frittata', 'polpetta', 'focaccia', 'cornetto', 'confetto', 'crostata', 'nocciola',
      'patatine', 'frullato', 'limonata', 'spremuta', 'procione', 'lombrico', 'scarabeo', 'lucciola', 'tacchino', 'maialino',
      'capretta', 'asinello', 'tricheco', 'marmotta', 'cucciolo', 'bassotto', 'calamaro', 'aragosta', 'ombrello', 'ciabatta',
      'tulipano', 'girasole', 'capriola', 'arancino', 'cappello', 'pennello', 'forchetta', 'cucchiaio', 'girandola', 'bombolone',
      'caramella', 'zucchero', 'formaggio', 'merendina', 'aranciata', 'tartaruga', 'libellula', 'cagnolino', 'pecorella', 'ranocchio',
      'moscerino', 'sbadiglio', 'solletico', 'ghirigoro', 'pallavolo', 'bollicine', 'maritozzo', 'ruzzolone', 'girotondo', 'grattugia',
      'cavatappi', 'aeroplano', 'motoscafo', 'pantofola', 'lucertola', 'arcobaleno', 'coccinella', 'palloncino', 'coriandoli', 'tortellini',
      'tramezzino', 'cioccolato', 'liquirizia', 'marmellata', 'mozzarella', 'prosciutto', 'parmigiano', 'pistacchio', 'cappuccino', 'ippopotamo',
      'porcospino', 'pappagallo', 'scoiattolo', 'cavalletta', 'maggiolino', 'barboncino', 'camaleonte', 'salamandra', 'gamberetto', 'pesciolino',
      'zanzariera', 'spazzolino', 'nascondino', 'sgabuzzino', 'pizzicotto', 'ghiacciolo', 'mattarello', 'frullatore', 'paracadute', 'elicottero',
      'chiocciola', 'trampolino', 'pettirosso', 'bruschetta', 'giocoliere', 'ombrellone', 'millepiedi', 'scacchiera', 'mortadella', 'prezzemolo',
    ],
    difficile: [
      'scarabocchio', 'ornitorinco', 'coccodrillo', 'pipistrello', 'fenicottero', 'anatroccolo', 'cavalluccio', 'zuzzurellone', 'scioglilingua', 'acchiappasogni',
      'scompigliato', 'sgranocchiare', 'pasticcione', 'pasticceria', 'caramellina', 'cioccolatino', 'stuzzicadenti', 'schiaccianoci', 'tagliaunghie', 'sbadigliare',
      'solleticare', 'bagnoschiuma', 'spaghettata', 'scoppiettare', 'stracciatella', 'portaombrelli', 'pappagallino', 'scoiattolino', 'tartarughina', 'grattacielo',
      'sottomarino', 'filastrocca', 'chiacchierone', 'chiacchierata', 'spumeggiante', 'gorgogliare', 'pasticciare', 'pallacanestro', 'pattinaggio', 'acchiapparella',
      'campanellino', 'caleidoscopio', 'sbaciucchiare', 'scricchiolio', 'sghignazzare', 'stropicciato', 'arrampicata', 'ciambellone', 'sfogliatella', 'scodinzolare',
      'apribottiglie', 'lavastoviglie', 'monopattino', 'margheritina', 'scombussolato', 'pappardelle', 'tagliatelle', 'orecchiette', 'spaghettini', 'millefoglie',
      'caciocavallo', 'spazzacamino', 'pozzanghera', 'pallottoliere', 'scaccomatto', 'nascondiglio', 'cappuccetto', 'sgocciolare', 'pioggerellina', 'bigliettino',
      'francobollo', 'accoccolarsi', 'rinoceronte', 'orangotango', 'mongolfiera', 'abracadabra', 'capitombolo', 'peperoncino', 'salvadanaio', 'saltimbanco',
    ],
  };

  // Livelli: lettere della parola, durata della modalità «tempo», quante volte nella modalità «volte»,
  // e la velocità da tessera d'oro in lettere al secondo (calibrata con i tentativi simulati del test).
  // Le parole lunghe con doppie e gruppi si scrivono più lente: la velocità d'oro scende un poco.
  const LEVELS = {
    facile: { lettere: [5, 7], secondi: 30, volte: 15, cps: 4.8 },
    medio: { lettere: [8, 10], secondi: 30, volte: 15, cps: 4.6 },
    difficile: { lettere: [11, 14], secondi: 30, volte: 10, cps: 4.3 },
  };
  const PAUSA = 0.3;          // secondi persi tra una parola e la successiva (si ricomincia da capo)
  const ERRORI_ORO = 3;       // la tessera d'oro ammette al massimo 3 errori
  const LIMITE_VOLTE = 120;   // nella modalità «volte», dopo 2 minuti la prova si chiude da sola

  // ---------- confronto ----------
  function normalizza(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

  // Confronta il testo scritto con la parola: quante lettere giuste dall'inizio,
  // dove sta il primo errore (-1 se non c'è) e se la parola è completa.
  function confronta(parola, testo) {
    const t = normalizza(testo);
    let k = 0;
    while (k < t.length && k < parola.length && t[k] === parola[k]) k++;
    const errore = k < t.length ? k : -1;
    return { giuste: k, errore, completa: errore < 0 && k === parola.length };
  }

  // ---------- soglie d'oro ----------
  // Tempo per una parola a velocità d'oro: lettere / cps, più la pausa per ricominciare.
  function soglie(parola, level) {
    const L = LEVELS[level] || LEVELS.medio;
    const n = parola.length;
    const perParola = n / L.cps + PAUSA;
    return {
      // modalità «tempo»: quante parole in L.secondi (arrotondato al più vicino)
      tempo: Math.max(2, Math.round(L.secondi / perParola)),
      // modalità «volte»: in quanti secondi (la prima parola non ha pausa), arrotondato al mezzo secondo sopra
      volte: Math.ceil((L.volte * perParola - PAUSA) * 2) / 2,
    };
  }

  // ---------- testi ----------
  const virgola = (x, d) => x.toFixed(d).replace('.', ',');
  function fmtSec(ms) { return virgola(Math.round(ms / 100) / 10, 1) + ' s'; }
  function fmtSoglia(s) { return (Number.isInteger(s) ? String(s) : virgola(s, 1)) + ' s'; }
  const errTesto = e => e === 0 ? 'senza errori' : e + (e === 1 ? ' errore' : ' errori');

  // Il risultato da mostrare e da mettere nella cartolina.
  // dati = { parole, errori, ms }: parole giuste, errori fatti, millisecondi di gioco
  // (nella modalità «tempo» ms è la durata intera; nella «volte» il tempo per finire o il limite).
  function esito(P, modo, dati) {
    const L = LEVELS[P.level] || LEVELS.medio;
    const parole = dati.parole | 0, errori = dati.errori | 0;
    const ms = Math.max(1, dati.ms);
    const S = P.soglie;
    const cps = parole * P.parola.length / (ms / 1000);
    const pochiErrori = errori <= ERRORI_ORO;
    let v, l, riga, oro, rapporto, notaOro, nota;
    const w = '«' + P.parola + '»';
    if (modo === 'tempo') {
      v = String(parole);
      l = parole === 1 ? 'volta in ' + L.secondi + ' s' : 'volte in ' + L.secondi + ' s';
      riga = w + ' ×' + parole + ' in ' + L.secondi + ' s · ' + errTesto(errori);
      const veloce = parole >= S.tempo;
      oro = veloce && pochiErrori;
      rapporto = parole / S.tempo;
      notaOro = 'Almeno ' + S.tempo + ' in ' + L.secondi + ' s, con al massimo ' + ERRORI_ORO + ' errori: tessera d’oro.';
      nota = veloce
        ? 'Veloce da oro, ma con più di ' + ERRORI_ORO + ' errori la tessera non è d’oro.'
        : 'Con ' + S.tempo + ' o più (e al massimo ' + ERRORI_ORO + ' errori) sarebbe stata d’oro.';
    } else {
      const finita = parole >= L.volte;
      if (finita) {
        v = fmtSec(ms);
        l = 'per ' + L.volte + ' volte';
        riga = w + ' ×' + L.volte + ' in ' + fmtSec(ms) + ' · ' + errTesto(errori);
      } else {
        v = parole + ' di ' + L.volte;
        l = 'in ' + Math.round(ms / 1000) + ' s';
        riga = w + ' ×' + parole + ' di ' + L.volte + ' · tempo scaduto';
      }
      const veloce = finita && ms <= S.volte * 1000;
      oro = veloce && pochiErrori;
      rapporto = finita ? (S.volte * 1000) / ms : 0.4 * parole / L.volte;
      notaOro = L.volte + ' volte in ' + fmtSoglia(S.volte) + ' o meno, con al massimo ' + ERRORI_ORO + ' errori: tessera d’oro.';
      nota = veloce
        ? 'Veloce da oro, ma con più di ' + ERRORI_ORO + ' errori la tessera non è d’oro.'
        : 'In ' + fmtSoglia(S.volte) + ' o meno (e al massimo ' + ERRORI_ORO + ' errori) sarebbe stata d’oro.';
    }
    const titolo = oro ? 'Dita di fulmine!'
      : rapporto >= 0.85 ? 'Che raffica!'
        : rapporto >= 0.6 ? 'Bel ritmo!'
          : 'Dita in riscaldamento!';
    const cpsT = virgola(cps, 1) + ' lettere al secondo';
    const dettaglio = modo === 'tempo'
      ? 'Hai scritto ' + w + ' ' + (parole === 1 ? 'una volta' : parole + ' volte') + ': ' + cpsT + '.'
      : (parole >= L.volte ? L.volte + ' volte ' + w + ' a ' + cpsT + '.' : 'Ne hai scritte ' + parole + ' di ' + L.volte + ' prima dello scadere.');
    return {
      titolo, dettaglio, cps, oro,
      punti: { v, l, riga, oro, notaOro, nota, v2: { v: String(errori), l: errori === 1 ? 'errore' : 'errori' } },
    };
  }

  // ---------- generatore ----------
  // La parola del giorno: ogni livello ha la sua lista rimescolata una volta per tutte (seme fisso)
  // e il giorno ne sceglie una col numero del giorno, così per tanti giorni di fila non si ripete.
  const ORDINE = {};
  function ordine(level) {
    if (!ORDINE[level]) ORDINE[level] = shuffle(PAROLE[level].slice(), rng('raffica|lista|' + level));
    return ORDINE[level];
  }

  // generate(seme, livello) → { parola, modo, secondi, volte, limite, soglie, ... }
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const lista = ordine(levelName);
    const d = dayNumber(seed);
    const k = d == null ? hashString('raffica|' + seed) : d;
    const parola = lista[((k % lista.length) + lista.length) % lista.length];
    // la modalità la sceglie il giorno, uguale per tutti i livelli
    const modo = rng('raffica|modo|' + seed)() < 0.5 ? 'tempo' : 'volte';
    return {
      seed: String(seed), level: levelName,
      parola,
      modo,
      secondi: L.secondi,
      volte: L.volte,
      limite: LIMITE_VOLTE,
      erroriOro: ERRORI_ORO,
      soglie: soglie(parola, levelName),
    };
  }

  const api = {
    LEVELS, PAROLE, PAUSA, ERRORI_ORO, LIMITE_VOLTE,
    rng, hashString, shuffle, dayNumber,
    normalizza, confronta, soglie, esito, fmtSec,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Raffica = api;
})(typeof window !== 'undefined' ? window : globalThis);
