// Tinta: un colore riempie la tavola per pochi secondi, poi sparisce; lo ricrei a memoria con tre cursori
// (tinta, saturazione, luce) mentre il campione in alto mostra il tuo colore. Tocchi «Fatto».
// Finale: il colore giusto scivola accanto al tuo e la somiglianza sale contando.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const ESTREMO = 22; // metà del pomello: il centro corre da 22 px a (larghezza − 22 px)
  const CUR = [
    { k: 'h', nome: 'Tinta', max: 360, passo: 2 },
    { k: 's', nome: 'Saturazione', max: 100, passo: 1 },
    { k: 'l', nome: 'Luce', max: 100, passo: 1 },
  ];
  const num = v => +v.toFixed(1);
  const hsl = (h, s, l) => `hsl(${num(h)} ${num(s)}% ${num(l)}%)`;
  // sfondo della pista: i colori che avresti spostando solo quel cursore
  function pista(k, c) {
    const stop = (col, f) => `${col} calc(${ESTREMO}px + (100% - ${2 * ESTREMO}px) * ${num(f)})`;
    const out = [];
    if (k === 'h') for (let i = 0; i <= 12; i++) out.push(stop(hsl(i * 30, c.s, c.l), i / 12));
    else if (k === 's') for (let i = 0; i <= 4; i++) out.push(stop(hsl(c.h, i * 25, c.l), i / 4));
    else for (let i = 0; i <= 8; i++) out.push(stop(hsl(c.h, c.s, i * 12.5), i / 8));
    return `linear-gradient(90deg, ${out.join(', ')})`;
  }
  const virgola = v => String(v).replace('.', ',');

  window.Giochi.tinta = {
    tipo: 'sfida',
    chip: 'Ricorda il colore e ricrealo',
    mount(box, P, ctx) {
      const T = window.Tinta;
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      let raf = 0, fase = 'pronto', drag = null, tRicrea = 0, tFine = 0, esitoF = null;
      const c = { h: P.start.h, s: P.start.s, l: P.start.l };
      const secondi = virgola((P.mostra / 1000).toFixed(P.mostra % 1000 ? 1 : 0));
      const chiaroT = T.luminanza(P.target) > 0.33;

      box.innerHTML =
        `<div class="tinta gioco" data-fase="pronto">` +
        `<div class="tn-campione" aria-label="Il tuo colore"><div class="tn-tuo"></div><div class="tn-giusto" style="background:${P.hex}"></div>` +
        `<span class="tn-et tn-et-tuo">Il tuo</span><span class="tn-et tn-et-giusto">Quello giusto</span>` +
        `<div class="tn-pct"><b>0</b>%</div></div>` +
        `<div class="tn-cursori">` + CUR.map(q =>
          `<div class="tn-cur"><span class="tn-lab">${q.nome}</span>` +
          `<div class="tn-pista" data-k="${q.k}" role="slider" tabindex="0" aria-label="${q.nome}" aria-valuemin="0" aria-valuemax="${q.max}"><i class="tn-pomo"></i></div></div>`).join('') +
        `</div>` +
        `<div class="tn-piede"><button type="button" class="tn-fatto">Fatto</button><p class="tn-esito"></p></div>` +
        `<div class="tn-mostra ${chiaroT ? 'su-chiaro' : 'su-scuro'}" style="background:${P.hex}" aria-hidden="true"><span class="tn-mostra-et">Ricordalo</span><i class="tn-tempo"></i></div>` +
        `<div class="tn-velo"><p>Guarda il colore per ${secondi} secondi, poi ricrealo.</p><button type="button" class="tn-inizia">Inizia</button></div>` +
        `</div>`;
      const root = box.firstElementChild;
      const $ = s => root.querySelector(s);
      const piste = [...root.querySelectorAll('.tn-pista')];
      const pomi = piste.map(p => p.querySelector('.tn-pomo'));
      const tuo = $('.tn-tuo'), mostra = $('.tn-mostra'), tempo = $('.tn-tempo'), pctB = $('.tn-pct b');
      ctx.pill('–');

      // ---------- disegno ----------
      function disegna() {
        const col = hsl(c.h, c.s, c.l);
        tuo.style.background = col;
        piste.forEach((p, i) => {
          const q = CUR[i], f = c[q.k] / q.max;
          p.style.background = pista(q.k, c);
          pomi[i].style.left = `calc(${ESTREMO}px + (100% - ${2 * ESTREMO}px) * ${num(f)})`;
          pomi[i].style.background = col;
          p.setAttribute('aria-valuenow', String(Math.round(c[q.k])));
        });
      }
      disegna();

      // ---------- fasi ----------
      function inizia() {
        if (fase !== 'pronto') return;
        fase = 'guarda';
        ctx.inizia(); ctx.tocco();
        root.dataset.fase = 'guarda';
        dopo(220, () => {
          mostra.classList.add('su');
          const t0 = performance.now();
          // la barra si svuota in modo lineare per tutto il tempo della vista
          requestAnimationFrame(() => { tempo.style.transitionDuration = P.mostra + 'ms'; tempo.classList.add('va'); });
          const conto = () => {
            const resta = Math.max(0, P.mostra - (performance.now() - t0));
            ctx.pill(virgola((resta / 1000).toFixed(1)));
            raf = resta > 0 ? requestAnimationFrame(conto) : 0;
          };
          raf = requestAnimationFrame(conto);
          dopo(P.mostra, nascondi);
        });
      }
      function nascondi() {
        fase = 'ricrea';
        mostra.classList.remove('su');
        root.dataset.fase = 'ricrea';
        ctx.pill('–');
        ctx.nota(1);
        tRicrea = performance.now();
      }

      // ---------- cursori ----------
      function valore(i, e) {
        const r = piste[i].getBoundingClientRect(), q = CUR[i];
        const f = Math.max(0, Math.min(1, (e.clientX - r.left - ESTREMO) / Math.max(1, r.width - 2 * ESTREMO)));
        c[q.k] = f * q.max;
        disegna();
      }
      function giu(e) {
        if (fase !== 'ricrea' || drag || (e.button != null && e.button > 0)) return;
        const p = e.target.closest ? e.target.closest('.tn-pista') : null;
        if (!p) return;
        e.preventDefault();
        const i = piste.indexOf(p);
        drag = { i, id: e.pointerId };
        try { p.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        p.classList.add('presa');
        ctx.tocco();
        valore(i, e);
      }
      function muovi(e) { if (drag && e.pointerId === drag.id) valore(drag.i, e); }
      function su(e) {
        if (!drag || e.pointerId !== drag.id) return;
        piste[drag.i].classList.remove('presa');
        drag = null;
      }
      function tasto(e) {
        if (fase !== 'ricrea') return;
        const i = piste.indexOf(e.target); if (i < 0) return;
        const q = CUR[i], d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (!d) return;
        e.preventDefault();
        c[q.k] = Math.max(0, Math.min(q.max, c[q.k] + d * q.passo));
        disegna();
      }

      // ---------- finale ----------
      function fatto() {
        if (fase !== 'ricrea') return;
        fase = 'fine';
        drag = null;
        tFine = performance.now();
        const guess = { h: num(c.h), s: num(c.s), l: num(c.l) };
        const R = T.punteggio(P, guess);
        esitoF = { R, guess };
        ctx.bene();
        root.dataset.fase = 'fine';
        $('.tn-esito').textContent = R.consiglio;
        const secs = virgola(((tFine - tRicrea) / 1000).toFixed(1));
        const titolo = R.pct >= 97 ? 'Identico!' : R.oro ? 'Occhio fino!' : R.pct >= 75 ? 'Ci sei vicino!' : R.pct >= 50 ? 'Quasi!' : 'Un altro colore!';
        ctx.vinto({
          titolo,
          dettaglio: R.consiglio + ' Il colore era ' + P.hex + '.',
          oro: 'punti',
          punti: {
            v: R.pct + '%', l: 'somiglianza',
            riga: R.pct + '% di somiglianza',
            oro: R.oro,
            notaOro: 'Dal ' + P.oro + '% in su: tessera d’oro.',
            nota: 'Con il ' + P.oro + '% o più sarebbe stata d’oro.',
            v2: { v: secs + ' s', l: 'per ricrearlo' },
          },
        }, 2500);
        // il colore giusto scivola accanto al tuo, poi la percentuale sale contando
        dopo(120, () => root.classList.add('svela'));
        dopo(520, () => {
          const t0 = performance.now(), D = 1100;
          let tappa = 0;
          const conta = () => {
            const t = Math.min(1, (performance.now() - t0) / D), e = 1 - Math.pow(1 - t, 3);
            const v = Math.round(R.pct * e);
            pctB.textContent = String(v);
            ctx.pill(v + '%');
            while (tappa < 5 && v >= R.pct * (tappa + 1) / 5) { tappa++; ctx.nota(tappa + 1); }
            if (t < 1) raf = requestAnimationFrame(conta);
            else { raf = 0; ctx.pill(R.pct + '%'); root.classList.add('contato'); if (R.oro) ctx.nota(8); }
          };
          raf = requestAnimationFrame(conta);
        });
      }

      // ---------- foto: i due colori affiancati e la percentuale ----------
      function foto() {
        const g = esitoF ? esitoF.guess : c, pct = esitoF ? esitoF.R.pct : 0;
        const tuoHex = T.hslToHex(g);
        const testo = col => T.luminanza(col) > 0.33 ? 'rgba(0,0,0,.58)' : 'rgba(255,255,255,.86)';
        return `<svg class="tinta foto" viewBox="0 0 300 300" role="img" aria-label="Il tuo colore e quello giusto, ${pct}% di somiglianza">` +
          `<rect width="146" height="300" rx="20" style="fill:${tuoHex}"/>` +
          `<rect x="154" width="146" height="300" rx="20" style="fill:${P.hex}"/>` +
          `<text class="tn-f-et" x="18" y="34" style="fill:${testo(g)}">IL TUO</text>` +
          `<text class="tn-f-et" x="172" y="34" style="fill:${testo(P.target)}">GIUSTO</text>` +
          `<text class="tn-f-hex" x="18" y="282" style="fill:${testo(g)}">${tuoHex}</text>` +
          `<text class="tn-f-hex" x="172" y="282" style="fill:${testo(P.target)}">${P.hex}</text>` +
          `<rect class="tn-f-pill" x="94" y="124" width="112" height="52" rx="26"/>` +
          `<text class="tn-f-pct" x="150" y="160">${pct}%</text></svg>`;
      }

      const bInizia = $('.tn-inizia'), bFatto = $('.tn-fatto');
      const onInizia = e => { e.preventDefault(); inizia(); };
      const onFatto = e => { e.preventDefault(); fatto(); };
      bInizia.addEventListener('click', onInizia);
      bFatto.addEventListener('click', onFatto);
      root.addEventListener('pointerdown', giu);
      root.addEventListener('pointermove', muovi);
      root.addEventListener('pointerup', su);
      root.addEventListener('pointercancel', su);
      root.addEventListener('keydown', tasto);

      return {
        aiuto() {},
        foto,
        via() {
          timers.forEach(clearTimeout); timers.length = 0;
          cancelAnimationFrame(raf); raf = 0;
          bInizia.removeEventListener('click', onInizia);
          bFatto.removeEventListener('click', onFatto);
          root.removeEventListener('pointerdown', giu);
          root.removeEventListener('pointermove', muovi);
          root.removeEventListener('pointerup', su);
          root.removeEventListener('pointercancel', su);
          root.removeEventListener('keydown', tasto);
          const a = document.activeElement;
          if (a && root.contains && root.contains(a) && a.blur) a.blur();
        },
      };
    },
  };
})();
