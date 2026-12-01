// Specchio: metà disegno a sinistra dell'asse, col dito disegni l'altra metà a destra.
// Il punteggio dice quanto la tua metà somiglia allo specchio di quella data.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const NS = 'http://www.w3.org/2000/svg';
  const FINALE = 2500;       // durata dello spettacolo finale (ms)
  const SCALA = 0.78;        // nel finale il disegno si rimpicciolisce per far posto al numero

  const r1 = v => Math.round(v * 10) / 10;
  const virgola = (v, d) => v.toFixed(d == null ? 1 : d).replace('.', ',');
  // «il vaso» → «del vaso», «la coppa» → «della coppa», «l’aereo» → «dell’aereo»
  const del = s => s.replace(/^il /, 'del ').replace(/^lo /, 'dello ').replace(/^la /, 'della ').replace(/^l’/, 'dell’');
  const senza = s => s.replace(/^(il |lo |la |l’)/, '');
  // l'articolo davanti a un numero: «l’88%», «il 90%»
  const elide = n => n === 1 || n === 8 || n === 11 || (n >= 80 && n <= 89);

  // Sotto: il disegno intero colorato e la metà giusta, larga, nel colore del gioco.
  function sotto(S, P) {
    let s = '<g class="sp-colore">';
    if (P.sagoma) s += `<path class="sp-sagoma" d="${S.tracciato(P.sagoma, true)}"/>`;
    P.pezzi.forEach(p => { s += `<path class="sp-pezzo" d="${S.tracciato(p, true)}"/>`; });
    s += '</g><g class="sp-giusta">';
    P.giusta.forEach(t => { s += `<path pathLength="1" d="${S.tracciato(t.punti, t.chiuso)}"/>`; });
    return s + '</g>';
  }
  // Sopra: la metà data e la tua. Nel finale e nella tessera stanno sopra al colore.
  function sopra(S, P, tratti) {
    let s = '<g class="sp-data">';
    P.meta.forEach(t => { s += `<path d="${S.tracciato(t.punti, t.chiuso)}"/>`; });
    s += '</g><g class="sp-miei">';
    tratti.forEach(t => { s += `<path d="${S.tracciato(t.length > 1 ? t : [t[0], [t[0][0] + 0.1, t[0][1]]], false)}"/>`; });
    return s + '</g>';
  }

  window.Giochi.specchio = {
    tipo: 'sfida',
    chip: 'Disegna l’altra metà allo specchio',
    mount(box, P, ctx, extra) {
      const S = window.Specchio;
      const W = P.L, H = P.A, X = P.asse;
      const timers = [];
      let raf = 0;
      const dopo = (ms, f) => { const t = setTimeout(f, ms); timers.push(t); return t; };

      // ---------- la tavola ----------
      const fondo = `M${X} 0H${W - 20}A20 20 0 0 1 ${W} 20V${H - 20}A20 20 0 0 1 ${W - 20} ${H}H${X}Z`;
      let data = '';
      P.meta.forEach((t, i) => { data += `<path pathLength="1" style="animation-delay:${i * 120}ms" d="${S.tracciato(t.punti, t.chiuso)}"/>`; });
      box.innerHTML =
        `<svg class="specchio" viewBox="0 0 ${W} ${H}" role="img" aria-label="Specchio: disegna l’altra metà ${del(P.nome)}">` +
        `<path class="sp-fondo" d="${fondo}"/>` +
        `<g class="sp-tutto"><g class="sp-fine"></g>` +
        `<line class="sp-asse" x1="${X}" y1="6" x2="${X}" y2="${H - 6}"/>` +
        `<g class="sp-data sp-attesa">${data}</g>` +
        `<g class="sp-miei"></g></g>` +
        `<circle class="sp-dito" r="16" cx="-50" cy="-50"/>` +
        `<text class="sp-voto" x="${W / 2}" y="${H - 12}"></text>` +
        `</svg>` +
        `<div class="sp-pronto"><span class="sp-sotto">Copia allo specchio</span><button type="button" class="sp-inizia">Inizia</button></div>`;
      const svg = box.querySelector('.specchio');
      const tutto = svg.querySelector('.sp-tutto');
      const fine = svg.querySelector('.sp-fine');
      const dataG = svg.querySelector('.sp-data');
      const miei = svg.querySelector('.sp-miei');
      const dito = svg.querySelector('.sp-dito');
      const voto = svg.querySelector('.sp-voto');
      const pronto = box.querySelector('.sp-pronto');
      const inizia = box.querySelector('.sp-inizia');
      let fatto = null;

      // ---------- stato ----------
      let attivo = false, finito = false, t0 = 0;
      const tratti = [];
      let cur = null;           // { id, punti, el, d }

      function daPx(e) {
        const r = svg.getBoundingClientRect();
        const x = (e.clientX - r.left) * W / (r.width || W), y = (e.clientY - r.top) * H / (r.height || H);
        return [r1(Math.max(-6, Math.min(W + 6, x))), r1(Math.max(-6, Math.min(H + 6, y)))];
      }

      function parti() {
        if (attivo || finito) return;
        attivo = true;
        t0 = performance.now();
        pronto.classList.add('via');
        dataG.classList.remove('sp-attesa');
        dataG.classList.add('traccia');
        ctx.inizia();
        ctx.tocco();
        extra.innerHTML = '<button type="button" class="sp-fatto" disabled>Fatto</button>';
        fatto = extra.querySelector('.sp-fatto');
        fatto.disabled = true;
        fatto.addEventListener('click', chiudi);
      }
      inizia.addEventListener('click', parti);

      // ---------- il disegno col dito ----------
      function giu(e) {
        if (!attivo || finito) return;
        if (cur) {
          // un dito già giù: se è lo stesso non conta; se è un altro, chiudo il tratto rimasto aperto
          if (e.pointerId === cur.id) return;
          tratti.push(cur.punti);
          cur = null;
        }
        if (e.target === inizia) return;
        e.preventDefault();
        const p = daPx(e);
        const el = document.createElementNS(NS, 'path');
        miei.appendChild(el);
        cur = { id: e.pointerId, punti: [p], el, d: 'M' + p[0] + ' ' + p[1] };
        el.setAttribute('d', cur.d + 'L' + (p[0] + 0.1) + ' ' + p[1]);
        try { box.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        dito.setAttribute('cx', p[0]); dito.setAttribute('cy', p[1]);
        dito.classList.remove('su'); void dito.getBoundingClientRect(); dito.classList.add('su');
        ctx.tocco();
        if (fatto && fatto.disabled) { fatto.disabled = false; fatto.classList.add('pronto'); }
      }
      function aggiungi(e) {
        const p = daPx(e), q = cur.punti[cur.punti.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.2) return;
        cur.punti.push(p);
        cur.d += 'L' + p[0] + ' ' + p[1];
      }
      function muovi(e) {
        if (!cur || e.pointerId !== cur.id) return;
        const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
        if (ev && ev.length) ev.forEach(aggiungi); else aggiungi(e);
        cur.el.setAttribute('d', cur.punti.length > 1 ? cur.d : cur.d + 'L' + (cur.punti[0][0] + 0.1) + ' ' + cur.punti[0][1]);
      }
      function su(e) {
        if (!cur || e.pointerId !== cur.id) return;
        if (e.type === 'pointerup') aggiungi(e);
        tratti.push(cur.punti);
        cur = null;
      }
      box.addEventListener('pointerdown', giu);
      box.addEventListener('pointermove', muovi);
      box.addEventListener('pointerup', su);
      box.addEventListener('pointercancel', su);

      // ---------- Fatto: il finale ----------
      function chiudi() {
        if (cur) { tratti.push(cur.punti); cur = null; }
        if (finito || !tratti.length) return;
        finito = true;
        const secondi = (performance.now() - t0) / 1000;
        const p = S.punteggio(tratti, P);
        const v = p.voto;
        const oro = v >= P.oro;
        fatto.disabled = true;
        fatto.classList.add('via');
        ctx.bene();
        const sv = virgola(v) + '%';
        const titolo = v >= 95 ? 'Specchio perfetto!' : oro ? 'Gemelli!' : v >= P.oro - 10 ? 'Quasi uguale!' : v >= 50 ? 'Un po’ storto!' : 'Specchio rotto!';
        const art = elide(P.oro) ? 'l’' : 'il ';
        ctx.vinto({
          titolo,
          dettaglio: 'L’altra metà ' + del(P.nome) + ' in ' + virgola(secondi) + ' secondi.',
          oro: 'punti',
          punti: {
            v: sv,
            l: 'somiglianza',
            riga: sv + ' di somiglianza (' + senza(P.nome) + ')',
            oro,
            notaOro: (elide(P.oro) ? 'Dall’' : 'Dal ') + P.oro + '% in su: tessera d’oro.',
            nota: 'Con ' + art + P.oro + '% o più sarebbe stata d’oro.',
            v2: { v: virgola(secondi) + ' s', l: 'per disegnarla' },
          },
        }, FINALE);
        // il disegno intero sotto la tua metà: prima la metà giusta che si traccia, poi il colore
        fine.innerHTML = sotto(S, P);
        svg.classList.add('finale');
        [0, 1, 2].forEach(i => dopo(120 + i * 220, () => ctx.nota(2 + 2 * i)));
        dopo(780, () => svg.classList.add('colora'));
        dopo(1050, () => {
          svg.classList.add('stringi');
          const inizio = performance.now(), dur = 900;
          const passo = now => {
            const u = Math.min(1, (now - inizio) / dur), e = 1 - Math.pow(1 - u, 3);
            voto.textContent = virgola(v * e) + '%';
            ctx.pill(virgola(v * e) + '%');
            raf = u < 1 ? requestAnimationFrame(passo) : 0;
          };
          raf = requestAnimationFrame(passo);
        });
      }

      return {
        aiuto() {},
        foto() {
          if (!finito) return svg.outerHTML;
          const k = SCALA, ox = (1 - k) * W / 2, oy = (1 - k) * 6;
          return `<svg class="specchio foto finale colora" viewBox="0 0 ${W} ${H}" role="img" aria-label="Specchio: ${senza(P.nome)}">` +
            `<g transform="translate(${r1(ox)} ${r1(oy)}) scale(${k})">${sotto(S, P)}${sopra(S, P, tratti)}</g>` +
            `<text class="sp-voto" x="${W / 2}" y="${H - 12}">${virgola(S.punteggio(tratti, P).voto)}%</text></svg>`;
        },
        via() {
          timers.forEach(clearTimeout);
          cancelAnimationFrame(raf);
          inizia.removeEventListener('click', parti);
          if (fatto) fatto.removeEventListener('click', chiudi);
          box.removeEventListener('pointerdown', giu);
          box.removeEventListener('pointermove', muovi);
          box.removeEventListener('pointerup', su);
          box.removeEventListener('pointercancel', su);
          cur = null;
        },
      };
    },
  };
})();
