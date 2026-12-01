// Ridisegna: guardi il contorno per pochi secondi, poi lo ridisegni a memoria con il dito.
// Finale: il contorno giusto ricompare sottile sotto il tuo tratto, il tuo tratto si colora dove è
// vicino e sbiadisce dove è lontano, la percentuale sale contando con note sempre più alte.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const VB = 108, O = -4;          // la tela: viewBox -4 -4 108 108 (il riquadro 100×100 con un margine)
  const NS = 'http://www.w3.org/2000/svg';
  const f1 = v => Math.round(v * 10) / 10;
  const sec = ms => (ms / 1000).toFixed(1).replace('.', ',');
  const pad = n => String(n).padStart(2, '0');
  // «dal 90%», «dall’85%»; «il 90%», «l’85%»
  const elide = n => /^(8|11)/.test(String(n));
  const dal = n => (elide(n) ? 'Dall’' : 'Dal ') + n + '%';
  const il = n => (elide(n) ? 'l’' : 'il ') + n + '%';
  // Nelle prove si può scegliere il soggetto: resta scelto anche dopo «Riprova».
  const scelta = { seed: null, id: null };

  // vicinanza 0–1 di un pezzo di tratto: 1 sul contorno, 0 oltre le 7 unità
  const vicino = d => Math.max(0, Math.min(1, (7 - d) / 5.5));

  // Pezzi di tratto colorati: ogni tratto è diviso in pezzetti di qualche punto, ognuno con la sua vicinanza.
  function pezzi(tratti, dist) {
    const out = [];
    tratti.forEach((t, i) => {
      if (t.length === 1) { out.push({ pts: [t[0], t[0]], c: vicino(dist[i][0]) }); return; }
      for (let a = 0; a < t.length - 1; a += 3) {
        const b = Math.min(t.length - 1, a + 3);
        let s = 0;
        for (let k = a; k <= b; k++) s += dist[i][k];
        out.push({ pts: t.slice(a, b + 1), c: vicino(s / (b - a + 1)) });
      }
    });
    return out;
  }
  // quanto colore del gioco ha un pezzo (il resto è il fondo): pieno sul contorno, un quarto lontano.
  // Colore pieno e non trasparenza, così dove i pezzi si toccano non nascono puntini più scuri.
  const tono = c => Math.round(25 + 75 * c);
  const dPezzo = pts => 'M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L');

  window.Giochi.ridisegna = {
    tipo: 'sfida',
    chip: 'Guarda, poi ridisegnalo a memoria',
    mount(box, P, ctx, extra) {
      const R = window.Ridisegna;
      let sog = P.soggetto;
      if (ctx.prove && scelta.seed === P.seed && scelta.id) sog = R.soggetto(scelta.id);
      let fase = 'pronto';
      const timers = [];
      let raf = 0, t0 = 0, durata = 0, finito = false;
      const tratti = [];
      let attivo = null, idDito = null, pathAttivo = null;
      let res = null, dist = null, chunks = null, tDisegno = 0, tInizioDisegno = 0;
      const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };

      box.innerHTML = `
        <div class="ridisegna" data-fase="pronto">
          <div class="rd-tela-box">
            <svg class="rd-tela" viewBox="${O} ${O} ${VB} ${VB}" role="img" aria-label="La tavola da disegno">
              <path class="rd-giusto" d="${sog.d}"/>
              <g class="rd-tratti"></g>
              <g class="rd-punte"></g>
            </svg>
            <button type="button" class="rd-btn rd-inizia">Inizia</button>
          </div>
          <div class="rd-sotto">
            <p class="rd-aiuto">Lo vedi per ${sec(P.vista)} secondi, poi tocca a te.</p>
            <div class="rd-stato"><span class="rd-eti">Guarda</span><span class="rd-barra"><i></i></span></div>
            <button type="button" class="rd-btn secondario rd-fatto">Fatto</button>
            <div class="rd-esito" aria-live="polite"><b>0%</b><span class="rd-eti">somiglianza</span></div>
          </div>
        </div>`;
      const root = box.firstElementChild;
      const svg = root.querySelector('.rd-tela');
      const giusto = root.querySelector('.rd-giusto');
      const gTratti = root.querySelector('.rd-tratti');
      const gPunte = root.querySelector('.rd-punte');
      const bInizia = root.querySelector('.rd-inizia');
      const bFatto = root.querySelector('.rd-fatto');
      const eti = root.querySelector('.rd-stato .rd-eti');
      const barra = root.querySelector('.rd-barra i');
      const numero = root.querySelector('.rd-esito b');

      const metti = f => { fase = f; root.dataset.fase = f; };

      // ---------- prove: scelta del soggetto ----------
      function sceltaLab() {
        if (!ctx.prove || !extra) return;
        const ids = R.LIBRERIA.map(s => s.id);
        extra.innerHTML = `<div class="rd-scelta"><button type="button" class="rd-frec" data-k="-1" aria-label="Disegno precedente">‹</button><span></span><button type="button" class="rd-frec" data-k="1" aria-label="Disegno successivo">›</button></div>`;
        const testo = extra.querySelector('.rd-scelta span');
        const scrivi = () => { testo.textContent = sog.nome + ' · ' + (ids.indexOf(sog.id) + 1) + ' di ' + ids.length + (sog.id === P.soggetto.id ? ' · del giorno' : ''); };
        extra.querySelector('.rd-scelta').addEventListener('click', e => {
          const b = e.target.closest('button'); if (!b || fase !== 'pronto') return;
          const i = (ids.indexOf(sog.id) + Number(b.dataset.k) + ids.length) % ids.length;
          sog = R.soggetto(ids[i]);
          scelta.seed = P.seed; scelta.id = sog.id;
          giusto.setAttribute('d', sog.d);
          ctx.tocco(); scrivi();
        });
        scrivi();
      }
      sceltaLab();

      // ---------- tempo: barra e pillola ----------
      function barraDa(ms) {
        barra.style.transition = 'none';
        barra.style.transform = 'scaleX(1)';
        void barra.getBoundingClientRect();
        barra.style.transition = `transform ${ms}ms linear`;
        barra.style.transform = 'scaleX(0)';
      }
      let ultimoSecondo = -1;
      function orologio() {
        const resta = Math.max(0, durata - (performance.now() - t0));
        if (fase === 'guarda') {
          ctx.pill(sec(resta));
          const s = Math.ceil(resta / 1000);
          if (s !== ultimoSecondo && s > 0) { if (ultimoSecondo !== -1) ctx.tocco(); ultimoSecondo = s; }
        } else if (fase === 'disegna') {
          const s = Math.ceil(resta / 1000);
          ctx.pill('0:' + pad(s));
          root.classList.toggle('rd-poco', resta < 3000);
        }
        raf = requestAnimationFrame(orologio);
      }

      // ---------- le fasi ----------
      function inizia() {
        if (fase !== 'pronto') return;
        ctx.inizia(); ctx.tocco();
        if (extra) extra.innerHTML = '';
        metti('guarda');
        eti.textContent = 'Guarda';
        t0 = performance.now(); durata = P.vista;
        barraDa(P.vista);
        raf = requestAnimationFrame(orologio);
        later(disegna, P.vista);
      }
      function disegna() {
        if (fase !== 'guarda') return;
        metti('disegna');
        ctx.nota(6);
        eti.textContent = 'Disegna';
        t0 = performance.now(); durata = P.disegno; tInizioDisegno = t0;
        barraDa(P.disegno);
        later(() => fine(), P.disegno);
      }

      // ---------- il disegno ----------
      function punto(e) {
        const r = svg.getBoundingClientRect();
        const x = O + (e.clientX - r.left) / r.width * VB, y = O + (e.clientY - r.top) / r.height * VB;
        return [Math.max(O, Math.min(O + VB, x)), Math.max(O, Math.min(O + VB, y))];
      }
      function giu(e) {
        if (fase !== 'disegna' || idDito !== null) return;
        e.preventDefault();
        idDito = e.pointerId;
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* niente cattura: va bene lo stesso */ }
        const p = punto(e);
        attivo = [p];
        tratti.push(attivo);
        pathAttivo = document.createElementNS(NS, 'path');
        pathAttivo.setAttribute('class', 'rd-mio');
        pathAttivo.setAttribute('d', `M${f1(p[0])} ${f1(p[1])}L${f1(p[0])} ${f1(p[1])}`);
        gTratti.appendChild(pathAttivo);
        // il piccolo movimento: un puntino che si apre dove appoggi il dito
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('class', 'rd-punta'); c.setAttribute('cx', f1(p[0])); c.setAttribute('cy', f1(p[1])); c.setAttribute('r', '3.2');
        gPunte.appendChild(c);
        later(() => c.remove(), 600);
        ctx.tocco();
      }
      function muovi(e) {
        if (e.pointerId !== idDito || !attivo) return;
        const lista = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
        const evs = lista && lista.length ? lista : [e];
        let cambia = false;
        for (const ev of evs) {
          const p = punto(ev), q = attivo[attivo.length - 1];
          if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.4) continue;
          attivo.push(p); cambia = true;
        }
        if (cambia) pathAttivo.setAttribute('d', 'M' + attivo.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L'));
      }
      function su(e) {
        if (e.pointerId !== idDito) return;
        idDito = null; attivo = null; pathAttivo = null;
      }

      function fatto() {
        if (fase !== 'disegna') return;
        if (!tratti.length) {
          ctx.tocco();
          bFatto.classList.remove('rd-no'); void bFatto.offsetWidth; bFatto.classList.add('rd-no');
          return;
        }
        ctx.tocco();
        fine();
      }

      // ---------- il finale ----------
      function fine() {
        if (finito || fase !== 'disegna') return;
        finito = true;
        idDito = null; attivo = null;
        tDisegno = performance.now() - tInizioDisegno;
        cancelAnimationFrame(raf); raf = 0;
        metti('fine');
        root.classList.remove('rd-poco');
        res = R.punteggio(tratti, sog, P.level);
        dist = R.distanze(tratti, sog);
        const perc = res.perc, oro = perc >= P.oro;
        ctx.pill('0%');

        // il contorno giusto si disegna sottile sotto il tuo tratto
        giusto.style.strokeDasharray = sog.lung + 1;
        giusto.style.strokeDashoffset = sog.lung + 1;
        void giusto.getBoundingClientRect();
        root.classList.add('rd-svela');
        giusto.style.strokeDashoffset = 0;

        // il tuo tratto diviso in pezzetti, che si colorano uno dopo l'altro nell'ordine in cui li hai disegnati
        chunks = pezzi(tratti, dist);
        gTratti.innerHTML = chunks.map(c => `<path class="rd-pz" style="--p:${tono(c.c)}%" d="${dPezzo(c.pts)}"/>`).join('');
        const els = [...gTratti.children];
        const T0 = 300, TC = 1200;
        els.forEach((el, i) => later(() => el.classList.add('on'), T0 + TC * i / Math.max(1, els.length)));

        // la percentuale sale contando, con note che salgono
        const TN = 1400;
        let mostrato = -1, decina = 0;
        const n0 = performance.now() + T0;
        function conta() {
          const t = Math.min(1, Math.max(0, (performance.now() - n0) / TN));
          const v = Math.round(perc * (1 - Math.pow(1 - t, 3)));
          if (v !== mostrato) {
            mostrato = v;
            numero.textContent = v + '%';
            ctx.pill(v + '%');
            const dd = Math.floor(v / 10);
            if (dd > decina) { decina = dd; ctx.nota(dd); }
          }
          if (t < 1) raf = requestAnimationFrame(conta);
          else {
            raf = 0;
            root.classList.add('rd-fine');
            if (oro) root.classList.add('rd-oro');
          }
        }
        raf = requestAnimationFrame(conta);

        ctx.vinto(info(perc, oro), T0 + TN + 700);
      }

      function info(perc, oro) {
        let titolo;
        if (!tratti.length) titolo = 'Tempo scaduto!';
        else if (perc >= 95) titolo = 'Identico!';
        else if (perc >= P.oro) titolo = 'Che memoria!';
        else if (perc >= 70) titolo = 'Ci sei quasi!';
        else if (perc >= 50) titolo = 'Somiglia!';
        else if (perc >= 25) titolo = 'Ehm, più o meno.';
        else titolo = 'Un’opera astratta!';
        return {
          titolo,
          dettaglio: dettaglio(perc),
          oro: 'punti',
          punti: {
            v: perc + '%',
            l: 'somiglianza',
            riga: perc + '% di somiglianza',
            oro,
            notaOro: dal(P.oro) + ' in su: tessera d’oro.',
            nota: 'Con ' + il(P.oro) + ' o più sarebbe stata d’oro.',
            v2: { v: sog.nome, l: 'il disegno di oggi' },
          },
        };
      }
      // Una frase su com'è andata: la parte che ha pesato di più nel punteggio.
      function dettaglio(perc) {
        if (!tratti.length) return 'Non hai disegnato niente: era ' + sog.art + '.';
        if (perc >= 90 || res.D < 1.6) return 'Hai ridisegnato ' + sog.art + ' a memoria in ' + sec(tDisegno) + ' secondi.';
        const C = R.CAL;
        const parti = [
          ['forma', res.forma],
          ['sposta', res.sposta * Math.sqrt(C.PESO)],
          ['grande', res.grande * Math.sqrt(C.PESO_G)],
        ].sort((a, b) => b[1] - a[1]);
        const cT = R.baricentro(sog.punti), tutti = [].concat(...tratti);
        const rU = R.raggio(tutti, R.baricentro(tutti)), rT = R.raggio(sog.punti, cT);
        if (parti[0][0] === 'sposta') return 'La forma c’è, ma l’hai disegnato un po’ spostato.';
        if (parti[0][0] === 'grande') return 'La forma c’è, ma l’hai fatto ' + (rU < rT ? 'più piccolo.' : 'più grande.');
        return res.copre > res.sta ? 'Era ' + sog.art + ': qualche pezzo del contorno è rimasto fuori.' : 'Era ' + sog.art + ': qualche tratto è uscito dal contorno.';
      }

      // La tessera: il contorno giusto e il tuo tratto sovrapposti, con la percentuale.
      function foto() {
        const perc = res ? res.perc : 0;
        const ch = chunks || [];
        let s = `<svg viewBox="-6 -6 112 128" role="img" aria-label="${sog.nome}: ${perc}% di somiglianza">`;
        s += `<path d="${sog.d}" style="fill:none;stroke:var(--g,#F7703A);stroke-width:1.3;stroke-linejoin:round;opacity:.65"/>`;
        s += `<g style="fill:none;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round">`;
        for (const c of ch) s += `<path d="${dPezzo(c.pts)}" style="stroke:color-mix(in srgb,var(--g,#F7703A) ${tono(c.c)}%,var(--card,#fff))"/>`;
        s += '</g>';
        s += `<text x="50" y="112" text-anchor="middle" style="font-family:var(--ft,var(--fh,system-ui));font-weight:700;font-size:15px;fill:var(--ink,#1D2433)">${perc}%</text>`;
        s += `<text x="50" y="121" text-anchor="middle" style="font-family:var(--fb,system-ui);font-weight:600;font-size:5px;letter-spacing:.14em;fill:var(--muted,#5E6678)">${sog.nome.toUpperCase()}</text>`;
        return s + '</svg>';
      }

      bInizia.addEventListener('click', inizia);
      bFatto.addEventListener('click', fatto);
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
          bFatto.removeEventListener('click', fatto);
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
