// Nodi: trascina i pallini finché nessun filo ne incrocia un altro; alla fine il groviglio diventa una figura.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};
  const ART = { mandala: 'un', ruota: 'una', ragnatela: 'una', stella: 'una', reticolo: 'un', esagono: 'un', grande: 'un' };

  window.Giochi.nodi = {
    chip: 'Trascina un pallino',
    mount(box, P, ctx) {
      const N = window.Nodi, V = 1000;
      const pos = P.start.map(p => ({ x: p.x, y: p.y }));
      const E = P.edges;
      let bloccato = false, drag = null, raf = 0, anim = 0;

      let h = `<svg class="nodi" viewBox="0 0 ${V} ${V}" role="img" aria-label="Groviglio di ${P.nodes} nodi">`;
      h += '<g class="fili-o">' + E.map(() => '<line class="fo"/>').join('') + '</g>';
      h += '<g class="fili">' + E.map(() => '<line class="f"/>').join('') + '</g><g class="pallini">';
      for (let i = 0; i < P.nodes; i++) {
        h += `<g class="nd" data-i="${i}"><circle class="nd-h" r="72"/><g class="k"><circle r="58" fill="none"/>` +
          '<circle class="nd-o" r="40"/><circle class="nd-e" cy="7" r="34"/><circle class="nd-b" r="34"/><circle class="nd-s" cx="-11" cy="-12" r="9"/></g></g>';
      }
      box.innerHTML = h + '</g></svg>';
      const svg = box.firstElementChild;
      const fo = [...svg.querySelectorAll('.fo')], fl = [...svg.querySelectorAll('.f')], nd = [...svg.querySelectorAll('.nd')];

      const X = v => (v * V).toFixed(1);
      function posa(i) { nd[i].setAttribute('transform', `translate(${X(pos[i].x)} ${X(pos[i].y)})`); }
      function fili() {
        E.forEach(([a, b], k) => {
          for (const l of [fo[k], fl[k]]) {
            l.setAttribute('x1', X(pos[a].x)); l.setAttribute('y1', X(pos[a].y));
            l.setAttribute('x2', X(pos[b].x)); l.setAttribute('y2', X(pos[b].y));
          }
        });
      }
      let incroci = 0;
      const inizio = N.crossings(pos, E).length;
      function conta() {
        const xs = N.crossings(pos, E);
        const bad = new Set(); xs.forEach(([i, j]) => { bad.add(i); bad.add(j); });
        fl.forEach((l, k) => l.classList.toggle('x', bad.has(k)));
        incroci = xs.length;
        const sciolti = Math.max(0, inizio - incroci);
        ctx.avanz(sciolti, inizio, 'Incroci sciolti', incroci === 0 ? 'nessuno rimasto' : (incroci === 1 ? 'ne resta 1' : 'ne restano ' + incroci));
        return xs;
      }
      for (let i = 0; i < P.nodes; i++) posa(i);
      fili(); conta();

      const punto = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
      const lim = v => Math.max(0.05, Math.min(0.95, v));
      function giu(e) {
        if (bloccato) return;
        const g = e.target.closest('.nd'); if (!g) return;
        e.preventDefault();
        const i = +g.dataset.i, p = punto(e);
        drag = { i, dx: pos[i].x - p.x, dy: pos[i].y - p.y, x0: pos[i].x, y0: pos[i].y, id: e.pointerId };
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        g.classList.add('su');
        svg.querySelector('.pallini').appendChild(g); // il pallino preso va sopra gli altri
        ctx.inizia(); ctx.tocco();
      }
      function muovi(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const p = punto(e);
        pos[drag.i] = { x: lim(p.x + drag.dx), y: lim(p.y + drag.dy) };
        posa(drag.i);
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; fili(); conta(); });
      }
      function su(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const i = drag.i, spostato = Math.hypot(pos[i].x - drag.x0, pos[i].y - drag.y0) > 0.012;
        nd[i].classList.remove('su');
        drag = null;
        if (!spostato) return;
        const prima = incroci;
        fili(); conta();
        ctx.mossa(incroci < prima);
        if (incroci === 0) vinci();
      }
      svg.addEventListener('pointerdown', giu);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', su);
      svg.addEventListener('pointercancel', su);

      function vinci() {
        bloccato = true;
        const da = pos.map(p => ({ x: p.x, y: p.y })), a = P.target, t0 = performance.now(), T = 950;
        const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        function passo(now) {
          const t = Math.min(1, (now - t0) / T), k = ease(t);
          for (let i = 0; i < P.nodes; i++) { pos[i] = { x: da[i].x + (a[i].x - da[i].x) * k, y: da[i].y + (a[i].y - da[i].y) * k }; posa(i); }
          fili();
          if (t < 1) anim = requestAnimationFrame(passo);
          else {
            fl.forEach(l => l.classList.remove('x'));
            svg.classList.add('fatto');
            const ordine = P.target.map((p, i) => i).sort((i, j) => Math.atan2(a[i].y - 0.5, a[i].x - 0.5) - Math.atan2(a[j].y - 0.5, a[j].x - 0.5));
            ordine.forEach((i, k) => setTimeout(() => { nd[i].classList.add('pop'); if (k % 2 === 0) ctx.nota(2 + k / 2); }, k * 55));
          }
        }
        anim = requestAnimationFrame(passo);
        const nome = P.figure, art = ART[nome.split(' ')[0]] || 'un';
        ctx.vinto({ titolo: 'Sciolto!', dettaglio: 'Era ' + art + ' ' + nome + '.', par: P.nodes, oro: 'mosse' }, T + P.nodes * 55 + 700);
      }

      function aiuto() {
        if (bloccato) return;
        const xs = N.crossings(pos, E);
        if (!xs.length) return;
        const quanti = new Array(P.nodes).fill(0);
        xs.forEach(([i, j]) => { for (const k of [i, j]) { quanti[E[k][0]]++; quanti[E[k][1]]++; } });
        let best = 0; quanti.forEach((q, i) => { if (q > quanti[best]) best = i; });
        nd[best].classList.remove('pulsa'); void nd[best].getBoundingClientRect(); nd[best].classList.add('pulsa');
        setTimeout(() => nd[best].classList.remove('pulsa'), 2500);
        ctx.aiuto();
      }

      return {
        aiuto,
        foto() { return svg.outerHTML; },
        via() {
          cancelAnimationFrame(raf); cancelAnimationFrame(anim);
          svg.removeEventListener('pointerdown', giu); svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', su); svg.removeEventListener('pointercancel', su);
        },
      };
    },
  };
})();
