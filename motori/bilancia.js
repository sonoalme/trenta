// Bilancia — motore del mobile da mettere in equilibrio (prototipo, solo logica, niente interfaccia)
// Regola: appendi i pesi del vassoio ai ganci liberi perché ogni asta stia dritta:
// peso per distanza, a sinistra come a destra.
//
// Convenzioni:
//  - il mobile è un albero di aste; l'asta 0 è quella appesa al soffitto
//  - ogni asta ha il fulcro al centro e i ganci a distanze intere: pos = −4…−1 a sinistra, 1…4 a destra
//  - a un gancio è appeso un peso (un intero da 1 a 9) oppure un'altra asta (un sotto-mobile)
//  - un'asta è dritta quando la somma di peso × distanza a sinistra è uguale a quella a destra;
//    il peso di un sotto-mobile è la somma di tutti i pesi appesi sotto (le aste non pesano)
//  - lo «stato» è un array con un valore per gancio: il peso appeso, 0 se il gancio è vuoto
//    (per i ganci che reggono un'asta il valore non conta)
//  - la soluzione è unica: c'è un solo modo (a meno di scambiare pesi uguali) di appendere
//    i pesi del vassoio ai ganci vuoti con tutte le aste dritte
//  - il motore calcola anche la disposizione del disegno (unità del viewBox), così l'interfaccia
//    e le prove sanno che tutto entra nella tavola quasi quadrata
//  - il generatore lavora da un seme (la data, es. '2026-11-29'), quindi il puzzle del giorno è uguale per tutti
//
// Uso nel browser: <script src="bilancia.js"></script> → oggetto globale `Bilancia`.
// Uso in Node: const Bilancia = require('./bilancia.js').

