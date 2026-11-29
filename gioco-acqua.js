// Acqua: tocca un tubo per ruotarlo; l'acqua parte dalla sorgente e deve arrivare a ogni vaso.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  window.Giochi.acqua = {
    chip: 'Tocca un tubo per ruotarlo',
    mount(box, P, ctx) {
      const A = window.Acqua;
      const n = P.n, C = 100, G = 8, L = n * C + (n - 1) * G;
      const src = P.source.i * n + P.source.j;
      const vasi = new Set(P.pots);
      const masks = P.start.slice();
      const ang = new Array(n * n).fill(0), tgt = new Array(n * n).fill(0), vel = new Array(n * n).fill(0);
      let bloccato = false, raf = 0, vasiBagnati = 0;

      // mosse minime per arrivare alla soluzione generata (tocchi in senso orario)
      const minimo = (m, s) => { for (let k = 0; k < 4; k++) if (A.rotateBy(m, k) === s) return k; return 0; };
      const par = P.start.reduce((t, m, i) => t + minimo(m, P.solved[i]), 0);

      const E = G / 2 + 1;
      const tubo = m => (m & 1 ? `M50 50L50 ${-E}` : '') + (m & 2 ? `M50 50L${100 + E} 50` : '') + (m & 4 ? `M50 50L50 ${100 + E}` : '') + (m & 8 ? `M50 50L${-E} 50` : '');
      const petali = (r, cls) => {
        let s = '';
        for (let k = 0; k < 5; k++) {
          const a = (-90 + k * 72) * Math.PI / 180;
          s += `<circle class="${cls}" cx="${(50 + 17 * Math.cos(a)).toFixed(1)}" cy="${(50 + 17 * Math.sin(a)).toFixed(1)}" r="${r}"/>`;
        }
        return s;
      };
      const vaso = `<g class="vaso"><circle class="bud-o" cx="50" cy="50" r="23.5"/><circle class="bud" cx="50" cy="50" r="20"/><circle class="budc" cx="50" cy="48" r="7"/></g>` +
        `<g class="fiore"><circle cx="50" cy="50" r="33" fill="none"/>${petali(16, 'pet-o')}${petali(13, 'pet')}<circle class="petc" cx="50" cy="50" r="10"/></g>`;

      let h = `<svg class="acqua" viewBox="-8 -8 ${L + 16} ${L + 16}" role="img" aria-label="Tavola di Acqua, ${n} per ${n}">` +
        '<defs><filter id="ac-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter></defs>';
      for (let i = 0; i < n * n; i++) {
        const x = (i % n) * (C + G), y = ((i / n) | 0) * (C + G), d = tubo(P.start[i]);
        h += `<g class="cel" data-i="${i}" transform="translate(${x} ${y})"><g class="tg"><rect x="-7" y="-7" width="114" height="114" fill="none"/>` +
          `<rect class="t-ombra" y="5" width="100" height="100" rx="16"/><rect class="t" width="100" height="100" rx="16"/>` +
          `<g class="pz" transform="rotate(0 50 50)"><path class="pg" d="${d}"/><path class="po" d="${d}"/><path class="pp" d="${d}"/><path class="ps" d="${d}"/></g>` +
          (i === src ? '<circle class="src-o" cx="50" cy="50" r="36"/><circle class="src" cx="50" cy="50" r="32"/><circle class="src-r" cx="50" cy="50" r="17"/>' : '') +
          (vasi.has(i) ? vaso : '') +
          `<rect class="hit" width="100" height="100" rx="16"/></g></g>`;
      }
      box.innerHTML = h + '</svg>';
      const svg = box.firstElementChild;
      const cel = [...svg.querySelectorAll('.cel')];
      const pz = cel.map(c => c.querySelector('.pz'));

      // rotazione con una piccola molla
      function anima() {
        let muove = false;
        for (let i = 0; i < n * n; i++) {
          if (ang[i] === tgt[i] && vel[i] === 0) continue;
          vel[i] = (vel[i] + (tgt[i] - ang[i]) * 0.3) * 0.58;
          ang[i] += vel[i];
          if (Math.abs(tgt[i] - ang[i]) < 0.4 && Math.abs(vel[i]) < 0.4) { ang[i] = tgt[i]; vel[i] = 0; }
          else muove = true;
          pz[i].setAttribute('transform', `rotate(${ang[i].toFixed(2)} 50 50)`);
        }
        raf = muove ? requestAnimationFrame(anima) : 0;
      }
      const spingi = () => { if (!raf) raf = requestAnimationFrame(anima); };

      function acqua() {
        const on = new Uint8Array(n * n);
        A.reach(masks, n, src).forEach(c => { on[c] = 1; });
        let b = 0;
        for (let i = 0; i < n * n; i++) {
          cel[i].classList.toggle('wet', !!on[i]);
          if (on[i] && vasi.has(i)) b++;
        }
        const prima = vasiBagnati; vasiBagnati = b;
        ctx.avanz(b, P.pots.length, 'Vasi fioriti');
        return b > prima;
      }

      function ruota(i, k) {
        masks[i] = A.rotateBy(masks[i], k);
        tgt[i] += 90 * k;
        spingi();
      }

      function tocco(e) {
        if (bloccato) return;
        const c = e.target.closest('.cel'); if (!c) return;
        e.preventDefault();
        ruota(+c.dataset.i, 1);
        const buona = acqua();
        ctx.mossa(buona);
        if (A.isSolved(masks, n, src)) vinci();
      }
      svg.addEventListener('pointerdown', tocco);

      function vinci() {
        bloccato = true;
        const D = A.depths(masks, n, src);
        const max = Math.max(...D);
        const passo = Math.max(45, Math.min(80, 900 / (max + 1)));
        for (let i = 0; i < n * n; i++) setTimeout(() => cel[i].classList.add('onda'), 120 + D[i] * passo);
        for (let d = 0; d <= max; d += 2) setTimeout(() => ctx.nota(3 + d / 2), 120 + d * passo);
        const durata = 120 + max * passo + 900;
        ctx.vinto({ titolo: 'Fiorito!', dettaglio: P.pots.length + ' vasi fioriti su una tavola ' + n + '×' + n + '.', par, oro: 'mosse' }, durata);
      }

      function aiuto() {
        if (bloccato) return;
        // il pezzo sbagliato più vicino alla sorgente, nella soluzione generata
        const D = A.depths(P.solved, n, src);
        let best = -1;
        for (let i = 0; i < n * n; i++) if (masks[i] !== P.solved[i] && (best < 0 || D[i] < D[best])) best = i;
        if (best < 0) return;
        ruota(best, minimo(masks[best], P.solved[best]));
        cel[best].classList.remove('aiutata'); void cel[best].getBoundingClientRect(); cel[best].classList.add('aiutata');
        ctx.aiuto();
        acqua();
        if (A.isSolved(masks, n, src)) vinci();
      }

      acqua();
      return {
        aiuto,
        foto() { return svg.outerHTML; },
        via() { cancelAnimationFrame(raf); svg.removeEventListener('pointerdown', tocco); },
      };
    },
  };
})();
