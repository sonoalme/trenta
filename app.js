// Trenta, prototipo web: il gioco del giorno che si apre da un link, senza registrazione.
// Guscio comune: tempo, mosse, cartolina da copiare, poster del mese, invito all'app, pannello delle prove.
{
  'use strict';
  const H = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mem = {
    get(k, d) { try { const v = localStorage.getItem('trenta:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('trenta:' + k, JSON.stringify(v)); } catch (e) { /* niente memoria: si gioca lo stesso */ } },
  };

  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const GSET = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  // Ordine del mese: il giorno d del mese gioca ORDINE[(d-1) % quanti]. Si usano solo i giochi caricati.
  const ORDINE = ['acqua', 'nodi', 'disegno', 'fili', 'sfumatura', 'sagoma', 'ponti', 'bilancia',
    'raffica', 'ridisegna', 'stop', 'tinta', 'meta', 'riflessi', 'lampo', 'calcolo', 'ricalca', 'intruso', 'ritmo', 'specchio', 'infila', 'inganno'];
  const INFO = {
    acqua: { nome: 'Acqua', regola: 'Ruota i tubi: l’acqua deve arrivare a ogni vaso.', emoji: '💧', quadro: '🟦' },
    nodi: { nome: 'Nodi', regola: 'Trascina i pallini finché nessun filo ne incrocia un altro.', emoji: '🧶', quadro: '🟪' },
    disegno: { nome: 'Disegno nascosto', regola: 'I numeri dicono quante caselle colorare di fila, nell’ordine. Alla fine appare un disegno.', emoji: '🎨', quadro: '🟧' },
    fili: { nome: 'Fili', regola: 'Collega i pallini dello stesso colore con fili che non si incrociano e riempi tutta la griglia.', emoji: '🧵' },
    sfumatura: { nome: 'Sfumatura', regola: 'Scambia le tessere per ricomporre la sfumatura. Quelle col puntino stanno ferme.', emoji: '🌈' },
    sagoma: { nome: 'Sagoma', regola: 'Riempi la sagoma con tutti i pezzi, senza avanzi. Tocca un pezzo per girarlo.', emoji: '🧩' },
    ponti: { nome: 'Ponti', regola: 'Collega le isole con ponti dritti: il numero dice quanti ne partono. Al massimo due tra due isole, niente incroci.', emoji: '🌉' },
    bilancia: { nome: 'Bilancia', regola: 'Appendi i pesi perché ogni asta stia dritta: peso per distanza, a sinistra come a destra.', emoji: '⚖️' },
  };
  // Nomi, regole ed emoji dei giochi nuovi vengono dal catalogo (catalogo-dati.js)
  (window.CATALOGO || []).forEach(c => { if (!INFO[c.id]) INFO[c.id] = { nome: c.nome, regola: c.regola, emoji: c.emoji, corto: c.corto }; });
  const MOTORI = {};
  ORDINE.forEach(g => { MOTORI[g] = window[g.charAt(0).toUpperCase() + g.slice(1)]; });
  const GIOCHI = ORDINE.filter(g => MOTORI[g] && window.Giochi && window.Giochi[g]);

  const ic = (p, sw = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    undo: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5v4h4"/>',
    copia: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    orologio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    stella: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    poster: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M4 14l4.5-4 4 3.5 2.5-2 5 4.5"/><circle cx="15.5" cy="8" r="1.6"/>',
    amici: '<circle cx="9" cy="8.5" r="3.2"/><circle cx="17" cy="9.5" r="2.6"/><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M15 14.6c2.6-.4 4.8 1 5.5 4"/>',
    archivio: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8.5 3v4M15.5 3v4"/>',
    fiamma: '<path d="M12 3c.8 3.6 5 5.6 5 10.2a5 5 0 0 1-10 0c0-2.4 1.1-3.9 2.4-5.1.3 1.6.9 2.6 1.9 2.9.2-2.9.7-5.4.7-8z"/>',
    scarica: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  };
  const marchio = `<svg viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="1" width="24" height="24" rx="8" fill="currentColor"/><rect x="7.5" y="7.5" width="11" height="11" rx="3.5" style="fill:var(--g)"/></svg>`;

  // ---------- date ----------
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const piu = (s, k) => { const d = parse(s); d.setDate(d.getDate() + k); return iso(d); };
  const giornoMese = s => { const d = parse(s); return d.getDate() + ' ' + MESI[d.getMonth()]; };
  const lungo = s => GSET[parse(s).getDay()] + ' ' + giornoMese(s);
  const giocoDel = s => GIOCHI[(parse(s).getDate() - 1) % GIOCHI.length];
  const OGGI = iso(new Date());
  // Nome provvisorio: si prova nel pannello (Tadaa, Brainbon, Trenta)
  const NOMI = ['Brainbon', 'Tadaa', 'Trenta'];
  const nome = () => (PROVE && NOMI.includes(S.nome)) ? S.nome : 'Trenta';
  // Il link da mandare agli amici. Con #prove in fondo si apre il pannello delle prove e il novembre finto.
  // Su un indirizzo nostro (es. GitHub Pages) la cartolina usa quello; dentro Claude o in locale, la pagina di Claude.
  const LINK = /claude|localhost|127\.0\.0\.1/.test(location.hostname) || location.protocol === 'file:'
    ? 'https://claude.ai/artifact/S6bitgjTGFoLnspsitirmr'
    : location.origin + location.pathname.replace(/index\.html$/, '');
  // Laboratorio: in locale e dentro Claude il pannello delle prove è sempre aperto (lì si provano stili e giochi nuovi).
  const LAB = /claude|localhost|127\.0\.0\.1/.test(location.hostname) || location.protocol === 'file:';
  const Q = new URLSearchParams(location.search);
  let PROVE = LAB || location.hash === '#prove';
  const fmt = ms => { const t = Math.floor(ms / 1000); return Math.floor(t / 60) + ':' + pad(t % 60); };

  // ---------- risultati (veri e finti) ----------
  const FINTI = { mese: '2026-11', fino: 28, persi: [9, 17], oro: [3, 5, 8, 12, 14, 20, 24, 26] };
  let risultati = mem.get('risultati', {});
  function esito(s) {
    const r = risultati[s];
    if (r) return { stato: r.perfetto ? 'oro' : 'fatto', gioco: r.gioco };
    if (PROVE && s.slice(0, 7) === FINTI.mese) {
      const d = parse(s).getDate();
      if (d <= FINTI.fino && !FINTI.persi.includes(d)) return { stato: FINTI.oro.includes(d) ? 'oro' : 'fatto', gioco: giocoDel(s), finto: true };
    }
    return null;
  }
  function serie(s) {
    let k = 0, d = esito(s) ? s : piu(s, -1);
    while (esito(d) && k < 999) { k++; d = piu(d, -1); }
    return k;
  }

  // ---------- stato ----------
  const S = {
    stile: Q.get('stile') || mem.get('stile', 'bolla'),
    nome: mem.get('nome', 'Brainbon'),
    tema: mem.get('tema', null), // null = segue il telefono
    data: OGGI,
    scelto: null,
    livello: mem.get('livello', 'medio'),
    suono: mem.get('suono', true),
  };
  const gioco = () => S.scelto || giocoDel(S.data);
  let partita = null, ctrl = null, tick = 0, contoT = 0;
  const scuroMQ = matchMedia('(prefers-color-scheme: dark)');
  if (scuroMQ.addEventListener) scuroMQ.addEventListener('change', () => { if (!S.tema) applica(partita ? partita.g : H.dataset.gioco); });

  function applica(g) {
    H.dataset.stile = S.stile;
    H.dataset.tema = S.tema || (scuroMQ.matches ? 'dark' : 'light');
    H.classList.toggle('prove', PROVE);
    H.dataset.gioco = g || (partita ? partita.g : gioco());
    requestAnimationFrame(() => {
      const m = $('meta[name=theme-color]');
      if (m) m.content = getComputedStyle(document.body).backgroundColor;
    });
    sincronizza();
  }

  // ---------- suoni ----------
  let AC = null;
  function ac() {
    if (!S.suono) return null;
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
    } catch (e) { return null; }
    return AC;
  }
  const PENTA = [0, 2, 4, 7, 9];
  const freq = st => 523.25 * Math.pow(2, (PENTA[st % 5] + 12 * Math.floor(st / 5)) / 12);
  function tono(f, t, dur, tipo, vol) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), s = a.currentTime + (t || 0);
    o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, s);
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, s + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, s + (dur || 0.2));
    o.connect(g); g.connect(a.destination);
    o.start(s); o.stop(s + (dur || 0.2) + 0.03);
  }
  const suono = {
    tap() { tono(310, 0, 0.07, 'triangle', 0.05); },
    nota(k) { const st = Math.min(Math.max((k || 1) - 1, 0), 14); tono(freq(st), 0, 0.3, 'sine', 0.09); tono(freq(st) * 2, 0, 0.16, 'triangle', 0.022); },
    no() { tono(190, 0, 0.16, 'sine', 0.08); tono(140, 0.07, 0.2, 'sine', 0.06); },
    vittoria() { [0, 2, 4, 5, 7, 10].forEach((st, i) => { tono(freq(st), i * 0.09, 0.5, 'sine', 0.08); tono(freq(st) * 2, i * 0.09, 0.25, 'triangle', 0.02); }); },
  };
  const vibra = p => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch (e) { /* non c'è */ } };

  // ---------- la partita ----------
  function avvia() {
    clearInterval(tick); clearInterval(contoT);
    if (ctrl && ctrl.via) ctrl.via();
    ctrl = null;
    const g = gioco();
    const prev = risultati[S.data];
    if (prev && prev.gioco === g && prev.livello === S.livello) { partita = null; mostraFine(prev, false); return; }
    let P;
    try { P = MOTORI[g].generate(S.data, S.livello); }
    catch (e) {
      partita = null; H.dataset.schermo = 'gioco'; applica(g);
      $('#app').innerHTML = `<header class="top"><span class="marchio">${marchio}${nome()}</span></header><p class="regola">Il puzzle di questo giorno non è venuto. Prova un altro giorno dal pannello.</p>`;
      return;
    }
    partita = { g, P, data: S.data, livello: S.livello, mosse: 0, errori: 0, aiuti: 0, t0: 0, acc: 0, avviata: false, finita: false, combo: 0, sfida: window.Giochi[g].tipo === 'sfida' };
    H.dataset.schermo = 'gioco';
    applica();
    disegnaGioco();
    window.scrollTo(0, 0);
  }

  function disegnaGioco() {
    const p = partita, inf = INFO[p.g];
    const pulsanti = p.sfida
      ? (PROVE ? `<button type="button" class="btn secondario" id="b-ric">${ic(I.undo)}Riprova</button>` : '')
      : `<button type="button" class="btn secondario" id="b-aiuto">${ic(I.bulb)}Aiuto</button>
        <button type="button" class="btn secondario" id="b-ric">${ic(I.undo)}Ricomincia</button>`;
    $('#app').innerHTML = `
      <header class="top"><span class="marchio">${marchio}${nome()}</span><span class="pill${p.sfida ? ' sfida' : ''}" aria-label="${p.sfida ? 'Punteggio' : 'Tempo'}">${p.sfida ? '' : ic(I.orologio, 2.4)}<span id="tempo-n">${p.sfida ? '–' : '0:00'}</span></span></header>
      <section class="testa"><h1 class="titolo">${inf.nome}</h1><p class="sotto">${lungo(p.data)} · ${p.livello}</p></section>
      <p class="regola">${inf.regola}</p>
      <div class="tavola-wrap"><div class="tavola" id="tavola"></div>${p.sfida ? '' : `<div class="chip" id="chip">${esc(window.Giochi[p.g].chip)}</div>`}</div>
      <div class="extra" id="extra"></div>
      <div class="avanz vuota" id="avanz"><div class="avanz-t"><span id="av-l"></span><span id="av-n"></span></div><div class="barra" id="barra"></div></div>
      <div class="azioni">${pulsanti}</div>
      ${PROVE ? '<a class="rigioca al-cat" href="catalogo.html">‹ Tutti i giochi</a>' : ''}`;
    if ($('#b-aiuto')) $('#b-aiuto').addEventListener('click', () => { if (ctrl && !p.finita) { ac(); ctrl.aiuto(); } });
    if ($('#b-ric')) $('#b-ric').addEventListener('click', () => {
      if (p.finita) return;
      if (p.sfida) { p.avviata = false; p.t0 = 0; p.acc = 0; p.errori = 0; p.mosse = 0; const c = $('#chip'); if (c) c.classList.remove('via'); }
      monta(); suono.tap();
    });
    monta();
    tick = setInterval(aggiornaTempo, 250);
  }
  function monta() {
    if (ctrl && ctrl.via) ctrl.via();
    $('#extra').innerHTML = '';
    ctrl = window.Giochi[partita.g].mount($('#tavola'), partita.P, ctx, $('#extra'));
  }
  function trascorso() {
    const p = partita;
    if (!p || !p.avviata) return 0;
    return p.acc + (p.t0 ? performance.now() - p.t0 : 0);
  }
  function aggiornaTempo() {
    const el = $('#tempo-n');
    if (el && partita && !partita.finita && !partita.sfida) el.textContent = fmt(trascorso());
  }
  document.addEventListener('visibilitychange', () => {
    const p = partita;
    if (!p || !p.avviata || p.finita) return;
    if (document.hidden) { if (p.t0) { p.acc += performance.now() - p.t0; p.t0 = 0; } }
    else p.t0 = performance.now();
  });

  // Quello che ogni gioco può chiedere al guscio
  const ctx = {
    // true nel laboratorio: i giochi possono mostrare scelte in più (per esempio la modalità)
    get prove() { return PROVE; },
    get data() { return partita ? partita.data : S.data; },
    // Le sfide scrivono nella pillola in alto il conto alla rovescia o il punteggio dal vivo
    pill(t) { const el = $('#tempo-n'); if (el && partita && (partita.sfida || !partita.finita)) el.textContent = t; },
    get suono() { return S.suono; },
    inizia() {
      const p = partita; if (!p || p.avviata) return;
      p.avviata = true; p.t0 = performance.now();
      const c = $('#chip'); if (c) c.classList.add('via');
      ac();
    },
    mossa(buona) {
      const p = partita; if (!p) return;
      ctx.inizia(); p.mosse++;
      if (buona) { p.combo++; suono.nota(p.combo); vibra(8); } else suono.tap();
    },
    bene() { const p = partita; if (!p) return; p.combo++; suono.nota(p.combo); vibra(8); },
    tocco() { suono.tap(); },
    errore() { const p = partita; if (!p) return; ctx.inizia(); p.errori++; p.combo = 0; suono.no(); vibra([18, 40, 18]); },
    aiuto() { const p = partita; if (!p) return; ctx.inizia(); p.aiuti++; p.combo = 0; tono(880, 0, 0.35, 'triangle', 0.05); },
    nota(k) { suono.nota(k); },
    avanz(n, tot, label, destra) {
      const l = $('#av-l'), r = $('#av-n'), b = $('#barra');
      if (!l || !b) return;
      const av = $('#avanz'); if (av) av.classList.remove('vuota');
      l.textContent = label; r.textContent = destra || (n + ' di ' + tot);
      if (tot <= 14) {
        if (b.classList.contains('cont') || b.children.length !== tot) { b.className = 'barra'; b.innerHTML = '<i></i>'.repeat(tot); }
        [...b.children].forEach((x, i) => x.classList.toggle('on', i < n));
      } else {
        if (!b.classList.contains('cont')) { b.className = 'barra cont'; b.innerHTML = '<i></i>'; }
        b.firstChild.style.width = Math.max(0, Math.min(100, 100 * n / tot)) + '%';
      }
    },
    vinto(info, durata) { finisci(info, durata || 1200); },
  };

  function finisci(info, durata) {
    const p = partita; if (!p || p.finita) return;
    p.finita = true;
    const tempo = trascorso();
    clearInterval(tick);
    const el = $('#tempo-n'); if (el && !p.sfida) el.textContent = fmt(tempo);
    const pt = info.oro === 'punti' ? (info.punti || {}) : null;
    const perfetto = p.aiuti === 0 && (pt ? !!pt.oro : info.oro === 'errori' ? p.errori === 0 : p.mosse <= info.par);
    const metrica = pt ? { v: pt.v, l: pt.l }
      : info.oro === 'errori'
        ? { v: p.errori, l: p.errori === 1 ? 'errore' : 'errori' }
        : { v: p.mosse, l: p.mosse === 1 ? 'mossa' : 'mosse' };
    const r = { data: p.data, gioco: p.g, livello: p.livello, tempo, mosse: p.mosse, errori: p.errori, aiuti: p.aiuti, perfetto, par: info.par, oro: info.oro, punti: pt, titolo: info.titolo, dettaglio: info.dettaglio, metrica, foto: '' };
    risultati[p.data] = r; mem.set('risultati', risultati);
    setTimeout(() => suono.vittoria(), Math.max(0, durata - 450));
    setTimeout(() => { if (partita === p) mostraFine(r, true); }, durata);
  }

  // ---------- la schermata finale ----------
  function settimana(s) {
    const dow = (parse(s).getDay() + 6) % 7; // lunedì = 0
    let out = '';
    for (let k = 0; k <= dow; k++) {
      const e = esito(piu(s, k - dow));
      out += !e ? '⬜' : (e.stato === 'oro' ? '⭐' : INFO[e.gioco].emoji);
    }
    return out;
  }
  function cartolina(r, ser) {
    const inf = INFO[r.gioco];
    const stato = r.perfetto ? '⭐ Tessera d’oro' : (r.aiuti ? '💡 Con ' + r.aiuti + (r.aiuti === 1 ? ' aiuto' : ' aiuti') : '✅ Tessera presa');
    return [
      nome() + ' · ' + giornoMese(r.data),
      r.punti ? inf.emoji + ' ' + inf.nome + ' · ' + r.punti.riga : inf.emoji + ' ' + inf.nome + ' in ' + fmt(r.tempo) + ' · ' + r.metrica.v + ' ' + r.metrica.l,
      stato,
      settimana(r.data) + ' 🔥' + ser,
      LINK,
    ].join('\n');
  }
  function notaOro(r) {
    if (r.punti) return r.perfetto ? (r.punti.notaOro || 'Risultato da tessera d’oro.') : (r.punti.nota || 'Tessera presa.');
    if (r.perfetto) return r.oro === 'errori' ? 'Nessun errore e nessun aiuto: la tessera di oggi è d’oro.' : 'Il minimo delle mosse e nessun aiuto: la tessera di oggi è d’oro.';
    if (r.aiuti) return 'Con gli aiuti la tessera c’è, ma non è d’oro.';
    return r.oro === 'errori' ? 'Tessera presa. Senza errori sarebbe stata d’oro.' : 'Tessera presa. Con ' + r.par + ' mosse o meno sarebbe stata d’oro.';
  }

  function posterSVG(mese, oggi, nuovo) {
    const y = +mese.slice(0, 4), m = +mese.slice(5, 7), giorni = new Date(y, m, 0).getDate();
    const cols = 6, rows = Math.ceil(giorni / cols), W = 600, g = 8;
    const k = (W - (cols - 1) * g) / cols, Hh = rows * k + (rows - 1) * g;
    const f = v => Math.round(v * 10) / 10;
    let s = `<svg viewBox="0 0 ${W} ${f(Hh)}" role="img" aria-label="Il poster di ${MESI[m - 1]}">`;
    s += `<rect width="${W}" height="${f(Hh)}" style="fill:var(--p0)"/>`;
    s += `<circle cx="${f(W * 0.68)}" cy="${f(Hh * 0.36)}" r="${f(Hh * 0.24)}" style="fill:var(--p1)"/>`;
    [[0.55, 0.06, 2], [0.7, 0.05, 3], [0.84, 0.045, 4]].forEach(([yb, amp, c]) => {
      const y0 = Hh * yb; let d = 'M0 ' + f(y0);
      for (let t = 1; t <= 8; t++) d += `Q${f(W * (t - 0.5) / 8)} ${f(y0 + amp * Hh * (t % 2 ? 1 : -1))} ${f(W * t / 8)} ${f(y0)}`;
      s += `<path d="${d}V${f(Hh)}H0Z" style="fill:var(--p${c})"/>`;
    });
    const star = 'M12 2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17l-5.9 3 1.2-6.5L2.5 8.9 9.1 8z';
    for (let d = 1; d <= rows * cols; d++) {
      const q = (d - 1) % cols, r = Math.floor((d - 1) / cols), x = f(q * (k + g)), yy = f(r * (k + g)), kk = f(k);
      if (d > giorni) { s += `<rect class="gap" x="${x}" y="${yy}" width="${kk}" height="${kk}" style="fill:var(--pgap)"/>`; continue; }
      const dataG = mese + '-' + pad(d), e = esito(dataG);
      const vuota = `<rect class="vuota" x="${x}" y="${yy}" width="${kk}" height="${kk}"/><text class="tn" x="${f(q * (k + g) + k / 2)}" y="${f(r * (k + g) + k / 2 + 8)}">${d}</text>`;
      if (!e) s += vuota;
      else {
        if (nuovo && dataG === oggi) s += `<g class="nuova">${vuota}</g>`;
        if (e.stato === 'oro') s += `<path d="${star}" transform="translate(${f(q * (k + g) + k - 30)} ${f(r * (k + g) + 6)})" style="fill:var(--gold);stroke:rgba(0,0,0,.28);stroke-width:1.2"/>`;
      }
    }
    for (let q = 1; q < cols; q++) { const x = f(q * (k + g) - g / 2); s += `<path class="gap" d="M${x} 0V${f(Hh)}" style="stroke-width:${g}"/>`; }
    for (let r = 1; r < rows; r++) { const yy = f(r * (k + g) - g / 2); s += `<path class="gap" d="M0 ${yy}H${W}" style="stroke-width:${g}"/>`; }
    return s + '</svg>';
  }

  function mostraFine(r, nuovo) {
    clearInterval(tick); clearInterval(contoT);
    if (nuovo && ctrl && ctrl.foto) { r.foto = ctrl.foto(); risultati[r.data] = r; mem.set('risultati', risultati); }
    if (ctrl && ctrl.via) ctrl.via();
    ctrl = null;
    H.dataset.schermo = 'fine';
    applica(r.gioco);
    const inf = INFO[r.gioco], ser = serie(r.data);
    const mese = r.data.slice(0, 7), mi = +mese.slice(5, 7) - 1;
    const giorni = new Date(+mese.slice(0, 4), mi + 1, 0).getDate();
    let fatte = 0;
    for (let d = 1; d <= giorni; d++) if (esito(mese + '-' + pad(d))) fatte++;
    const manca = giorni - fatte;
    const testo = cartolina(r, ser);
    const domani = INFO[giocoDel(piu(r.data, 1))].nome;
    $('#app').innerHTML = `
      <header class="top"><span class="marchio">${marchio}${nome()}</span><span class="pill" aria-label="${ser} giorni di fila">${ic(I.fiamma, 2.4)}${ser}</span></header>
      <section class="fine-testa">
        <span class="eti">${inf.nome} · ${lungo(r.data)}${nuovo ? '' : ' · già giocato'}</span>
        <h1 class="titolo">${esc(r.titolo)}</h1>
        <p>${esc(r.dettaglio)}</p>
      </section>
      <div class="tessera-wrap${r.perfetto ? ' oro' : ''}"><div class="tessera">${r.foto || ''}</div><span class="bollino">${ic(I.stella, 2.4)}d’oro</span></div>
      <p class="sotto" style="text-align:center;margin-top:-4px">${notaOro(r)}</p>
      <div class="stat">
        ${r.punti
          ? `<div><b>${esc(r.punti.v)}</b><span>${esc(r.punti.l)}</span></div><div><b>${esc(r.punti.v2 ? r.punti.v2.v : fmt(r.tempo))}</b><span>${esc(r.punti.v2 ? r.punti.v2.l : 'tempo')}</span></div>`
          : `<div><b>${fmt(r.tempo)}</b><span>tempo</span></div><div><b>${r.metrica.v}</b><span>${r.metrica.l}</span></div>`}
        <div><b>${ser}</b><span>giorni di fila</span></div>
      </div>
      <section class="carta">
        <h2>La cartolina per il gruppo</h2>
        <div class="bolla">${esc(testo)}</div>
        <button type="button" class="btn primario" id="b-copia">${ic(I.copia)}Copia la cartolina</button>
        <p class="piccola">${r.punti ? 'Incollala nel gruppo WhatsApp: la sfida di oggi è uguale per tutti, vince il punteggio migliore.' : 'Non svela la soluzione. Incollala nel gruppo WhatsApp: il puzzle di oggi è uguale per tutti, vince chi fa meno tempo.'}</p>
      </section>
      <section class="carta poster-box">
        <div class="poster-t"><h2>Il poster di ${MESI[mi]}</h2><span>${fatte} di ${giorni}</span></div>
        <div class="poster">${posterSVG(mese, r.data, nuovo)}</div>
        <p class="piccola">Ogni giorno giocato scopre una tessera${manca ? ': ne mancano ' + manca + '.' : '. Mese completo!'}${PROVE && r.data.slice(0, 7) === FINTI.mese ? ' I giorni prima del 29 sono finti, per la prova.' : ''}</p>
      </section>
      <section class="carta conto">${ic(I.orologio)}<div>Il prossimo puzzle tra <b id="conto">--:--:--</b><br><span class="piccola">Domani c’è ${domani}.</span></div></section>
      <section class="carta app">
        <div class="app-icona"><span class="ic" style="background:var(--g);color:#fff">${marchio.replace('fill="currentColor"', 'fill="#fff"')}</span>
          <div><h2>Ti è piaciuto? Prendi l’app.</h2><p class="piccola">Qui hai giocato la versione veloce, senza registrarti.</p></div></div>
        <ul>
          <li>${ic(I.poster)}<span>Il poster del mese da completare, poi da stampare o da mettere come sfondo.</span></li>
          <li>${ic(I.amici)}<span>Il gruppo con i tuoi amici e la classifica di ogni giorno, senza incollare niente.</span></li>
          <li>${ic(I.archivio)}<span>L’archivio: recuperi i giorni persi e completi i mesi.</span></li>
          <li>${ic(I.fiamma)}<span>La serie salvata per sempre: i tuoi ${ser} giorni di fila vengono con te.</span></li>
        </ul>
        <button type="button" class="btn primario" id="b-app">${ic(I.scarica)}Scarica l’app</button>
        <p class="piccola">L’app è in lavorazione: per ora si gioca da qui.</p>
      </section>
      ${PROVE ? '<button type="button" class="rigioca" id="b-rigioca">Rigioca questo giorno (non conta)</button><a class="rigioca al-cat" href="catalogo.html">‹ Tutti i giochi</a>' : ''}`;
    $('#b-copia').addEventListener('click', async () => {
      const ok = await copia(testo);
      toast(ok ? 'Copiata: incollala nel gruppo' : 'Non riesco a copiare: tieni premuto il testo');
      if (ok) suono.nota(5);
    });
    $('#b-app').addEventListener('click', () => toast('L’app arriva presto: intanto torna domani'));
    if ($('#b-rigioca')) $('#b-rigioca').addEventListener('click', () => { delete risultati[r.data]; mem.set('risultati', risultati); S.data = r.data; avvia(); });
    conto(); contoT = setInterval(conto, 1000);
    window.scrollTo(0, 0);
  }
  function conto() {
    const el = $('#conto'); if (!el) { clearInterval(contoT); return; }
    const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    const t = Math.max(0, Math.floor((m - n) / 1000));
    el.textContent = pad(Math.floor(t / 3600)) + ':' + pad(Math.floor(t / 60) % 60) + ':' + pad(t % 60);
  }
  async function copia(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* si prova l'altro modo */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  let toastT = 0;
  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.classList.add('su');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('su'), 2300);
  }

  // ---------- pannello delle prove ----------
  function knob(seg) {
    let k = $('.knob', seg);
    if (!k) { k = document.createElement('i'); k.className = 'knob'; seg.prepend(k); }
    const b = $('button[aria-pressed=true]', seg);
    if (!b) { k.style.width = '0px'; return; }
    k.style.width = b.offsetWidth + 'px';
    k.style.height = b.offsetHeight + 'px';
    k.style.transform = 'translate(' + b.offsetLeft + 'px,' + (b.offsetTop - 4) + 'px)';
  }
  window.TrentaKnob = knob;
  function sincronizza() {
    const val = { tema: H.dataset.tema, gioco: S.scelto || 'auto', livello: S.livello, suono: S.suono ? '1' : '0', stile: S.stile, nome: S.nome };
    $$('.prova .seg').forEach(seg => {
      $$('button', seg).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === val[seg.dataset.k])));
      knob(seg);
    });
    $$('.extra .seg').forEach(knob);
    const gt = $('#g-testo'); if (gt) gt.textContent = lungo(S.data) + (S.data === OGGI ? ' · oggi' : '');
  }
  const segGioco = $('.prova .seg[data-k=gioco]');
  segGioco.innerHTML = '<button type="button" data-v="auto">Del giorno</button>' + GIOCHI.map(g => '<button type="button" data-v="' + g + '">' + (INFO[g].corto || (INFO[g].nome.length <= 9 ? INFO[g].nome : INFO[g].nome.split(' ')[0])) + '</button>').join('');
  $$('.prova .seg').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = seg.dataset.k, v = b.dataset.v;
    if (k === 'tema') { S.tema = v; mem.set('tema', v); applica(); }
    else if (k === 'stile') { S.stile = v; mem.set('stile', v); avvia(); }
    else if (k === 'nome') { S.nome = v; mem.set('nome', v); avvia(); }
    else if (k === 'gioco') { S.scelto = v === 'auto' ? null : v; avvia(); }
    else if (k === 'livello') { S.livello = v; mem.set('livello', v); avvia(); }
    else if (k === 'suono') { S.suono = v === '1'; mem.set('suono', S.suono); applica(); if (S.suono) suono.nota(3); }
  }));
  $('#g-prima').addEventListener('click', () => { S.data = piu(S.data, -1); avvia(); });
  $('#g-dopo').addEventListener('click', () => { S.data = piu(S.data, 1); avvia(); });
  $('#rigioca').addEventListener('click', () => { delete risultati[S.data]; mem.set('risultati', risultati); avvia(); chiudi(); });
  $('#azzera').addEventListener('click', () => { risultati = {}; mem.set('risultati', risultati); avvia(); toast('Risultati cancellati'); });
  function apri() {
    $('#prova').classList.add('aperta'); $('#velo').hidden = false;
    $('#prova-btn').setAttribute('aria-expanded', 'true');
    $('#suggerimento').hidden = true; mem.set('visto', true);
    requestAnimationFrame(sincronizza);
  }
  function chiudi() {
    $('#prova').classList.remove('aperta'); $('#velo').hidden = true;
    $('#prova-btn').setAttribute('aria-expanded', 'false');
  }
  $('#prova-btn').addEventListener('click', apri);
  $('#velo').addEventListener('click', chiudi);
  $('#prova-chiudi').addEventListener('click', chiudi);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') chiudi(); });
  if (PROVE && !mem.get('visto', false)) { $('#suggerimento').hidden = false; setTimeout(() => { $('#suggerimento').hidden = true; }, 6000); }

  addEventListener('resize', sincronizza);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sincronizza);

  addEventListener('hashchange', () => { PROVE = LAB || location.hash === '#prove'; avvia(); });
  // Dal catalogo: index.html?gioco=<id>
  if (Q.get('gioco') && GIOCHI.includes(Q.get('gioco'))) S.scelto = Q.get('gioco');
  // dal catalogo dentro Claude, dove l'indirizzo non porta parametri: il gioco da aprire passa dalla memoria
  const daAprire = mem.get('apri', null);
  if (daAprire) { mem.set('apri', null); if (GIOCHI.includes(daAprire)) S.scelto = daAprire; }

  applica();
  avvia();
}
