// Che colore? (effetto Stroop): compare il nome di un colore scritto con l'inchiostro di un altro colore.
// Tocchi il tondo del colore dell'INCHIOSTRO, non quello scritto. 30 secondi, quante giuste.
// Dentro ogni tondo c'è l'iniziale del colore (R, B, G, V), per chi vede male i colori.
// Nel livello difficile i tondi cambiano posto a ogni parola (scivolano con una molla).
// Errore: i tondi si fermano un momento (sempre di più a ogni errore) e si vede qual era il colore giusto.
// Finale: un mosaico di pallini, uno per risposta, nel colore dell'inchiostro; il numero sale contando.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const pad = n => String(n).padStart(2, '0');
  const mmss = s => Math.floor(s / 60) + ':' + pad(s % 60);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // i colori del gioco come variabili: --cKl (chiaro) e --cKd (scuro); il foglio di stile sceglie --cK secondo il tema
  const variabili = C => C.map((c, k) => `--c${k}l:${c.chiaro};--c${k}d:${c.scuro};--l${k}:${c.letteraColore}`).join(';');

  window.Giochi.inganno = {
    tipo: 'sfida',
    chip: 'Tocca il colore, non la parola',
    mount(box, P, ctx) {
      const IG = window.Inganno;
      const C = P.colori;
      // pronto → conto (3, 2, 1) → corsa → fine
      let stato = 'pronto';
      let i = 0, giuste = 0, errori = 0, t0 = 0, raf = 0, bloccato = false, ultimoTempo = '', ultimoBattito = -1;
      const storia = [];   // le risposte date: { c: colore dell'inchiostro, ok }
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      const T = P.secondi * 1000;
      // esempio prima di iniziare: «BLU» scritto in giallo
      const ES = { parola: 1, inchiostro: 2 };

      box.innerHTML =
        `<div class="inganno" style="${variabili(C)}">` +
          '<div class="ig-gioco">' +
            '<div class="ig-testa"><div class="ig-conta"><b class="ig-n">0</b><span class="ig-di">giuste</span></div><span class="ig-tempo"></span></div>' +
            '<div class="ig-barra"><i class="ig-barra-i"></i></div>' +
            '<div class="ig-scena">' +
              `<p class="ig-eti">Esempio: tocca il ${C[ES.inchiostro].id}</p>` +
              `<div class="ig-parola" style="color:var(--c${ES.inchiostro})">${C[ES.parola].nome}</div>` +
              '<i class="ig-multa"></i>' +
            '</div>' +
            '<div class="ig-zona">' +
              '<div class="ig-tondi" role="group" aria-label="Colori">' +
                C.map((c, k) => `<button type="button" class="ig-t" data-c="${k}" aria-label="${c.id}" style="--c:var(--c${k});--l:var(--l${k})"><span class="ig-c">${c.lettera}</span></button>`).join('') +
              '</div>' +
              '<button type="button" class="ig-via">Inizia</button>' +
            '</div>' +
          '</div>' +
          '<div class="ig-fine" hidden><b class="ig-fine-n">0</b><span class="ig-fine-l"></span><div class="ig-mosaico"></div></div>' +
        '</div>';
      const root = box.firstElementChild;
      const q = c => root.querySelector(c);
      const nEl = q('.ig-n'), diEl = q('.ig-di'), tempoEl = q('.ig-tempo'), barra = q('.ig-barra-i'), eti = q('.ig-eti');
      const parolaEl = q('.ig-parola'), multaEl = q('.ig-multa'), tondiEl = q('.ig-tondi'), via = q('.ig-via');
      const tondi = [...root.querySelectorAll('.ig-t')];
      const fine = q('.ig-fine'), fineN = q('.ig-fine-n'), fineL = q('.ig-fine-l'), mosaico = q('.ig-mosaico');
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
        eti.textContent = 'Il colore dell’inchiostro';
        [3, 2, 1].forEach((k, j) => dopo(j * 520, () => {
          parolaEl.textContent = String(k);
          parolaEl.style.color = 'var(--ink)';
          riavvia(parolaEl, 'entra');
          ctx.nota(j + 1);
        }));
        dopo(3 * 520, parti);
      }
      function parti() {
        stato = 'corsa';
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

      // ---------- le prove ----------
      function mostra() {
        const p = P.prove[i];
        parolaEl.textContent = C[p.parola].nome;
        parolaEl.style.color = `var(--c${p.inchiostro})`;
        riavvia(parolaEl, 'entra');
        // ogni tondo scivola al suo posto (nel difficile il posto cambia a ogni parola)
        tondi.forEach((t, c) => {
          t.classList.remove('no', 'era', 'scossa');
          t.style.setProperty('--d', String(p.ordine.indexOf(c) - c));
        });
      }
      function avanti() {
        i++;
        if (i >= P.prove.length) { finisci(); return; }
        mostra();
      }
      function risposta(c) {
        if (stato !== 'corsa' || bloccato) return;
        const p = P.prove[i];
        if (c === p.inchiostro) {
          giuste++;
          storia.push({ c: p.inchiostro, ok: true });
          ctx.bene();
          nEl.textContent = String(giuste);
          diEl.textContent = giuste === 1 ? 'giusta' : 'giuste';
          riavvia(nEl, 'molla');
          riavvia(tondi[c], 'si');
          avanti();
        } else {
          errori++;
          storia.push({ c: p.inchiostro, ok: false });
          ctx.errore();
          tondi[c].classList.add('no');
          riavvia(tondi[c], 'scossa');
          tondi[p.inchiostro].classList.add('era');
          bloccato = true;
          root.classList.add('fermo');
          const ms = IG.multa(errori);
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
        const t = e.target.closest('.ig-t');
        if (!t) return;
        e.preventDefault();
        risposta(+t.dataset.c);
      }
      // dal computer: le iniziali (r, b, g, v) oppure 1–4 per i tondi da sinistra
      function suTasto(e) {
        if (stato !== 'corsa' || !e.key) return;
        const k = e.key.toLowerCase();
        let c = C.findIndex(x => x.lettera.toLowerCase() === k);
        if (c < 0 && /^[1-4]$/.test(k)) c = P.prove[i].ordine[+k - 1];
        if (c >= 0) { e.preventDefault(); risposta(c); }
      }
      via.addEventListener('click', inizia);
      tondiEl.addEventListener('pointerdown', suTocco);
      if (window.addEventListener) window.addEventListener('keydown', suTasto);

      // ---------- fine e finale ----------
      let esito = null;
      function finisci() {
        if (stato === 'fine') return;
        stato = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        mostraTempo(mmss(0));
        barra.style.width = '0%';
        esito = IG.esito(P, { giuste, errori });
        const durata = finale();
        ctx.vinto({ titolo: esito.titolo, dettaglio: esito.dettaglio, oro: 'punti', punti: esito.punti }, durata);
      }
      // Un pallino per risposta nel colore dell'inchiostro (vuoto se sbagliata), il numero sale con le giuste.
      function finale() {
        const tot = storia.length;
        const passo = tot ? Math.min(60, 1350 / tot) : 0;
        mosaico.classList.toggle('tanti', tot > 52);
        mosaico.innerHTML = storia.map((s, j) => `<i class="ig-p${s.ok ? '' : ' no'}" style="--c:var(--c${s.c});animation-delay:${Math.round(j * passo)}ms"></i>`).join('');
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

      // ---------- la tessera: una parola che inganna, il numero grande, il mosaico dei colori ----------
      function foto() {
        const e = esito || IG.esito(P, { giuste, errori });
        const tot = storia.length;
        const perRiga = tot > 48 ? 16 : 12, passoX = tot > 48 ? 15 : 19, r = tot > 48 ? 5.5 : 7.5;
        const righe = Math.ceil(tot / perRiga);
        const fb = k => C[k].chiaro;
        let pall = '';
        storia.forEach((s, j) => {
          const rg = Math.floor(j / perRiga), col = j % perRiga;
          const inRiga = rg === righe - 1 ? tot - rg * perRiga : perRiga;
          const x = 160 - ((inRiga - 1) * passoX) / 2 + col * passoX, y = 236 + rg * (passoX + 1);
          pall += s.ok
            ? `<circle cx="${x}" cy="${y}" r="${r}" style="fill:var(--c${s.c},${fb(s.c)})"/>`
            : `<circle cx="${x}" cy="${y}" r="${r - 1.2}" style="fill:none;stroke:var(--muted);stroke-width:2.2"/>`;
        });
        return `<svg class="inganno-foto" viewBox="0 0 320 320" role="img" aria-label="${esc(e.punti.riga)}" style="${variabili(C)}">` +
          `<text x="160" y="62" text-anchor="middle" style="font-family:var(--ft,Jost,system-ui);font-weight:700;font-size:40px;letter-spacing:.02em;fill:var(--c1,${fb(1)})">${C[0].nome}</text>` +
          `<text x="160" y="172" text-anchor="middle" style="font-family:var(--ft,Jost,system-ui);font-weight:700;font-size:104px;fill:var(--ink)">${giuste}</text>` +
          `<text x="160" y="202" text-anchor="middle" style="font-family:var(--fb,system-ui);font-weight:600;font-size:17px;fill:var(--muted)">${esc(e.punti.l)}</text>` +
          pall + '</svg>';
      }

      function viaTutto() {
        stato = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        timers.forEach(clearTimeout); timers.length = 0;
        via.removeEventListener('click', inizia);
        tondiEl.removeEventListener('pointerdown', suTocco);
        if (window.removeEventListener) window.removeEventListener('keydown', suTasto);
      }

      return { aiuto() {}, foto, via: viaTutto };
    },
  };
})();
