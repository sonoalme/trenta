// Stop: un cronometro grande parte dal tocco su «Via». Le cifre si vedono solo all'inizio, poi spariscono:
// bisogna fermarlo con un tocco al tempo del giorno. Al tocco le cifre tornano, la lancetta gira
// fin dove ti sei fermato (un giro = un secondo di scarto) e compare lo scarto in centesimi.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const CX = 120, CY = 120, R = 102; // quadrante del cronometro (viewBox 240×240)
  const GRADI_AL_CENT = 3.6;         // un giro intero = 100 centesimi = 1 secondo di scarto

  // Arco sul quadrante dalla cima (12 in punto) per «a» gradi: positivi in senso orario (tardi), negativi antiorario (presto).
  function arco(cx, cy, r, a) {
    const A = Math.max(-359.9, Math.min(359.9, a));
    if (Math.abs(A) < 0.2) return 'M0 0';
    const t = (A - 90) * Math.PI / 180;
    const x1 = cx + r * Math.cos(t), y1 = cy + r * Math.sin(t);
    return `M${cx} ${cy - r}A${r} ${r} 0 ${Math.abs(A) > 180 ? 1 : 0} ${A > 0 ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  // Il tempo dell'evento (stessa base di performance.now()); se il browser dà un valore strano, adesso.
  function quando(e) {
    const n = performance.now(), t = e && e.timeStamp;
    return (t > 0 && t <= n + 5 && n - t < 1000) ? t : n;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  window.Giochi.stop = {
    tipo: 'sfida',
    chip: 'Fermalo al tempo giusto',
    mount(box, P, ctx) {
      const St = window.Stop;
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      let fase = 'pronto', t0 = 0, raf = 0, secondo = 0, cieco = false, fermato = 0, esitoF = null;

      box.innerHTML = `
        <div class="stop" data-fase="pronto">
          <div class="st-meta"><span class="st-eti">Fermalo a</span><b class="st-ob">${esc(St.cifre(P.obiettivo / 10))}<small> s</small></b></div>
          <svg class="st-dial" viewBox="0 0 240 240" role="img" aria-label="Cronometro">
            <circle class="st-traccia" cx="${CX}" cy="${CY}" r="${R}"/>
            <path class="st-arco" d="M0 0"/>
            <rect class="st-tacca" x="${CX - 3.5}" y="${CY - R - 15}" width="7" height="30" rx="3.5"/>
            <g class="st-lancetta"><circle class="st-punta" cx="${CX}" cy="${CY - R}" r="10"/></g>
            <g class="st-cifre"><text class="st-n" x="${CX}" y="${CY + 19}">0,00</text></g>
            <g class="st-pall"><circle class="st-pallino" cx="${CX}" cy="${CY + 50}" r="7"/></g>
            <g class="st-scarto"><rect class="st-sc-f" x="${CX - 58}" y="${CY + 36}" width="116" height="34" rx="17"/><text class="st-sc-t" x="${CX}" y="${CY + 59}"></text></g>
          </svg>
          <button type="button" class="st-via">Via</button>
        </div>`;
      const root = box.firstElementChild;
      const $ = s => root.querySelector(s);
      const svg = $('.st-dial'), num = $('.st-n'), arcoEl = $('.st-arco'), lanc = $('.st-lancetta'), pall = $('.st-pallino');
      const btn = $('.st-via'), scT = $('.st-sc-t');

      function batti() {
        pall.classList.remove('batte'); void pall.getBoundingClientRect(); pall.classList.add('batte');
      }

      // ---------- il cronometro che corre ----------
      function giro() {
        raf = 0;
        if (fase !== 'corre') return;
        const t = performance.now() - t0;
        if (!cieco) num.textContent = St.vivo(t);
        const s = Math.floor(t / 1000);
        if (s > secondo) {
          secondo = s;
          // il pallino pulsa a ogni secondo pieno: sempre finché si vedono le cifre, dopo solo nel facile
          if (!cieco || P.battito) batti();
        }
        if (!cieco && t >= P.visibile) {
          cieco = true;
          num.textContent = St.vivo(P.visibile);
          root.classList.add('cieco');
        }
        if (t >= P.limite) { ferma(t0 + P.limite); return; }
        raf = requestAnimationFrame(giro);
      }

      function via(e) {
        if (fase !== 'pronto') return;
        fase = 'corre';
        t0 = quando(e);
        root.dataset.fase = 'corre';
        btn.textContent = 'Stop';
        ctx.inizia();
        ctx.tocco();
        raf = requestAnimationFrame(giro);
      }
      function giu(e) {
        if (fase !== 'corre') return;
        if (e.button > 0 || e.isPrimary === false) return;
        const t = quando(e);
        if (t - t0 < P.guardia) return; // il dito che si stacca da «Via»
        e.preventDefault();
        ferma(t);
      }
      function tasto(e) {
        if (fase !== 'corre' || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
        if (performance.now() - t0 < P.guardia) return;
        e.preventDefault();
        ferma(performance.now());
      }

      // ---------- lo stop e il finale ----------
      function ferma(t) {
        if (fase !== 'corre') return;
        fase = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        fermato = Math.max(0, t - t0);
        esitoF = St.esito(fermato, P);
        const E = esitoF;
        ctx.tocco();
        root.dataset.fase = 'fine';
        root.classList.toggle('oro', E.oro);
        btn.textContent = 'Fermato';
        btn.disabled = true;
        ctx.pill(E.testo.replace(' s', ''));
        const v2 = { v: St.tempo(P.obiettivo), l: 'obiettivo' };
        ctx.vinto({
          titolo: E.titolo,
          dettaglio: E.dettaglio,
          oro: 'punti',
          punti: {
            v: E.testo,
            l: 'di scarto',
            riga: 'fermato a ' + St.tempo(E.mostrato) + ' (' + E.testo.replace(' s', '') + ')',
            oro: E.oro,
            notaOro: 'Entro ' + St.cifre(P.oro) + ' s dal tempo giusto: tessera d’oro.',
            nota: 'Entro ' + St.cifre(P.oro) + ' s dal tempo giusto sarebbe stata d’oro.',
            v2,
          },
        }, 2400);
        finale(E);
      }

      function finale(E) {
        // 1) le cifre tornano e corrono da dove erano sparite fino al tempo fermato
        const da = cieco ? P.visibile : fermato, a = E.mostrato;
        root.classList.remove('cieco');
        root.classList.add('torna');
        const inizio = performance.now(), DUR = 750;
        // 2) la lancetta gira fino allo scarto (molla), l'arco la segue
        const meta = E.cent * GRADI_AL_CENT;
        let ang = 0, vel = 0;
        const fine = Math.max(-359.9, Math.min(359.9, meta));
        function anima(now) {
          const u = Math.min(1, (now - inizio) / DUR), k = 1 - Math.pow(1 - u, 3);
          num.textContent = St.cifre(Math.round((da + (a - da) * k) / 10));
          if (now - inizio > 260) {
            vel = (vel + (fine - ang) * 0.09) * 0.78;
            ang += vel;
            if (Math.abs(fine - ang) < 0.05 && Math.abs(vel) < 0.05) { ang = fine; vel = 0; }
            lanc.setAttribute('transform', `rotate(${ang.toFixed(2)} ${CX} ${CY})`);
            arcoEl.setAttribute('d', arco(CX, CY, R, ang));
          }
          if (u < 1 || ang !== fine) raf = requestAnimationFrame(anima);
          else raf = 0;
        }
        raf = requestAnimationFrame(anima);
        root.classList.add('gira');
        // 3) lo scarto compare a molla
        dopo(1000, () => {
          scT.textContent = E.testo;
          root.classList.add('scarto');
          if (E.oro) ctx.bene(); else ctx.nota(2);
        });
        if (E.oro) dopo(1350, () => ctx.nota(6));
      }

      btn.addEventListener('click', via);
      root.addEventListener('pointerdown', giu);
      window.addEventListener('keydown', tasto);

      // ---------- la tessera ----------
      function foto() {
        const E = esitoF || St.esito(P.limite, P);
        const cx = 150, cy = 150, r = 122;
        const a = Math.max(-359.9, Math.min(359.9, E.cent * GRADI_AL_CENT));
        const t = (a - 90) * Math.PI / 180;
        const px = (cx + r * Math.cos(t)).toFixed(2), py = (cy + r * Math.sin(t)).toFixed(2);
        const colArco = E.oro ? 'var(--gold)' : 'var(--g)';
        return `<svg class="stop-foto" viewBox="0 0 300 300" role="img" aria-label="Fermato a ${esc(St.tempo(E.mostrato))}, ${esc(E.testo)}">` +
          `<circle cx="${cx}" cy="${cy}" r="${r}" style="fill:none;stroke:var(--soft);stroke-width:16"/>` +
          `<path d="${arco(cx, cy, r, a)}" style="fill:none;stroke:${colArco};stroke-width:16;stroke-linecap:round"/>` +
          `<rect x="${cx - 4}" y="${cy - r - 18}" width="8" height="36" rx="4" style="fill:var(--ink)"/>` +
          `<circle cx="${px}" cy="${py}" r="13" style="fill:${colArco};stroke:var(--card);stroke-width:4"/>` +
          `<text x="${cx}" y="${cy - 40}" style="fill:var(--muted);font:600 11px var(--fb);letter-spacing:.14em;text-anchor:middle;text-transform:uppercase">FERMALO A ${esc(St.cifre(P.obiettivo / 10))}</text>` +
          `<text x="${cx}" y="${cy + 22}" style="fill:var(--ink);font:700 66px var(--ft);text-anchor:middle;font-variant-numeric:tabular-nums">${esc(St.cifre(E.mostrato / 10))}</text>` +
          `<rect x="${cx - 62}" y="${cy + 42}" width="124" height="36" rx="18" style="fill:${E.oro ? 'var(--gold)' : 'var(--tinta)'}"/>` +
          `<text x="${cx}" y="${cy + 66}" style="fill:${E.oro ? '#3A2A00' : 'var(--ink)'};font:700 18px var(--ft);text-anchor:middle;font-variant-numeric:tabular-nums">${esc(E.testo)}</text>` +
          `</svg>`;
      }

      return {
        aiuto() {},
        foto,
        via() {
          cancelAnimationFrame(raf); raf = 0;
          timers.forEach(clearTimeout);
          btn.removeEventListener('click', via);
          root.removeEventListener('pointerdown', giu);
          window.removeEventListener('keydown', tasto);
          if (document.activeElement === btn) btn.blur();
          fase = 'via';
        },
      };
    },
  };
})();