(function (root) {
  'use strict';

  // ---------- numeri casuali da un seme (uguali a Cassetti) ----------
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
  const tra = (r, [a, b]) => a + Math.floor(r() * (b - a + 1));
  const pick = (arr, r) => arr[Math.floor(r() * arr.length)];

  // Numero del giorno da una data 'AAAA-MM-GG' (null se il seme non è una data).
  function dayNumber(seed) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  // ---------- livelli ----------
  // aste: quante aste ha il mobile; vassoio: quanti pesi da appendere; fissi: quanti pesi già appesi (indizi).
  const LEVELS = {
    facile: { aste: [1, 2], vassoio: [3, 4], fissi: [1, 2] },
    medio: { aste: [2, 3], vassoio: [5, 6], fissi: [1, 3] },
    difficile: { aste: [3, 4], vassoio: [7, 8], fissi: [1, 3] },
  };

  // ---------- geometria del disegno (unità del viewBox, condivise con l'interfaccia) ----------
  const GEOM = {
    WMIN: 280, WMAX: 360,   // larghezza del viewBox: si stringe per i mobili piccoli, così si vedono più grandi
    MARGINE: 8,             // spazio libero ai lati
    Y0: 40,                 // altezza del fulcro dell'asta in cima (sopra c'è il filo del soffitto)
    CALO: 118,              // filo tra un gancio e il fulcro del sotto-mobile appeso
    FILO: 22,               // filo tra un gancio e la punta del peso
    PUNTA: 1.25,            // distanza tra la punta della goccia e il centro del tondo, in raggi
    U_MIN: 23.5,            // passo minimo tra due ganci (due pesi grossi affiancati non si toccano)
    U_MIN_CIMA: 30,         // l'asta in cima è un po' più ariosa
    TAPPO: 9,               // l'asta sporge oltre l'ultimo gancio
    STACCO: 8,              // spazio minimo tra due sotto-mobili vicini
    PUNTE: 22,              // di quanto sale o scende al massimo l'estremità di un'asta inclinata
    MAXDEG: 18,             // inclinazione massima di un'asta corta
    MINDEG: 3,              // inclinazione minima di un'asta storta: anche uno squilibrio di 1 si vede
    SCALA: 10,              // squilibrio (peso × distanza) che porta l'asta a circa 3/4 dell'inclinazione massima
    PARTENZA: 3,            // squilibrio minimo di ogni asta alla partenza, così si vede bene da che parte pende
    SOTTO: 32,              // spazio sotto i pesi più bassi, per le oscillazioni
  };
  // Raggio del tondo di un peso: più il numero è grande, più il peso è un po' più grosso.
  function raggio(v) { return 14.5 + 0.75 * v; }
  const RMAX = raggio(9);
  function altezzaPeso(v) { return (GEOM.PUNTA + 1) * raggio(v); }

  // ---------- calcoli sullo stato ----------
  // Ordine «dal basso»: ogni asta viene dopo tutte le aste appese sotto di lei.
  function postordine(aste) {
    const out = [];
    (function visita(i) {
      for (const f of aste[i].figlie) visita(f);
      out.push(i);
    })(0);
    return out;
  }

  // Per ogni asta: momento a sinistra (sx), a destra (dx), differenza (diff = dx − sx, positiva se pende a destra)
  // e peso totale appeso sotto. I ganci vuoti valgono 0.
  function squilibri(P, stato) {
    const out = new Array(P.aste.length), tot = new Array(P.aste.length).fill(0);
    for (const i of P.postordine) {
      let sx = 0, dx = 0, t = 0;
      for (const h of P.aste[i].ganci) {
        const g = P.ganci[h];
        const w = g.figlia >= 0 ? tot[g.figlia] : (stato[h] || 0);
        t += w;
        if (g.pos < 0) sx -= g.pos * w; else dx += g.pos * w;
      }
      tot[i] = t;
      out[i] = { sx, dx, diff: dx - sx, peso: t };
    }
    return out;
  }
  // Inclinazione di ogni asta in gradi (positiva = scende a destra): 0 se è dritta, altrimenti cresce con lo
  // squilibrio da MINDEG fino al massimo dell'asta (curva morbida, sempre crescente, limitata).
  function angolo(P, i, diff) {
    if (!diff) return 0;
    const max = P.aste[i].maxDeg, min = Math.min(GEOM.MINDEG, max / 2);
    return Math.sign(diff) * (min + (max - min) * Math.tanh(Math.abs(diff) / GEOM.SCALA));
  }
  function inclinazioni(P, stato) { return squilibri(P, stato).map((s, i) => angolo(P, i, s.diff)); }
  function dritte(P, stato) { return squilibri(P, stato).map(s => s.diff === 0); }
  // Risolto: tutti i ganci vuoti hanno un peso e tutte le aste sono dritte.
  // Con la soluzione unica questo vuol dire proprio P.soluzione.
  function isSolved(P, stato) {
    for (const h of P.vuoti) if (!stato[h]) return false;
    // e i pesi appesi sono proprio quelli del vassoio
    const conta = {};
    for (const v of P.vassoio) conta[v] = (conta[v] || 0) + 1;
    for (const h of P.vuoti) { if (!conta[stato[h]]) return false; conta[stato[h]]--; }
    return squilibri(P, stato).every(s => s.diff === 0);
  }

  // ---------- conteggio delle soluzioni ----------
  // Prova tutte le assegnazioni dei pesi del vassoio ai ganci vuoti (i pesi uguali sono intercambiabili,
  // quindi si sceglie un valore per volta, non un pezzo). I ganci si riempiono dal basso e ogni asta
  // si controlla appena tutto quello che ha sotto è pieno: così si pota presto.
  function contaSoluzioni(P, limite) {
    limite = limite || 2;
    const nA = P.aste.length;
    const vuoto = new Uint8Array(P.ganci.length);
    for (const h of P.vuoti) vuoto[h] = 1;
    const ordine = [];
    for (const i of P.postordine) for (const h of P.aste[i].ganci) if (vuoto[h]) ordine.push(h);
    // dopo quale gancio dell'ordine un'asta ha tutto pieno sotto di sé
    const ultimo = new Array(nA).fill(-1);
    for (const i of P.postordine) {
      let u = -1;
      for (const h of P.aste[i].ganci) {
        const g = P.ganci[h];
        if (g.figlia >= 0) u = Math.max(u, ultimo[g.figlia]);
        else if (vuoto[h]) u = Math.max(u, ordine.indexOf(h));
      }
      ultimo[i] = u;
    }
    const controlli = ordine.map(() => []);
    const stato = P.inizio.slice();
    const tot = new Array(nA).fill(0);
    function bilancia(i) {
      let m = 0, t = 0;
      for (const h of P.aste[i].ganci) {
        const g = P.ganci[h];
        const w = g.figlia >= 0 ? tot[g.figlia] : stato[h];
        t += w; m += g.pos * w;
      }
      tot[i] = t;
      return m === 0;
    }
    // le aste senza ganci vuoti sotto si controllano subito (dal basso)
    for (const i of P.postordine) {
      if (ultimo[i] < 0) { if (!bilancia(i)) return 0; }
      else controlli[ultimo[i]].push(i);
    }
    const conta = new Map();
    for (const v of P.vassoio) conta.set(v, (conta.get(v) || 0) + 1);
    const valori = [...conta.keys()].sort((a, b) => a - b);
    let trovate = 0;
    (function prova(k) {
      if (k === ordine.length) { trovate++; return trovate >= limite; }
      const h = ordine[k];
      for (const v of valori) {
        const c = conta.get(v);
        if (!c) continue;
        conta.set(v, c - 1); stato[h] = v;
        let ok = true;
        for (const i of controlli[k]) if (!bilancia(i)) { ok = false; break; }
        const basta = ok && prova(k + 1);
        conta.set(v, c);
        if (basta) return true;
      }
      stato[h] = 0;
      return false;
    })(0);
    return trovate;
  }

  // ---------- generatore ----------
  // Insiemi di posizioni dei ganci per un'asta: almeno un gancio per lato. «Radi» quelli dove due ganci
  // vicini distano almeno 2 (tra −1 e 1 c'è il fulcro, quindi distano già 2): stanno in poco spazio.
  const INSIEMI = { cima: {}, sotto: {} };
  (function () {
    const P8 = [-4, -3, -2, -1, 1, 2, 3, 4];
    for (let m = 1; m < 256; m++) {
      const s = P8.filter((_, k) => m & (1 << k));
      if (s.length < 2 || s.length > 4) continue;
      if (!s.some(p => p < 0) || !s.some(p => p > 0)) continue;
      let rado = true;
      for (let k = 1; k < s.length; k++) if (s[k] - s[k - 1] < 2) rado = false;
      const larghe = s.some(p => Math.abs(p) === 4);
      for (const dove of larghe ? ['cima'] : ['cima', 'sotto']) {
        const T = INSIEMI[dove];
        T[s.length] = T[s.length] || { radi: [], tutti: [] };
        T[s.length].tutti.push(s);
        if (rado) T[s.length].radi.push(s);
      }
    }
  })();
  function posizioni(k, cima, r) {
    const T = INSIEMI[cima ? 'cima' : 'sotto'][k];
    return pick(T.radi.length && r() < 0.9 ? T.radi : T.tutti, r);
  }

  // Forma del mobile: quante aste, chi è appesa a chi (al massimo 3 piani, al massimo 2 sotto-mobili per asta),
  // quanti pesi per asta (almeno uno, almeno due per le aste in fondo) e dove stanno i ganci.
  function forma(L, r, nA) {
    const aste = [{ id: 0, padre: -1, gancio: -1, prof: 0, figlie: [], ganci: [] }];
    for (let i = 1; i < nA; i++) {
      const cand = aste.filter(a => a.prof < 2 && a.figlie.length < 2);
      const p = pick(cand, r);
      aste.push({ id: i, padre: p.id, gancio: -1, prof: p.prof + 1, figlie: [], ganci: [] });
      p.figlie.push(i);
    }
    // almeno un peso fisso per ogni asta in fondo, altrimenti alla partenza sarebbe già dritta (vuota)
    const foglie = aste.filter(a => !a.figlie.length).length;
    if (foglie > L.fissi[1]) return null;
    const nT = tra(r, L.vassoio), nF = tra(r, [Math.max(L.fissi[0], foglie), L.fissi[1]]), nW = nT + nF;
    const pesi = aste.map(a => (a.figlie.length ? 1 : 2));
    let resto = nW - pesi.reduce((s, x) => s + x, 0);
    if (resto < 0) return null;
    while (resto > 0) {
      const cand = aste.filter(a => pesi[a.id] + a.figlie.length < 4);
      if (!cand.length) return null;
      pesi[pick(cand, r).id]++;
      resto--;
    }
    const ganci = [];
    for (const a of aste) {
      const pos = posizioni(pesi[a.id] + a.figlie.length, a.id === 0, r).slice();
      // dove vanno i sotto-mobili: due sotto-mobili ai due estremi (così stanno larghi e i pesi
      // dell'asta pendono in mezzo, sopra di loro); uno solo su un gancio a caso
      const ruoli = pos.map(() => -1);
      if (a.figlie.length === 2) {
        const [f1, f2] = r() < 0.5 ? a.figlie : a.figlie.slice().reverse();
        ruoli[0] = f1; ruoli[pos.length - 1] = f2;
      } else if (a.figlie.length === 1) ruoli[Math.floor(r() * pos.length)] = a.figlie[0];
      pos.forEach((p, k) => {
        const g = { id: ganci.length, asta: a.id, pos: p, figlia: ruoli[k], fisso: false, valore: 0 };
        ganci.push(g);
        a.ganci.push(g.id);
        if (g.figlia >= 0) aste[g.figlia].gancio = g.id;
      });
    }
    return { aste, ganci, nT, nF, postordine: postordine(aste) };
  }

  // Disposizione: per ogni asta il passo u tra i ganci, abbastanza largo perché due pesi affiancati
  // non si tocchino e due sotto-mobili vicini non si sovrappongano; poi la larghezza di tutto il mobile.
  // I pesi di un'asta pendono più in alto delle aste appese accanto (CALO > FILO + altezza del peso),
  // quindi non si scontrano con i sotto-mobili. Restituisce false se il mobile non entra nella tavola.
  function disponi(T) {
    function misura(i) {
      const a = T.aste[i];
      const hs = a.ganci.map(h => T.ganci[h]).sort((x, y) => x.pos - y.pos);
      const est = {};
      for (const g of hs) if (g.figlia >= 0) est[g.id] = misura(g.figlia);
      let u = a.padre < 0 ? GEOM.U_MIN_CIMA : GEOM.U_MIN;
      for (let x = 0; x < hs.length; x++) {
        for (let y = x + 1; y < hs.length; y++) {
          const A = hs[x], B = hs[y];
          let serve;
          if (A.figlia < 0 && B.figlia < 0) serve = 2 * RMAX + 4;
          else if (A.figlia >= 0 && B.figlia >= 0) serve = est[A.id].R + est[B.id].L + GEOM.STACCO;
          else serve = RMAX + 6; // un peso accanto al filo di un sotto-mobile
          u = Math.max(u, serve / (B.pos - A.pos));
        }
      }
      u = Math.round(u * 10) / 10;
      const maxP = Math.max(...hs.map(g => Math.abs(g.pos)));
      const mezza = maxP * u + GEOM.TAPPO;
      let Ls = mezza, Rs = mezza;
      for (const g of hs) {
        const x = g.pos * u;
        const l = g.figlia >= 0 ? est[g.id].L : RMAX, rr = g.figlia >= 0 ? est[g.id].R : RMAX;
        Ls = Math.max(Ls, l - x);
        Rs = Math.max(Rs, x + rr);
      }
      a.u = u;
      a.mezza = mezza;
      a.maxDeg = Math.round(Math.min(GEOM.MAXDEG, Math.asin(Math.min(1, GEOM.PUNTE / mezza)) * 180 / Math.PI) * 10) / 10;
      return { L: Ls, R: Rs };
    }
    const e = misura(0);
    const largo = e.L + e.R;
    if (largo + 2 * GEOM.MARGINE > GEOM.WMAX) return false;
    const prof = Math.max(...T.aste.map(a => a.prof));
    const fondo = GEOM.Y0 + prof * GEOM.CALO + GEOM.FILO + altezzaPeso(9) + GEOM.SOTTO;
    let W = Math.max(GEOM.WMIN, Math.ceil(largo + 2 * GEOM.MARGINE), Math.ceil(fondo / 1.08));
    W = Math.min(W, GEOM.WMAX);
    const H = Math.max(Math.round(W * 0.8), Math.ceil(fondo));
    T.W = W;
    T.H = H;
    T.Y0 = GEOM.Y0 + Math.floor((H - fondo) / 2); // se avanza spazio, il mobile scende al centro con un filo più lungo
    T.X0 = Math.round((GEOM.MARGINE + e.L + (W - 2 * GEOM.MARGINE - largo) / 2) * 10) / 10;
    T.largo = Math.round(largo * 10) / 10;
    return true;
  }

  // Pesi che mettono in equilibrio tutto il mobile, dal basso: per ogni asta si scelgono a caso
  // tutti i pesi tranne uno (quello più vicino al fulcro) e l'ultimo si calcola. Se non viene
  // un intero tra 1 e 9 si riprova; dopo troppi fallimenti si ricomincia da capo.
  function valori(T, r) {
    for (let giro = 0; giro < 40; giro++) {
      let ok = true;
      for (const i of T.postordine) {
        const a = T.aste[i];
        const pesi = a.ganci.filter(h => T.ganci[h].figlia < 0);
        let libero = pesi[0];
        for (const h of pesi) if (Math.abs(T.ganci[h].pos) < Math.abs(T.ganci[libero].pos)) libero = h;
        let trovato = false;
        for (let t = 0; t < 14 && !trovato; t++) {
          let m = 0;
          for (const h of a.ganci) {
            if (h === libero) continue;
            const g = T.ganci[h];
            if (g.figlia >= 0) m += g.pos * T.aste[g.figlia].tot;
            else { g.valore = 1 + Math.floor(r() * 9); m += g.pos * g.valore; }
          }
          const p = T.ganci[libero].pos;
          if (m % p !== 0) continue;
          const v = -m / p;
          if (v >= 1 && v <= 9) { T.ganci[libero].valore = v; trovato = true; }
        }
        if (!trovato) { ok = false; break; }
        a.tot = a.ganci.reduce((s, h) => s + (T.ganci[h].figlia >= 0 ? T.aste[T.ganci[h].figlia].tot : T.ganci[h].valore), 0);
      }
      if (ok) return true;
    }
    return false;
  }

  // Sceglie i pesi fissi (gli indizi) e controlla il puzzle: ogni asta ha almeno un gancio vuoto,
  // alla partenza (ganci vuoti = 0) ogni asta pende in modo ben visibile, e la soluzione è unica.
  function chiudi(T, seed, level, r) {
    const pesi = T.ganci.filter(g => g.figlia < 0).map(g => g.id);
    if (pesi.length !== T.nT + T.nF) return null;
    for (let t = 0; t < 12; t++) {
      const fissi = new Set(shuffle(pesi.slice(), r).slice(0, T.nF));
      // ogni asta ha almeno un gancio vuoto
      if (!T.aste.every(a => a.ganci.some(h => T.ganci[h].figlia < 0 && !fissi.has(h)))) continue;
      const P = monta(T, fissi, seed, level, r);
      if (squilibri(P, P.inizio).some(q => Math.abs(q.diff) < GEOM.PARTENZA)) continue;
      if (contaSoluzioni(P, 2) !== 1) continue;
      return P;
    }
    return null;
  }

  // Il puzzle finale, con le funzioni di controllo già legate.
  function monta(T, fissi, seed, level, r) {
    const ganci = T.ganci.map(g => ({ id: g.id, asta: g.asta, pos: g.pos, figlia: g.figlia, fisso: fissi.has(g.id), valore: g.figlia >= 0 ? 0 : g.valore }));
    const aste = T.aste.map(a => ({ id: a.id, padre: a.padre, gancio: a.gancio, prof: a.prof, figlie: a.figlie.slice(), ganci: a.ganci.slice(), u: a.u, mezza: a.mezza, maxDeg: a.maxDeg }));
    const vuoti = [];
    for (const i of T.postordine) for (const h of aste[i].ganci) if (ganci[h].figlia < 0 && !ganci[h].fisso) vuoti.push(h);
    const P = {
      seed: String(seed), level,
      aste, ganci, postordine: T.postordine.slice(),
      vuoti,                                                // ganci da riempire, dal basso verso l'alto
      vassoio: shuffle(vuoti.map(h => ganci[h].valore), r), // i pesi da appendere, in ordine sparso
      soluzione: ganci.map(g => g.valore),                  // il peso giusto di ogni gancio (0 per i ganci delle aste)
      inizio: ganci.map(g => (g.fisso ? g.valore : 0)),     // lo stato di partenza: solo i pesi fissi
      par: vuoti.length,
      // disegno
      W: T.W, H: T.H, X0: T.X0, Y0: T.Y0, CALO: GEOM.CALO, FILO: GEOM.FILO, PUNTA: GEOM.PUNTA, largo: T.largo,
    };
    P.squilibri = stato => squilibri(P, stato);
    P.inclinazioni = stato => inclinazioni(P, stato);
    P.angolo = (i, diff) => angolo(P, i, diff);
    P.dritte = stato => dritte(P, stato);
    P.isSolved = stato => isSolved(P, stato);
    return P;
  }

  // generate(seme, livello) → P (vedi monta) con le funzioni squilibri, inclinazioni, angolo, dritte, isSolved
  function generate(seed, level) {
    const levelName = LEVELS[level] ? level : 'medio';
    const L = LEVELS[levelName];
    const r = rng('bilancia|' + levelName + '|' + seed);
    // il numero di aste si sceglie una volta (così i mobili più grandi, più difficili da far entrare,
    // escono quanto gli altri); se dopo tanti tentativi non viene, si riprova con un altro numero
    let nA = tra(r, L.aste);
    for (let tentativo = 0; tentativo < 4000; tentativo++) {
      if (tentativo % 800 === 799) nA = tra(r, L.aste);
      const T = forma(L, r, nA);
      if (!T || !disponi(T)) continue;
      for (let v = 0; v < 4; v++) {
        if (!valori(T, r)) break;
        const P = chiudi(T, seed, levelName, r);
        if (P) { P.tentativi = tentativo + 1; return P; }
      }
    }
    throw new Error('Bilancia: puzzle non trovato per ' + seed + ' (' + levelName + ')');
  }

  const api = {
    LEVELS, GEOM,
    rng, hashString, shuffle, dayNumber,
    raggio, altezzaPeso,
    squilibri, inclinazioni, angolo, dritte, isSolved, contaSoluzioni,
    generate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Bilancia = api;
})(typeof window !== 'undefined' ? window : globalThis);
