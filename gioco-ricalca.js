// Ricalca: appoggia il dito sul pallino e segui la pista fino in fondo senza staccare.
// La scia è piena dove sei preciso e più chiara dove sbagli. Finale: un'onda di luce corre lungo
// la scia dalla partenza all'arrivo mentre la precisione sale contando con note sempre più alte.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const VB = 108, O = -4;
  const NS = 'http://www.w3.org/2000/svg';
  const f1 = v => Math.round(v * 10) / 10;
  const sec = ms => (ms / 1000).toFixed(1).replace('.', ',');
  const pad = n => String(n).padStart(2, '0');
  // «dal 90%», «dall’88%»; «il 90%», «l’88%»
  const elide = n => /^(8|11)/.test(String(n));
  const dal = n => (elide(n) ? 'Dall’' : 'Dal ') + n + '%';
  const il = n => (elide(n) ? 'l’' : 'il ') + n + '%';
  // vicinanza 0–1 di un pezzo di scia: piena entro 1,5 unità dal percorso, chiara oltre le 5
  const vicino = d => Math.max(0, Math.min(1, (5 - d) / 3.5));
  // colore della scia: pieno dove sei preciso, un terzo dove sbagli (colore pieno, non trasparenza)
  const tono = c => Math.round(30 + 70 * c);
  const dScia = pts => 'M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L');

  window.Giochi.ricalca = {
    tipo: 'sfida',
    chip: 'Segui la pista senza staccare',
    mount(box, P, ctx) {
      const R = window.Ricalca;
      let fase = 'pronto';
      const timers = [];
      let raf = 0, t0 = 0, tFine = 0, finito = false, idDito = null, motivo = '';
      let I = null;                 // l'inseguitore del motore
      const traccia = [];           // tutte le posizioni del dito, per la valutazione finale
      const scia = [];              // pezzi di scia: { pts, c }
      let pezzo = null, pathPezzo = null, decina = 0, res = null;
      const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };

      const [sx, sy] = P.inizio, [ex, ey] = P.fine;
      box.innerHTML = `
        <div class="ricalca" data-fase="pronto">
          <div class="rc-tela-box">
            <svg class="rc-tela" viewBox="${O} ${O} ${VB} ${VB}" role="img" aria-label="La pista da ricalcare">
              <path class="rc-pista" d="${P.d}" style="stroke-width:${P.pista}"/>
              <path class="rc-fatta" d="${P.d}" style="stroke-width:${P.pista};stroke-dasharray:${P.lung + 2};stroke-dashoffset:${P.lung + 2}"/>
              <path class="rc-linea" d="${P.d}"/>
              <circle class="rc-arrivo" cx="${ex}" cy="${ey}" r="3.6"/>
              <g class="rc-scia"></g>
              <circle class="rc-alone" cx="${sx}" cy="${sy}" r="4.4"/>
              <circle class="rc-partenza" cx="${sx}" cy="${sy}" r="4.4"/>
            </svg>
            <button type="button" class="rc-btn rc-inizia">Inizia</button>
          </div>
          <div class="rc-sotto">
            <p class="rc-aiuto">Hai ${Math.round(P.tempo / 1000)} secondi. Se stacchi il dito, finisce.</p>
            <div class="rc-stato"><span class="rc-eti">Tempo</span><span class="rc-barra"><i></i></span></div>
            <div class="rc-live"><b>–</b><span class="rc-eti">precisione</span></div>
            <div class="rc-esito" aria-live="polite"><b>0%</b><span class="rc-eti">precisione</span></div>
          </div>
        </div>`;
      const root = box.firstElementChild;
      const svg = root.querySelector('.rc-tela');
      const fatta = root.querySelector('.rc-fatta');
      const gScia = root.querySelector('.rc-scia');
      const partenza = root.querySelector('.rc-partenza');
      const bInizia = root.querySelector('.rc-inizia');
      const aiuto = root.querySelector('.rc-aiuto');
      const barra = root.querySelector('.rc-barra i');
      const live = root.querySelector('.rc-live b');
      const numero = root.querySelector('.rc-esito b');
      const metti = f => { fase = f; root.dataset.fase = f; };

      // ---------- prima di partire ----------
      function inizia() {
        if (fase !== 'pronto') return;
        ctx.tocco();
        metti('attesa');
        aiuto.textContent = 'Appoggia il dito sul pallino.';
      }
      function punto(e) {
        const r = svg.getBoundingClientRect();
        return [O + (e.clientX - r.left) / r.width * VB, O + (e.clientY - r.top) / r.height * VB];
      }
      // il pallino si tocca anche un po' fuori: almeno 24 px di raggio sullo schermo
      function sulPallino(e, p) {
        if (R.suPartenza(P, p[0], p[1])) return true;
        const r = svg.getBoundingClientRect(), k = r.width / VB;
        return Math.hypot(p[0] - sx, p[1] - sy) * k <= 24;
      }

      // ---------- il tentativo ----------
      function giu(e) {
        if (idDito !== null) return;
        if (fase === 'pronto') return;
        if (fase !== 'attesa') return;
        e.preventDefault();
        const p = punto(e);
        if (!sulPallino(e, p)) {
          ctx.tocco();
          partenza.classList.remove('rc-chiama'); void partenza.getBoundingClientRect(); partenza.classList.add('rc-chiama');
          return;
        }
        idDito = e.pointerId;
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* va bene lo stesso */ }
        ctx.inizia(); ctx.tocco();
        metti('traccia');
        I = R.inseguitore(P);
        // si parte esattamente dal pallino: il primo punto è quello toccato
        aggiungi(p);
        t0 = performance.now();
        barra.style.transition = 'none'; barra.style.transform = 'scaleX(1)';
        void barra.getBoundingClientRect();
        barra.style.transition = `transform ${P.tempo}ms linear`; barra.style.transform = 'scaleX(0)';
        later(() => fine('tempo'), P.tempo);
        raf = requestAnimationFrame(orologio);
      }
      function aggiungi(p) {
        traccia.push(p);
        const s = I.passo(p[0], p[1]);
        if (!pezzo) {
          pezzo = { pts: [p], somma: s.d, n: 1 };
          pathPezzo = document.createElementNS(NS, 'path');
          pathPezzo.setAttribute('class', 'rc-pz');
          gScia.appendChild(pathPezzo);
        } else { pezzo.pts.push(p); pezzo.somma += s.d; pezzo.n++; }
        const c = vicino(pezzo.somma / pezzo.n);
        pathPezzo.setAttribute('d', dScia(pezzo.pts.length > 1 ? pezzo.pts : [p, p]));
        pathPezzo.style.setProperty('--p', tono(c) + '%');
        if (pezzo.pts.length >= 4) {
          scia.push({ pts: pezzo.pts, c });
          pezzo = { pts: [p], somma: s.d, n: 1 };
          pathPezzo = document.createElementNS(NS, 'path');
          pathPezzo.setAttribute('class', 'rc-pz');
          gScia.appendChild(pathPezzo);
        }
        // la pista percorsa si colora, e ogni decimo di strada suona una nota più alta
        fatta.style.strokeDashoffset = (P.lung + 2) * (1 - s.prog);
        const dd = Math.floor(s.prog * 10);
        if (dd > decina && dd < 10) { decina = dd; ctx.nota(dd); }
        if (s.finito) fine('arrivo');
      }
      function muovi(e) {
        if (e.pointerId !== idDito || fase !== 'traccia') return;
        const lista = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
        for (const ev of (lista && lista.length ? lista : [e])) {
          if (fase !== 'traccia') break;
          const p = punto(ev), q = traccia[traccia.length - 1];
          if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.35) continue;
          aggiungi(p);
        }
      }
      function su(e) {
        if (e.pointerId !== idDito) return;
        idDito = null;
        if (fase === 'traccia') fine('staccato');
      }
      function orologio() {
        if (fase !== 'traccia') return;
        const resta = Math.max(0, P.tempo - (performance.now() - t0));
        ctx.pill('0:' + pad(Math.ceil(resta / 1000)));
        const st = I.stato();
        if (st.campioni) live.textContent = Math.round(R.precisione(st.dMedia, P.level)) + '%';
        root.classList.toggle('rc-poco', resta < 3000);
        raf = requestAnimationFrame(orologio);
      }

      // ---------- il finale ----------
      function fine(perche) {
        if (finito || fase !== 'traccia') return;
        finito = true; motivo = perche;
        tFine = performance.now() - t0;
        cancelAnimationFrame(raf); raf = 0;
        if (idDito !== null) { try { svg.releasePointerCapture(idDito); } catch (err) { /* già rilasciato */ } idDito = null; }
        if (pezzo && pezzo.pts.length > 1) scia.push({ pts: pezzo.pts, c: vicino(pezzo.somma / pezzo.n) });
        pezzo = null;
        metti('fine');
        root.classList.remove('rc-poco');
        res = R.valuta(traccia, P);
        const perc = res.perc, oro = perc >= P.oro;
        ctx.pill('0%');
        if (perche === 'arrivo') { root.classList.add('rc-arrivato'); ctx.bene(); }

        // un'onda di luce corre lungo la scia, dalla partenza al punto dove sei arrivato
        const els = [...gScia.children];
        const T0 = 250, TC = 1100;
        els.forEach((el, i) => later(() => el.classList.add('on'), T0 + TC * i / Math.max(1, els.length)));

        // la percentuale sale contando, con note che salgono
        const TN = 1400, n0 = performance.now() + T0;
        let mostrato = -1, nota = 0;
        function conta() {
          const t = Math.min(1, Math.max(0, (performance.now() - n0) / TN));
          const v = Math.round(perc * (1 - Math.pow(1 - t, 3)));
          if (v !== mostrato) {
            mostrato = v;
            numero.textContent = v + '%';
            ctx.pill(v + '%');
            const dd = Math.floor(v / 10);
            if (dd > nota) { nota = dd; ctx.nota(dd); }
          }
          if (t < 1) raf = requestAnimationFrame(conta);
          else { raf = 0; root.classList.add('rc-fine'); if (oro) root.classList.add('rc-oro'); }
        }
        raf = requestAnimationFrame(conta);
        ctx.vinto(info(perc, oro), T0 + TN + 700);
      }

      function info(perc, oro) {
        const quanto = Math.round(res.fatto * 100);
        let titolo, dettaglio, riga, v2;
        if (motivo === 'arrivo') {
          titolo = perc >= 96 ? 'Millimetrico!' : oro ? 'Mano ferma!' : perc >= 80 ? 'Bel tratto!' : perc >= 60 ? 'Arrivato!' : 'Arrivato, a zig zag!';
          dettaglio = 'Hai ricalcato ' + P.nome + ' in ' + sec(tFine) + ' secondi' + (quanto < 98 ? ', saltando qualche pezzo.' : '.');
          riga = perc + '% di precisione in ' + sec(tFine) + ' s';
          v2 = { v: sec(tFine) + ' s', l: 'per arrivare' };
        } else {
          titolo = motivo === 'tempo' ? 'Tempo scaduto!' : 'Hai staccato!';
          dettaglio = 'Sei arrivato al ' + quanto + '% della pista, con ' + il(Math.round(res.prec)) + ' di precisione.';
          riga = perc + '% · ' + (motivo === 'tempo' ? 'tempo scaduto' : 'staccato') + ' al ' + quanto + '%';
          v2 = { v: quanto + '%', l: 'della pista' };
        }
        return {
          titolo, dettaglio, oro: 'punti',
          punti: {
            v: perc + '%', l: 'precisione', riga, oro,
            notaOro: dal(P.oro) + ' in su: tessera d’oro.',
            nota: 'Con ' + il(P.oro) + ' o più sarebbe stata d’oro.',
            v2,
          },
        };
      }

      // La tessera: la pista tenue, la scia colorata e la percentuale.
      function foto() {
        const perc = res ? res.perc : 0;
        let s = `<svg viewBox="-6 -6 112 128" role="img" aria-label="Ricalca: ${perc}% di precisione">`;
        s += `<path d="${P.d}" style="fill:none;stroke:var(--tinta,var(--line,#DFE4EE));stroke-width:${P.pista};stroke-linecap:round;stroke-linejoin:round"/>`;
        s += `<circle cx="${ex}" cy="${ey}" r="3.6" style="fill:${motivo === 'arrivo' ? 'var(--g,#8A5CF6)' : 'none'};stroke:var(--g,#8A5CF6);stroke-width:1.6"/>`;
        s += `<g style="fill:none;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round">`;
        for (const c of scia) s += `<path d="${dScia(c.pts)}" style="stroke:color-mix(in srgb,var(--g,#8A5CF6) ${tono(c.c)}%,var(--card,#fff))"/>`;
        s += '</g>';
        s += `<circle cx="${sx}" cy="${sy}" r="4.4" style="fill:var(--g,#8A5CF6)"/>`;
        s += `<text x="50" y="112" text-anchor="middle" style="font-family:var(--ft,var(--fh,system-ui));font-weight:700;font-size:15px;fill:var(--ink,#1D2433)">${perc}%</text>`;
        const sotto = motivo === 'arrivo' ? 'IN ' + sec(tFine) + ' S' : 'AL ' + Math.round((res ? res.fatto : 0) * 100) + '% DELLA PISTA';
        s += `<text x="50" y="121" text-anchor="middle" style="font-family:var(--fb,system-ui);font-weight:600;font-size:5px;letter-spacing:.14em;fill:var(--muted,#5E6678)">${sotto}</text>`;
        return s + '</svg>';
      }

      bInizia.addEventListener('click', inizia);
      svg.addEventListener('pointerdown', giu);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', su);
      svg.addEventListener('pointercancel', su);

      return {
        aiuto() {},
        foto,
        via() {
          timers.forEach(clearTimeout);
          cancelAnimationFrame(raf);
          bInizia.removeEventListener('click', inizia);
          svg.removeEventListener('pointerdown', giu);
          svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', su);
          svg.removeEventListener('pointercancel', su);
          if (idDito !== null) { try { svg.releasePointerCapture(idDito); } catch (err) { /* già rilasciato */ } }
        },
      };
    },
  };
})();
