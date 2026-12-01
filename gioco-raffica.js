// Parola a raffica: c'è una parola del giorno da scrivere a raffica.
// Modalità «tempo»: quante volte la scrivi giusta in 30 secondi. Modalità «volte»: in quanto tempo la scrivi N volte.
// Si scrive in un campo vero (il telefono apre la tastiera) nascosto sotto uno «specchio» disegnato da noi:
// così le lettere giuste si colorano e quella sbagliata diventa rossa. Il tempo parte alla prima lettera.
// Finale: le parole scritte cadono e si impilano come mattoncini, il numero sale contando.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const virgola = (x, d) => x.toFixed(d).replace('.', ',');
  // conto alla rovescia «0:24» e cronometro «12,3 s»
  const mmss = s => Math.floor(s / 60) + ':' + pad(s % 60);
  const decimi = ms => virgola(Math.floor(ms / 100) / 10, 1) + ' s';
  // inserimenti che non sono lettere battute una alla volta: non valgono
  const VIETATI = ['insertFromPaste', 'insertFromDrop', 'insertReplacementText', 'insertFromYank', 'insertFromPasteAsQuotation'];

  window.Giochi.raffica = {
    tipo: 'sfida',
    chip: 'Scrivi veloce, senza errori',
    mount(box, P, ctx, extra) {
      const RF = window.Raffica;
      const parola = P.parola, n = parola.length;
      let modo = P.modo;
      // pronto → attesa (tastiera aperta, il tempo parte alla prima lettera) → corsa → fine
      let stato = 'pronto';
      let t0 = 0, parole = 0, errori = 0, prec = '', inErrore = false, appenaSvuotata = false;
      let raf = 0, ultimoTempo = '', ultimoBattito = -1, seg = null;
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

      // la parola deve stare in una riga: carattere più piccolo per le parole lunghe
      const W = Math.max(250, (box.clientWidth || 320) - 30);
      const fs = Math.max(24, Math.min(44, Math.floor(W / (n * 0.6))));
      const fc = Math.max(22, Math.min(34, Math.floor((W - 32) / (n * 0.6))));

      const lettere = [...parola].map(ch => `<span class="rf-l">${ch}</span>`).join('');
      box.innerHTML =
        `<div class="raffica" style="--rf-fs:${fs}px;--rf-fc:${fc}px">` +
          '<div class="rf-gioco">' +
            '<div class="rf-testa"><div class="rf-conta"><b class="rf-n">0</b><span class="rf-di"></span></div><span class="rf-tempo"></span></div>' +
            '<div class="rf-barra"><i class="rf-barra-i"></i></div>' +
            '<p class="rf-eti"></p>' +
            `<div class="rf-parola" role="img" aria-label="La parola: ${esc(parola)}">${lettere}</div>` +
            '<div class="rf-zona">' +
              '<label class="rf-campo"><span class="rf-specchio" aria-hidden="true"></span>' +
                '<input class="rf-input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" inputmode="text" enterkeyhint="done" aria-label="Scrivi qui la parola" />' +
              '</label>' +
              '<button type="button" class="rf-via">Inizia</button>' +
            '</div>' +
          '</div>' +
          '<div class="rf-fine" hidden><b class="rf-fine-n">0</b><span class="rf-fine-l"></span><div class="rf-pila"></div></div>' +
        '</div>';
      const root = box.firstElementChild;
      const q = c => root.querySelector(c);
      const nEl = q('.rf-n'), diEl = q('.rf-di'), tempoEl = q('.rf-tempo'), barra = q('.rf-barra-i'), eti = q('.rf-eti');
      const parolaEl = q('.rf-parola'), campo = q('.rf-campo'), specchio = q('.rf-specchio'), inp = q('.rf-input'), via = q('.rf-via');
      const lett = [...root.querySelectorAll('.rf-l')];
      const fine = q('.rf-fine'), fineN = q('.rf-fine-n'), fineL = q('.rf-fine-l'), pila = q('.rf-pila');

      const riavvia = (el, cls) => { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };

      // ---------- testi della modalità ----------
      function etichette() {
        if (modo === 'tempo') {
          eti.textContent = P.secondi + ' secondi · quante volte?';
          diEl.textContent = parole === 1 ? 'volta' : 'volte';
        } else {
          eti.textContent = P.volte + ' volte · più veloce che puoi';
          diEl.textContent = 'di ' + P.volte;
        }
      }
      function mostraTempo(testo) {
        if (testo === ultimoTempo) return;
        ultimoTempo = testo;
        tempoEl.textContent = testo;
        ctx.pill(testo);
      }
      function fermo() {
        // prima di cominciare: tempo pieno e barra al punto di partenza
        ultimoTempo = '';
        mostraTempo(modo === 'tempo' ? mmss(P.secondi) : decimi(0));
        barra.style.width = modo === 'tempo' ? '100%' : '0%';
        nEl.textContent = '0';
        etichette();
      }

      // ---------- scelta della modalità (solo nelle prove, prima di iniziare) ----------
      function scegli(m) {
        modo = m;
        if (seg) {
          seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
          if (window.TrentaKnob) window.TrentaKnob(seg);
        }
        fermo();
      }
      function suSeg(e) {
        const b = e.target.closest('button');
        if (!b || stato !== 'pronto') return;
        scegli(b.dataset.m); ctx.tocco();
      }
      if (ctx.prove && extra) {
        extra.innerHTML = '<div class="seg" role="group" aria-label="Modalità">' +
          `<button type="button" data-m="tempo" aria-pressed="${modo === 'tempo'}">${P.secondi} secondi</button>` +
          `<button type="button" data-m="volte" aria-pressed="${modo === 'volte'}">${P.volte} volte</button></div>`;
        seg = extra.firstElementChild;
        seg.addEventListener('click', suSeg);
        requestAnimationFrame(() => { if (seg && window.TrentaKnob) window.TrentaKnob(seg); });
      }

      // ---------- disegno di parola e specchio ----------
      function disegna(v, c, nuova) {
        lett.forEach((s, i) => {
          s.classList.toggle('ok', i < c.giuste);
          s.classList.toggle('no', i === c.errore);
          s.classList.toggle('cur', stato !== 'pronto' && c.errore < 0 && i === c.giuste);
        });
        let h = '';
        if (!v.length && stato === 'attesa') h = '<em class="rf-sugg">Il tempo parte alla prima lettera</em>';
        for (let i = 0; i < v.length; i++) {
          const cl = (i === c.errore ? 'no' : '') + (nuova && i === v.length - 1 ? ' nuova' : '');
          h += `<span class="${cl.trim()}">${esc(v[i])}</span>`;
        }
        specchio.innerHTML = h + '<i class="rf-cursore"></i>';
      }

      // il campo resta visibile sopra la tastiera del telefono
      function inVista() {
        const vv = window.visualViewport;
        if (!vv || stato === 'pronto' || stato === 'fine' || !box.getBoundingClientRect) return;
        const r = box.getBoundingClientRect();
        const alto = r.top - vv.offsetTop, basso = r.bottom - vv.offsetTop;
        let dy = 0;
        if (basso > vv.height - 8) dy = basso - (vv.height - 8);
        if (alto - dy < 8) dy = alto - 8;
        if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: 'smooth' });
      }
      let vvT = 0;
      const suVV = () => { clearTimeout(vvT); vvT = setTimeout(inVista, 120); };

      // ---------- inizio ----------
      function inizia(e) {
        if (stato !== 'pronto') return;
        if (e) e.preventDefault();
        stato = 'attesa';
        if (seg) { seg.removeEventListener('click', suSeg); seg = null; }
        if (extra) extra.innerHTML = '';
        ctx.inizia();
        ctx.tocco();
        root.classList.add('via-fatto');
        inp.value = ''; prec = '';
        // la tastiera si apre solo se il campo prende il fuoco dentro il tocco
        try { inp.focus(); } catch (err) { /* niente */ }
        disegna('', RF.confronta(parola, ''), false);
        dopo(380, inVista);
        if (window.visualViewport) window.visualViewport.addEventListener('resize', suVV);
      }
      function parti() {
        stato = 'corsa';
        t0 = performance.now();
        raf = requestAnimationFrame(giro);
      }

      // ---------- il tempo ----------
      function giro() {
        raf = 0;
        if (stato !== 'corsa') return;
        const t = performance.now() - t0;
        if (modo === 'tempo') {
          const resta = Math.max(0, P.secondi * 1000 - t);
          const s = Math.ceil(resta / 1000);
          mostraTempo(mmss(s));
          barra.style.width = (100 * resta / (P.secondi * 1000)).toFixed(2) + '%';
          // negli ultimi 5 secondi il tempo batte
          if (s <= 5 && s !== ultimoBattito && resta > 0) { ultimoBattito = s; riavvia(tempoEl, 'batte'); }
          if (resta <= 0) { finisci(P.secondi * 1000); return; }
        } else {
          mostraTempo(decimi(t));
          if (t >= P.limite * 1000) { finisci(P.limite * 1000); return; }
        }
        raf = requestAnimationFrame(giro);
      }

      // ---------- scrittura ----------
      function scrivi(v) {
        inp.value = v;
        try { inp.setSelectionRange(v.length, v.length); } catch (err) { /* niente */ }
      }
      function suInput() {
        if (stato !== 'attesa' && stato !== 'corsa') { if (inp.value) inp.value = ''; return; }
        let v = RF.normalizza(inp.value);
        // più di due lettere insieme (incolla, suggerimenti, scrittura a scorrimento): non valgono
        if (v.length - prec.length > 2) {
          // certe tastiere, dopo che il campo si è svuotato, rimettono la parola appena finita
          if (appenaSvuotata && v.indexOf(parola) === 0) v = v.slice(parola.length);
          if (v.length - prec.length > 2) { scrivi(prec); riavvia(campo, 'scossa'); return; }
        }
        appenaSvuotata = false;
        // la parola giusta con una lettera in più battuta insieme: vale la parola, la lettera in più si perde
        if (v.length > n && v.indexOf(parola) === 0) v = parola;
        if (stato === 'attesa') { if (!v.length) { if (inp.value) scrivi(''); return; } parti(); }
        let c = RF.confronta(parola, v);
        const nuova = v.length > prec.length;
        if (c.errore >= 0) {
          // dopo una lettera sbagliata non si va avanti: basta cancellarla
          if (v.length > c.errore + 1) { v = v.slice(0, c.errore + 1); c = RF.confronta(parola, v); }
          if (!inErrore) { inErrore = true; errori++; ctx.errore(); }
          riavvia(campo, 'scossa');
        } else {
          inErrore = false;
          if (nuova && !c.completa) ctx.tocco();
        }
        prec = v;
        if (RF.normalizza(inp.value) !== v) scrivi(v);
        if (c.completa) { fatta(); return; }
        disegna(v, c, nuova && c.errore < 0);
      }
      function fatta() {
        parole++;
        ctx.bene();
        scrivi(''); prec = ''; inErrore = false; appenaSvuotata = true;
        nEl.textContent = String(parole);
        etichette();
        riavvia(nEl, 'molla');
        riavvia(parolaEl, 'fatta');
        if (modo === 'volte') barra.style.width = (100 * parole / P.volte).toFixed(1) + '%';
        if (modo === 'volte' && parole >= P.volte) { finisci(performance.now() - t0); return; }
        disegna('', RF.confronta(parola, ''), false);
      }
      function suTasto(e) { if (e.key === 'Enter') e.preventDefault(); }
      function suPrima(e) { if (VIETATI.includes(e.inputType)) { e.preventDefault(); riavvia(campo, 'scossa'); } }
      function vieta(e) { e.preventDefault(); }
      const suFuoco = () => campo.classList.add('fuoco');
      const suSfuoco = () => campo.classList.remove('fuoco');
      // toccare la tavola durante la prova riporta la tastiera
      function suTavola() { if (stato === 'attesa' || stato === 'corsa') { try { inp.focus(); } catch (err) { /* niente */ } } }

      via.addEventListener('click', inizia);
      inp.addEventListener('input', suInput);
      inp.addEventListener('beforeinput', suPrima);
      inp.addEventListener('keydown', suTasto);
      inp.addEventListener('paste', vieta);
      inp.addEventListener('drop', vieta);
      inp.addEventListener('focus', suFuoco);
      inp.addEventListener('blur', suSfuoco);
      root.addEventListener('click', suTavola);

      // ---------- fine e finale ----------
      let esito = null;
      function finisci(ms) {
        if (stato === 'fine') return;
        stato = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        try { inp.blur(); } catch (err) { /* niente */ }
        inp.value = '';
        if (window.visualViewport) window.visualViewport.removeEventListener('resize', suVV);
        if (modo === 'tempo') { mostraTempo(mmss(0)); barra.style.width = '0%'; }
        else mostraTempo(decimi(ms));
        esito = RF.esito(P, modo, { parole, errori, ms });
        const durata = finale(ms);
        ctx.vinto({ titolo: esito.titolo, dettaglio: esito.dettaglio, oro: 'punti', punti: esito.punti }, durata);
      }

      // Le parole scritte cadono dall'alto e si impilano a mattoncini, una dopo l'altra, con note che salgono.
      function finale(ms) {
        const largo = Math.max(250, (box.clientWidth || 320) - 30);
        const k = parole;
        // misura dei mattoncini: si rimpiccioliscono finché la pila sta in 230 px
        let f = 14, mw = 0, mh = 0, perRiga = 1, righe = 0;
        const GAP = 4;
        for (; f >= 7; f--) {
          mw = Math.round(n * f * 0.58 + f * 1.5);
          mh = Math.round(f * 2);
          perRiga = Math.max(1, Math.min(8, Math.floor((largo + GAP) / (mw + GAP))));
          // righe alterne: piene e con un mattoncino in meno, spostate di mezzo (come un muro)
          righe = 0; let messi = 0;
          while (messi < k) { messi += (righe % 2 && perRiga > 1) ? perRiga - 1 : perRiga; righe++; }
          if (righe * (mh + GAP) <= 230) break;
        }
        const altezza = Math.max(mh, righe * (mh + GAP));
        const passo = k ? Math.min(85, 1300 / k) : 0;
        const CADUTA = 540;
        let h = '', i = 0;
        for (let rg = 0; i < k; rg++) {
          const quanti = Math.min(k - i, (rg % 2 && perRiga > 1) ? perRiga - 1 : perRiga);
          const pieni = (rg % 2 && perRiga > 1) ? perRiga - 1 : perRiga;
          const x0 = (largo - (pieni * mw + (pieni - 1) * GAP)) / 2;
          for (let j = 0; j < quanti; j++, i++) {
            const tono = i % 3;
            h += `<span class="rf-m t${tono}" style="left:${(x0 + j * (mw + GAP)).toFixed(1)}px;bottom:${rg * (mh + GAP)}px;width:${mw}px;height:${mh}px;font-size:${f}px;--su:-${altezza + 90}px;animation-delay:${Math.round(i * passo)}ms">${esc(parola)}</span>`;
          }
        }
        pila.style.height = altezza + 'px';
        pila.innerHTML = h;
        root.classList.add('finito');
        fine.hidden = false;
        fineN.textContent = modo === 'tempo' ? '0' : decimi(0);
        fineL.textContent = '';
        // il numero sale insieme ai mattoncini; le note salgono senza accavallarsi
        let ultimaNota = -999;
        for (let j = 0; j < k; j++) {
          const quando = Math.round(j * passo + CADUTA * 0.62);
          dopo(quando, () => {
            fineN.textContent = modo === 'tempo' ? String(j + 1) : decimi(ms * (j + 1) / k);
            riavvia(fineN, 'molla');
          });
          if (quando - ultimaNota >= 75 || j === k - 1) {
            ultimaNota = quando;
            dopo(quando, () => ctx.nota(1 + Math.round(13 * j / Math.max(1, k - 1))));
          }
        }
        const finePila = k ? Math.round((k - 1) * passo + CADUTA) : 200;
        dopo(finePila + 80, () => {
          fineN.textContent = esito.punti.v;
          fineL.textContent = esito.punti.l;
          fine.classList.add('detto');
        });
        return Math.max(1600, Math.min(2600, finePila + 900));
      }

      // ---------- la tessera ----------
      function foto() {
        const e = esito || RF.esito(P, modo, { parole, errori, ms: P.secondi * 1000 });
        const pf = Math.min(46, Math.floor(272 / (n * 0.58)));
        const tempo = modo === 'tempo';
        const grande = tempo ? '×' + parole : e.punti.v;
        const gf = tempo ? 118 : (grande.length > 6 ? 70 : 84);
        const sotto = tempo ? 'volte in ' + P.secondi + ' secondi' : e.punti.l;
        const ft = 'font-family:var(--ft,Jost,system-ui);font-weight:700';
        // una piccola pila di mattoncini sul fondo, come nel finale
        let pilaF = '';
        const mw = 58, mh = 16, g = 4;
        [[4, 0], [3, 1], [2, 2]].forEach(([q, rg]) => {
          const x0 = 160 - (q * mw + (q - 1) * g) / 2;
          for (let j = 0; j < q; j++) {
            const st = (j + rg) % 3 === 0 ? 'fill:var(--g)' : (j + rg) % 3 === 1 ? 'fill:var(--tinta,color-mix(in srgb,var(--g) 16%,transparent))' : 'fill:color-mix(in srgb,var(--g) 50%,transparent)';
            pilaF += `<rect x="${x0 + j * (mw + g)}" y="${300 - (rg + 1) * (mh + g)}" width="${mw}" height="${mh}" rx="8" style="${st}"/>`;
          }
        });
        return `<svg class="raffica-foto" viewBox="0 0 320 320" role="img" aria-label="${esc(e.punti.riga)}">` +
          `<text x="160" y="68" text-anchor="middle" style="${ft};font-size:${pf}px;fill:var(--ink)">${esc(parola)}</text>` +
          `<text x="160" y="${tempo ? 186 : 176}" text-anchor="middle" style="${ft};font-size:${gf}px;fill:var(--g)">${esc(grande)}</text>` +
          `<text x="160" y="${tempo ? 222 : 214}" text-anchor="middle" style="font-family:var(--fb,system-ui);font-weight:600;font-size:17px;fill:var(--muted)">${esc(sotto)}</text>` +
          pilaF + '</svg>';
      }

      function viaTutto() {
        stato = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        timers.forEach(clearTimeout); timers.length = 0;
        clearTimeout(vvT);
        if (window.visualViewport) window.visualViewport.removeEventListener('resize', suVV);
        if (seg) seg.removeEventListener('click', suSeg);
        via.removeEventListener('click', inizia);
        inp.removeEventListener('input', suInput);
        inp.removeEventListener('beforeinput', suPrima);
        inp.removeEventListener('keydown', suTasto);
        inp.removeEventListener('paste', vieta);
        inp.removeEventListener('drop', vieta);
        inp.removeEventListener('focus', suFuoco);
        inp.removeEventListener('blur', suSfuoco);
        root.removeEventListener('click', suTavola);
        try { inp.blur(); } catch (err) { /* niente */ }
      }

      fermo();
      disegna('', RF.confronta(parola, ''), false);
      return { aiuto() {}, foto, via: viaTutto };
    },
  };
})();
