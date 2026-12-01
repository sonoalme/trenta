// In fila: i numeri sono sparsi in una griglia; toccali in ordine, da 1 in su, il più in fretta possibile.
// Il numero giusto si spegne con una molla, quello sbagliato trema e costa un secondo.
// Finale: le caselle si riaccendono una alla volta nell'ordine in cui le hai toccate, ognuna con un colore
// più pieno quanto più ci hai messo a trovarla: resta la mappa dei tuoi momenti lenti.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const virgola = s => String(s).replace('.', ',');
  // intensità del colore (in %) per ogni numero: 14% il più veloce, fino all'86% per chi ci ha messo il doppio della mediana
  function calori(tempi, tot) {
    const v = [];
    for (let i = 1; i <= tot; i++) v.push(tempi[i] || 0);
    const ord = v.slice().sort((a, b) => a - b), med = Math.max(1, ord[ord.length >> 1]);
    const out = [];
    for (let i = 1; i <= tot; i++) out[i] = Math.round(14 + 72 * Math.min(1, (tempi[i] || 0) / (2 * med)));
    return out;
  }
  const FORTE = 60; // da qui in su il numero si scrive col colore della scheda

  window.Giochi.infila = {
    tipo: 'sfida',
    chip: 'Tocca i numeri in ordine',
    mount(box, P, ctx) {
      const F = window.Infila;
      const n = P.n, N = n * n;
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      let fase = 'pronto', prossimo = 1, errori = 0, t0 = 0, tPrima = 0, raf = 0, ultimoDec = -1, esitoF = null;
      const tempi = [];   // tempi[v] = ms per trovare v dopo v − 1

      let h = `<div class="infila gioco" data-fase="pronto" style="--n:${n}"><div class="if-campo"><div class="if-griglia">`;
      for (let k = 0; k < N; k++) {
        const v = P.celle[k], st = P.stili[k];
        h += v
          ? `<button type="button" class="if-c" data-k="${k}" aria-label="${v}"><span style="--s:${st.s};--r:${st.r}deg">${v}</span></button>`
          : `<i class="if-c vuota"></i>`;
      }
      h += `</div></div><span class="if-piu" aria-hidden="true">+${virgola(P.penale / 1000)} s</span>` +
        `<div class="if-velo"><p>Tocca i numeri da 1 a ${P.tot}, in ordine, più in fretta che puoi.<small>Ogni errore aggiunge ${P.penale === 1000 ? 'un secondo' : virgola(P.penale / 1000) + ' secondi'}</small></p>` +
        `<button type="button" class="if-inizia">Inizia</button></div></div>`;
      box.innerHTML = h;
      const root = box.firstElementChild;
      const $ = s => root.querySelector(s);
      const celle = [...root.querySelectorAll('.if-c')];
      const piu = $('.if-piu');
      ctx.pill('0,0');

      function riparti(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
      const trascorso = () => performance.now() - t0 + errori * P.penale;
      function avanza() { ctx.avanz(prossimo - 1, P.tot, prossimo <= P.tot ? 'Prossimo: ' + prossimo : 'Finito', (prossimo - 1) + ' di ' + P.tot); }

      // ---------- il tempo nella pillola ----------
      function tick() {
        const dec = Math.floor(trascorso() / 100);
        if (dec !== ultimoDec) { ultimoDec = dec; ctx.pill(virgola((dec / 10).toFixed(1))); }
        raf = requestAnimationFrame(tick);
      }

      // ---------- tocchi ----------
      function inizia(e) {
        if (e) e.preventDefault();
        if (fase !== 'pronto') return;
        fase = 'gioco';
        ctx.inizia(); ctx.tocco();
        root.dataset.fase = 'gioco';
        t0 = tPrima = performance.now();
        avanza();
        raf = requestAnimationFrame(tick);
      }
      function tocco(e) {
        if (e.button != null && e.button > 0) return;
        const c = e.target.closest ? e.target.closest('.if-c') : null;
        if (!c || fase !== 'gioco' || c.classList.contains('spento') || c.classList.contains('vuota')) return;
        e.preventDefault();
        const k = +c.dataset.k;
        if (P.celle[k] === prossimo) {
          const ora = performance.now();
          tempi[prossimo] = ora - tPrima; tPrima = ora;
          c.classList.add('spento');
          ctx.nota(1 + Math.floor((prossimo - 1) * 14 / Math.max(1, P.tot - 1)));
          prossimo++;
          avanza();
          if (prossimo > P.tot) fine();
        } else {
          errori++;
          riparti(c, 'trema');
          riparti(piu, 'su');
          ctx.errore();
        }
      }

      // ---------- finale ----------
      function fine() {
        fase = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        const ms = performance.now() - t0;
        const R = F.punteggio(P, ms, errori);
        esitoF = R;
        ctx.pill(virgola((R.decimi / 10).toFixed(1)));
        root.dataset.fase = 'fine';
        // il numero che ti ha fatto penare di più
        let lento = 1;
        for (let v = 2; v <= P.tot; v++) if (tempi[v] > tempi[lento]) lento = v;
        const sLento = virgola((tempi[lento] / 1000).toFixed(1));
        const err = errori === 1 ? '1 errore' : errori + ' errori';
        const titolo = R.oro ? 'Fulmineo!' : R.secondi <= P.oro * 1.25 ? 'Svelto!' : 'Tutti in fila!';
        const passo = Math.min(60, 1300 / P.tot);
        ctx.vinto({
          titolo,
          dettaglio: 'Da 1 a ' + P.tot + ' in ' + R.testo + (errori ? ', con ' + err + ' (+' + virgola(errori * P.penale / 1000) + ' s)' : ', senza errori') +
            '. Il più difficile da trovare: il ' + lento + ' (' + sLento + ' s).',
          oro: 'punti',
          punti: {
            v: R.testo, l: 'tempo',
            riga: 'da 1 a ' + P.tot + ' in ' + R.testo,
            oro: R.oro,
            notaOro: 'Entro ' + F.formato(Math.round(P.oro * 10)) + ': tessera d’oro.',
            nota: 'Entro ' + F.formato(Math.round(P.oro * 10)) + ' sarebbe stata d’oro.',
            v2: { v: String(errori), l: errori === 1 ? 'errore' : 'errori' },
          },
        }, Math.round(350 + P.tot * passo + 700));
        // le caselle si riaccendono nell'ordine dei tuoi tocchi, col colore della loro lentezza
        const cal = calori(tempi, P.tot);
        for (let v = 1; v <= P.tot; v++) {
          dopo(350 + (v - 1) * passo, () => {
            const c = celle[P.pos[v]];
            c.style.setProperty('--calore', cal[v] + '%');
            c.classList.toggle('forte', cal[v] >= FORTE);
            c.classList.remove('spento');
            c.classList.add('caldo');
            riparti(c, 'pop');
            if (v % 3 === 1 || v === P.tot) ctx.nota(Math.min(15, 2 + Math.floor((v - 1) * 13 / P.tot)));
          });
        }
      }

      // ---------- foto: la griglia con i numeri, ogni casella colorata dalla sua lentezza ----------
      function foto() {
        const C = 54, G = 8, S = C + G, W = n * C + (n - 1) * G, R = n > 4 ? 14 : 16;
        const cal = calori(tempi, P.tot);
        let s = `<svg class="infila foto" viewBox="0 0 ${W} ${W}" role="img" aria-label="Da 1 a ${P.tot}${esitoF ? ' in ' + esitoF.testo : ''}">`;
        for (let k = 0; k < N; k++) {
          const x = (k % n) * S, y = ((k / n) | 0) * S, v = P.celle[k];
          if (!v) continue; // le caselle vuote restano vuote anche nella foto
          const q = cal[v];
          s += `<rect x="${x}" y="${y}" width="${C}" height="${C}" rx="${R}" style="fill:color-mix(in srgb,var(--g) ${q}%,var(--soft))"/>` +
            `<text class="if-f-n${q >= FORTE ? ' forte' : ''}" x="${x + C / 2}" y="${y + C / 2 + 7}">${v}</text>`;
        }
        return s + '</svg>';
      }

      // da tastiera (Invio o Spazio su un numero) arriva un click senza puntatore
      const tastiera = e => { if (e.detail === 0 && e.target !== bInizia) tocco(e); };
      // pagina nascosta: il cronometro si ferma (i numeri non si vedono) e riparte al ritorno
      let nascosta = 0;
      const visibilita = () => {
        if (fase !== 'gioco') return;
        if (document.hidden) nascosta = performance.now();
        else if (nascosta) { const d = performance.now() - nascosta; t0 += d; tPrima += d; nascosta = 0; }
      };
      const bInizia = $('.if-inizia');
      bInizia.addEventListener('click', inizia);
      root.addEventListener('pointerdown', tocco);
      root.addEventListener('click', tastiera);
      document.addEventListener('visibilitychange', visibilita);

      return {
        aiuto() {},
        foto,
        via() {
          fase = 'via';
          timers.forEach(clearTimeout); timers.length = 0;
          cancelAnimationFrame(raf); raf = 0;
          bInizia.removeEventListener('click', inizia);
          root.removeEventListener('pointerdown', tocco);
          root.removeEventListener('click', tastiera);
          document.removeEventListener('visibilitychange', visibilita);
          const ae = document.activeElement;
          if (ae && root.contains && root.contains(ae) && ae.blur) ae.blur();
        },
      };
    },
  };
})();
