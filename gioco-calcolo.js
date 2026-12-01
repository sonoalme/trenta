// Calcolo lampo: 30 secondi di conti veloci; per ogni operazione tre risposte a capsula, tocchi quella giusta.
// Giusta: +1 e via alla prossima. Sbagliata: i tasti si fermano un momento (sempre di più a ogni errore)
// e si vede qual era la giusta. Prima di partire: conto alla rovescia 3, 2, 1.
// Finale: i risultati trovati arrivano uno dopo l'altro come un nastro di capsule, il numero sale contando.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const pad = n => String(n).padStart(2, '0');
  const mmss = s => Math.floor(s / 60) + ':' + pad(s % 60);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  window.Giochi.calcolo = {
    tipo: 'sfida',
    chip: 'Tocca la risposta giusta',
    mount(box, P, ctx) {
      const CL = window.Calcolo;
      // pronto → conto (3, 2, 1) → corsa → fine
      let stato = 'pronto';
      let i = 0, giuste = 0, errori = 0, t0 = 0, raf = 0, bloccato = false, ultimoTempo = '', ultimoBattito = -1;
      const storia = [];   // le risposte date: { r, ok }
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      const T = P.secondi * 1000;

      box.innerHTML =
        '<div class="calcolo">' +
          '<div class="cl-gioco">' +
            '<div class="cl-testa"><div class="cl-conta"><b class="cl-n">0</b><span class="cl-di">giuste</span></div><span class="cl-tempo"></span></div>' +
            '<div class="cl-barra"><i class="cl-barra-i"></i></div>' +
            '<div class="cl-scena"><p class="cl-eti">' + P.secondi + ' secondi · tre risposte</p><div class="cl-q">Pronti?</div><i class="cl-multa"></i></div>' +
            '<div class="cl-zona">' +
              '<div class="cl-risposte" role="group" aria-label="Risposte">' +
                [0, 1, 2].map(k => `<button type="button" class="cl-r" data-k="${k}"></button>`).join('') +
              '</div>' +
              '<button type="button" class="cl-via">Inizia</button>' +
            '</div>' +
          '</div>' +
          '<div class="cl-fine" hidden><b class="cl-fine-n">0</b><span class="cl-fine-l"></span><div class="cl-nastro"></div></div>' +
        '</div>';
      const root = box.firstElementChild;
      const q = c => root.querySelector(c);
      const nEl = q('.cl-n'), diEl = q('.cl-di'), tempoEl = q('.cl-tempo'), barra = q('.cl-barra-i'), eti = q('.cl-eti');
      const qEl = q('.cl-q'), multaEl = q('.cl-multa'), risposte = q('.cl-risposte'), via = q('.cl-via');
      const btn = [...root.querySelectorAll('.cl-r')];
      const fine = q('.cl-fine'), fineN = q('.cl-fine-n'), fineL = q('.cl-fine-l'), nastro = q('.cl-nastro');
      const riavvia = (el, cls) => { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };

      function mostraTempo(testo) {
        if (testo === ultimoTempo) return;
        ultimoTempo = testo;
        tempoEl.textContent = testo;
        ctx.pill(testo);
      }
      mostraTempo(mmss(P.secondi));
      barra.style.width = '100%';

      // ---------- inizio: 3, 2, 1 ----------
      function inizia(e) {
        if (stato !== 'pronto') return;
        if (e) e.preventDefault();
        stato = 'conto';
        ctx.inizia();
        root.classList.add('via-fatto');
        eti.textContent = '';
        [3, 2, 1].forEach((k, j) => dopo(j * 520, () => {
          qEl.textContent = String(k);
          qEl.classList.add('conto');
          riavvia(qEl, 'entra');
          ctx.nota(j + 1);
        }));
        dopo(3 * 520, parti);
      }
      function parti() {
        stato = 'corsa';
        qEl.classList.remove('conto');
        root.classList.add('in-corsa');
        t0 = performance.now();
        mostra();
        raf = requestAnimationFrame(giro);
      }

      // ---------- il tempo ----------
      function giro() {
        raf = 0;
        if (stato !== 'corsa') return;
        const resta = Math.max(0, T - (performance.now() - t0));
        const s = Math.ceil(resta / 1000);
        mostraTempo(mmss(s));
        barra.style.width = (100 * resta / T).toFixed(2) + '%';
        if (s <= 5 && s !== ultimoBattito && resta > 0) { ultimoBattito = s; riavvia(tempoEl, 'batte'); }
        if (resta <= 0) { finisci(); return; }
        raf = requestAnimationFrame(giro);
      }

      // ---------- domande e risposte ----------
      function mostra() {
        const d = P.domande[i];
        qEl.textContent = d.testo;
        riavvia(qEl, 'entra');
        btn.forEach((b, k) => {
          b.textContent = String(d.opzioni[k]);
          b.classList.remove('no', 'era', 'scossa');
          b.setAttribute('aria-label', 'Risposta ' + d.opzioni[k]);
        });
      }
      function avanti() {
        i++;
        if (i >= P.domande.length) { finisci(); return; }
        mostra();
      }
      function risposta(k) {
        if (stato !== 'corsa' || bloccato) return;
        const d = P.domande[i];
        if (k === d.giusta) {
          giuste++;
          storia.push({ r: d.r, ok: true });
          ctx.bene();
          nEl.textContent = String(giuste);
          diEl.textContent = giuste === 1 ? 'giusta' : 'giuste';
          riavvia(nEl, 'molla');
          riavvia(btn[k], 'si');
          avanti();
        } else {
          errori++;
          storia.push({ r: d.opzioni[k], ok: false });
          ctx.errore();
          btn[k].classList.add('no');
          riavvia(btn[k], 'scossa');
          btn[d.giusta].classList.add('era');
          // i tasti si fermano: la sottile barra sotto l'operazione si svuota durante la pausa
          bloccato = true;
          root.classList.add('fermo');
          const ms = CL.multa(errori);
          multaEl.style.transition = 'none';
          multaEl.style.transform = 'scaleX(1)';
          void multaEl.getBoundingClientRect();
          multaEl.style.transition = 'transform ' + ms + 'ms linear';
          multaEl.style.transform = 'scaleX(0)';
          dopo(ms, () => {
            bloccato = false;
            root.classList.remove('fermo');
            if (stato === 'corsa') avanti();
          });
        }
      }
      function suTocco(e) {
        const b = e.target.closest('.cl-r');
        if (!b) return;
        e.preventDefault();
        risposta(+b.dataset.k);
      }
      // dal computer: tasti 1, 2, 3
      function suTasto(e) {
        const k = ['1', '2', '3'].indexOf(e.key);
        if (k >= 0 && stato === 'corsa') { e.preventDefault(); risposta(k); }
      }
      via.addEventListener('click', inizia);
      risposte.addEventListener('pointerdown', suTocco);
      if (window.addEventListener) window.addEventListener('keydown', suTasto);

      // ---------- fine e finale ----------
      let esito = null;
      function finisci() {
        if (stato === 'fine') return;
        stato = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        mostraTempo(mmss(0));
        barra.style.width = '0%';
        esito = CL.esito(P, { giuste, errori });
        const durata = finale();
        ctx.vinto({ titolo: esito.titolo, dettaglio: esito.dettaglio, oro: 'punti', punti: esito.punti }, durata);
      }
      // I risultati dati arrivano in fila come capsule (rosse quelle sbagliate), il numero sale con le giuste.
      function finale() {
        const tot = storia.length;
        const passo = tot ? Math.min(70, 1350 / tot) : 0;
        nastro.classList.toggle('tanti', tot > 40);
        nastro.innerHTML = storia.map((s, j) => `<span class="cl-c${s.ok ? '' : ' no'}" style="animation-delay:${Math.round(j * passo)}ms">${s.r}</span>`).join('');
        root.classList.add('finito');
        fine.hidden = false;
        fineN.textContent = '0';
        let conta = 0, ultimaNota = -999;
        storia.forEach((s, j) => {
          if (!s.ok) return;
          const quando = Math.round(j * passo + 120);
          const n = ++conta;
          dopo(quando, () => { fineN.textContent = String(n); riavvia(fineN, 'molla'); });
          if (quando - ultimaNota >= 75 || n === giuste) {
            ultimaNota = quando;
            dopo(quando, () => ctx.nota(1 + Math.round(13 * (n - 1) / Math.max(1, giuste - 1))));
          }
        });
        const finito = tot ? Math.round((tot - 1) * passo + 400) : 200;
        dopo(finito, () => { fineN.textContent = esito.punti.v; fineL.textContent = esito.punti.l; fine.classList.add('detto'); });
        return Math.max(1600, Math.min(2500, finito + 900));
      }

      // ---------- la tessera: il numero grande, un lampo e una fila di pallini (pieni le giuste, vuoti gli errori) ----------
      function foto() {
        const e = esito || CL.esito(P, { giuste, errori });
        const tot = storia.length;
        const perRiga = 12, r = tot > 36 ? 5 : 7, passoX = tot > 36 ? 15 : 19;
        const righe = Math.ceil(tot / perRiga);
        let pall = '';
        storia.forEach((s, j) => {
          const rg = Math.floor(j / perRiga), col = j % perRiga;
          const inRiga = rg === righe - 1 ? tot - rg * perRiga : perRiga;
          const x = 160 - ((inRiga - 1) * passoX) / 2 + col * passoX, y = 246 + rg * (passoX + 1);
          pall += s.ok
            ? `<circle cx="${x}" cy="${y}" r="${r}" style="fill:var(--g)"/>`
            : `<circle cx="${x}" cy="${y}" r="${r - 1.2}" style="fill:none;stroke:var(--hot);stroke-width:2.4"/>`;
        });
        return `<svg class="calcolo-foto" viewBox="0 0 320 320" role="img" aria-label="${esc(e.punti.riga)}">` +
          '<path d="M167 18 L141 60 H158 L151 92 L180 46 H162 Z" style="fill:var(--g);stroke:var(--g);stroke-width:3;stroke-linejoin:round"/>' +
          `<text x="160" y="192" text-anchor="middle" style="font-family:var(--ft,Jost,system-ui);font-weight:700;font-size:112px;fill:var(--ink)">${giuste}</text>` +
          `<text x="160" y="222" text-anchor="middle" style="font-family:var(--fb,system-ui);font-weight:600;font-size:17px;fill:var(--muted)">${esc(e.punti.l)}</text>` +
          pall + '</svg>';
      }

      function viaTutto() {
        stato = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        timers.forEach(clearTimeout); timers.length = 0;
        via.removeEventListener('click', inizia);
        risposte.removeEventListener('pointerdown', suTocco);
        if (window.removeEventListener) window.removeEventListener('keydown', suTasto);
      }

      return { aiuto() {}, foto, via: viaTutto };
    },
  };
})();
