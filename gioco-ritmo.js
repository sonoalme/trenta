// Ritmo: quattro colpi di attacco, poi 8 battiti col suono e il cerchio che pulsa: tocca insieme.
// Poi il suono si spegne e si continua da soli per altri 8. Alla fine i 16 tocchi diventano pallini
// sopra (prima) o sotto (dopo) la linea del tempo giusto.
//
// Il tempo vero è l'orologio audio (AudioContext.currentTime): i clic sono programmati in anticipo su di lui,
// e il cerchio pulsa leggendo, a ogni fotogramma, quale istante audio sta uscendo dall'altoparlante
// (getOutputTimestamp, o currentTime più la latenza d'uscita). Niente setTimeout per il ritmo.
// I tocchi si misurano con pointerdown (event.timeStamp, base di performance.now()) e si confrontano
// con l'istante in cui ogni battito esce dall'altoparlante.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  function quando(e) {
    const n = performance.now(), t = e && e.timeStamp;
    return (t > 0 && t <= n + 5 && n - t < 1000) ? t : n;
  }
  function mediana(a) {
    const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  // Suono spento nel pannello delle prove? Il guscio lo tiene in localStorage ('trenta:suono').
  function muto(ctx) {
    if (ctx && ctx.suono === false) return true;
    try { return localStorage.getItem('trenta:suono') === 'false'; } catch (e) { return false; }
  }

  // Un clic morbido: un seno breve che scende appena di tono, con sotto un'ottava più bassa per il corpo.
  // Attacco di 3 ms e coda di 90 ms; l'attacco è più acuto e più piano dei battiti da toccare.
  function clic(ac, t, attacco) {
    const f = attacco ? 1568 : 1046.5, vol = attacco ? 0.14 : 0.26;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    g.connect(ac.destination);
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), g2 = ac.createGain();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(f, t);
    o1.frequency.exponentialRampToValueAtTime(f * 0.86, t + 0.06);
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(f / 2, t);
    g2.gain.setValueAtTime(0.5, t);
    o1.connect(g); o2.connect(g2); g2.connect(g);
    o1.start(t); o2.start(t);
    o1.stop(t + 0.11); o2.stop(t + 0.11);
  }

  window.Giochi.ritmo = {
    tipo: 'sfida',
    chip: 'Tocca a tempo, anche senza suono',
    mount(box, P, ctx) {
      const Rt = window.Ritmo;
      const per = P.periodo / 1000; // periodo in secondi (orologio audio)
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      let fase = 'pronto', raf = 0, ac = null, finto = false, base = 0, cliccato = 0;
      let S = 0; // istante audio (s) del primo colpo di attacco
      const offs = [];
      let offset = 0; // ms: performance.now() in cui esce l'istante audio T = offset + T·1000
      const tocchi = [];
      let contati = 0, R = null, E = null;
      const silenzioso = muto(ctx);

      const punti = Array.from({ length: P.colpi }, (_, k) => `<i class="rt-p${k < P.conSuono ? ' s' : ''}"></i>`).join('');
      box.innerHTML = `
        <div class="ritmo" data-fase="pronto">
          <div class="rt-testa"><span class="rt-eti">${P.bpm} battiti al minuto</span></div>
          <div class="rt-palco">
            <i class="rt-onda"></i>
            <div class="rt-colpo"><div class="rt-cerchio"><b class="rt-n">${P.bpm}</b></div></div>
            <div class="rt-fine"><b class="rt-perc">0%</b><svg class="rt-riga" viewBox="0 0 300 120" aria-hidden="true"></svg></div>
          </div>
          <div class="rt-punti" aria-hidden="true">${punti}</div>
          <button type="button" class="rt-cap">Inizia</button>
          <p class="rt-nota">${silenzioso ? 'Suono spento: segui il cerchio' : 'Alza il volume'}</p>
        </div>`;
      const root = box.firstElementChild;
      const $ = s => root.querySelector(s);
      const eti = $('.rt-eti'), cer = $('.rt-cerchio'), num = $('.rt-n'), colpo = $('.rt-colpo'), onda = $('.rt-onda');
      const cap = $('.rt-cap'), perc = $('.rt-perc'), riga = $('.rt-riga');
      const pallini = [...root.querySelectorAll('.rt-p')];
      if (P.guida) root.classList.add('guida');

      function stato(f) {
        if (fase === f) return;
        fase = f; root.dataset.fase = f;
        eti.textContent = { carica: 'Ascolta…', attacco: 'Ascolta…', suono: 'Tocca a tempo', silenzio: 'Continua da solo', finale: 'Precisione' }[f] || eti.textContent;
      }
      function riavvia(el, cls) { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }

      // ---------- l'orologio ----------
      // Istante audio (s) che si sente adesso; e il momento (ms, performance.now()) in cui si sente l'istante T.
      const adesso = () => finto ? (performance.now() - base) / 1000 : (performance.now() - offset) / 1000;
      const perfDi = T => finto ? base + T * 1000 : offset + T * 1000;
      function campiona() {
        if (finto || !ac || ac.state !== 'running' || !(ac.currentTime > 0)) return false;
        let o = null;
        if (ac.getOutputTimestamp) {
          const ts = ac.getOutputTimestamp();
          if (ts && ts.performanceTime > 0 && ts.contextTime > 0) o = ts.performanceTime - ts.contextTime * 1000;
        }
        if (o === null) o = performance.now() - ac.currentTime * 1000 + ((ac.outputLatency || ac.baseLatency || 0) * 1000);
        offs.push(o);
        if (offs.length > 40) offs.shift();
        offset = mediana(offs);
        return true;
      }
      // istanti audio: attacco (i = 0..3) e battiti da toccare (k = 0..15)
      const tAtt = i => S + i * per;
      const tBat = k => S + (P.conta + k) * per;

      function programma() {
        S = (finto ? adesso() : ac.currentTime) + 0.45;
        if (!finto && !silenzioso) {
          for (let i = 0; i < P.conta; i++) clic(ac, tAtt(i), true);
          for (let k = 0; k < P.conSuono; k++) clic(ac, tBat(k), false);
        }
        stato('attacco');
      }

      // ---------- il giro di ogni fotogramma ----------
      function giro() {
        raf = 0;
        if (fase === 'finale' || fase === 'via') return;
        const ok = campiona();
        if (fase === 'carica') {
          if (ok && offs.length >= 3) programma();
          else if (performance.now() - cliccato > 1500) { finto = true; base = performance.now(); programma(); }
          raf = requestAnimationFrame(giro);
          return;
        }
        const h = adesso();
        // in che punto siamo
        const fineT = tBat(P.colpi - 1) + 0.6 * per;
        if (h >= fineT) { finale(); return; }
        if (h >= tBat(P.conSuono) - per / 2) stato('silenzio');
        else if (h >= tBat(0) - per / 2) stato('suono');
        // l'ultimo colpo che si è sentito (attacco o battito)
        let ultimo = -1, numero = '';
        for (let i = 0; i < P.conta; i++) if (h >= tAtt(i)) { ultimo = tAtt(i); numero = String(P.conta - i); }
        let quale = 'att';
        for (let k = 0; k < P.colpi; k++) {
          if (h < tBat(k)) break;
          if (k >= P.conSuono && !P.guida) break;
          ultimo = tBat(k); numero = ''; quale = k < P.conSuono ? 'bat' : 'guida';
        }
        // il cerchio pulsa con l'orologio audio: un colpo che si smorza in poco più di un decimo di secondo
        const amp = quale === 'att' ? 0.1 : quale === 'guida' ? 0.07 : 0.16;
        const a = ultimo >= 0 ? Math.exp(-(h - ultimo) / 0.11) : 0;
        cer.style.transform = 'scale(' + (1 + amp * a).toFixed(4) + ')';
        if (num.textContent !== numero) num.textContent = numero;
        raf = requestAnimationFrame(giro);
      }

      // ---------- i tocchi ----------
      function giu(e) {
        if (e.button > 0 || e.isPrimary === false) return;
        if (fase !== 'attacco' && fase !== 'suono' && fase !== 'silenzio') return;
        e.preventDefault();
        battuto(quando(e));
      }
      function tasto(e) {
        if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
        if (fase !== 'attacco' && fase !== 'suono' && fase !== 'silenzio') return;
        e.preventDefault();
        battuto(quando(e));
      }
      function battuto(t) {
        tocchi.push(t);
        ctx.tocco();
        riavvia(colpo, 'giu');
        riavvia(onda, 'va');
        // i pallini sotto si accendono a ogni tocco (contano i tocchi, non dicono il tempo)
        if (t >= perfDi(tBat(0)) - P.periodo / 2 && contati < P.colpi) {
          riavvia(pallini[contati], 'on');
          contati++;
        }
      }

      function inizia() {
        if (fase !== 'pronto') return;
        cliccato = performance.now();
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          try { ac = new AC({ latencyHint: 'interactive' }); } catch (err) { ac = new AC(); }
          if (ac.state === 'suspended') ac.resume();
        } catch (err) { ac = null; finto = true; base = performance.now(); }
        ctx.inizia();
        // la capsula resta come suggerimento (i tocchi la attraversano e arrivano alla tavola)
        cap.disabled = true;
        cap.blur();
        cap.textContent = 'Tocca ovunque, a tempo';
        stato('carica');
        if (finto) programma();
        raf = requestAnimationFrame(giro);
      }

      // ---------- il finale ----------
      function finale() {
        if (fase === 'finale') return;
        campiona();
        const B = [];
        for (let k = 0; k < P.colpi; k++) B.push(perfDi(tBat(k)));
        R = Rt.punteggio(B, tocchi, P);
        E = Rt.esito(R, P);
        stato('finale');
        root.classList.toggle('oro', R.oro);
        cer.style.transform = '';
        riga.innerHTML = rigaSVG(R, 300, 120);
        ctx.pill(R.perc + '%');
        ctx.vinto({
          titolo: E.titolo,
          dettaglio: E.dettaglio,
          oro: 'punti',
          punti: {
            v: R.perc + '%',
            l: 'precisione',
            riga: R.perc + '% di precisione a ' + P.bpm + ' bpm',
            oro: R.oro,
            notaOro: 'Dal ' + P.oro + '% in su: tessera d’oro.',
            nota: 'Con il ' + P.oro + '% o più sarebbe stata d’oro.',
            v2: { v: R.errSenza != null ? R.errSenza + ' ms' : '–', l: 'scarto da solo' },
          },
        }, 2400);
        // i pallini cadono al loro posto uno dopo l'altro, la percentuale conta salendo
        const dots = [...riga.querySelectorAll('.rt-d')];
        dots.forEach((d, k) => dopo(250 + k * 65, () => { d.classList.add('su'); if (k % 2 === 1) ctx.nota(1 + (k >> 1)); }));
        const t1 = performance.now() + 250, DUR = 1300;
        function conta(now) {
          const u = Math.max(0, Math.min(1, (now - t1) / DUR)), k = 1 - Math.pow(1 - u, 3);
          perc.textContent = Math.round(R.perc * k) + '%';
          raf = u < 1 ? requestAnimationFrame(conta) : 0;
        }
        raf = requestAnimationFrame(conta);
        if (R.oro) dopo(1650, () => ctx.bene());
        if (ac) dopo(400, () => { try { ac.close(); } catch (err) { /* già chiuso */ } ac = null; });
      }

      // La riga dei 16 tocchi: linea del tempo giusto, pallino sopra = prima, sotto = dopo.
      // Gli 8 col suono sono più chiari, gli 8 da soli pieni; un battito senza tocco è un anello vuoto.
      // Ogni pallino è un <g class="rt-d"> con --dy: nel finale parte dalla linea e scende (o sale) al suo posto.
      function rigaSVG(R, W, H) {
        const y0 = H / 2 - 6, amp = H / 2 - 18, x0 = 14, x1 = W - 14;
        const passo = (x1 - x0) / (P.colpi - 1 + 0.8); // un po' di spazio in più tra i due gruppi
        const X = k => x0 + (k + (k >= P.conSuono ? 0.8 : 0)) * passo;
        const f = v => +v.toFixed(1);
        let s = `<rect x="4" y="${f(y0 - 1)}" width="${W - 8}" height="2" rx="1" style="fill:var(--line)"/>`;
        const xm = (X(P.conSuono - 1) + X(P.conSuono)) / 2;
        s += `<rect x="${f(xm - 1)}" y="${f(y0 - amp)}" width="2" height="${f(2 * amp)}" rx="1" style="fill:var(--line)"/>`;
        s += `<text x="${f((X(0) + X(P.conSuono - 1)) / 2)}" y="${H - 1}" style="fill:var(--muted);font:600 10px var(--fb);letter-spacing:.14em;text-anchor:middle">COL SUONO</text>`;
        s += `<text x="${f((X(P.conSuono) + X(P.colpi - 1)) / 2)}" y="${H - 1}" style="fill:var(--muted);font:600 10px var(--fb);letter-spacing:.14em;text-anchor:middle">DA SOLO</text>`;
        R.voci.forEach(v => {
          const x = f(X(v.k));
          if (v.dt === null) {
            s += `<g class="rt-d" style="--dy:0px"><circle cx="${x}" cy="${f(y0)}" r="5" style="fill:var(--card);stroke:var(--muted);stroke-width:2"/></g>`;
            return;
          }
          const dy = Math.max(-amp, Math.min(amp, v.dt / P.tolleranza * amp));
          const y = f(y0 + dy);
          s += `<g class="rt-d" style="--dy:${f(-dy)}px"><rect x="${f(x - 1)}" y="${f(Math.min(y0, y))}" width="2" height="${f(Math.abs(dy))}" style="fill:var(--line)"/>` +
            `<circle cx="${x}" cy="${y}" r="6.5" style="fill:var(--g);opacity:${v.suono ? 0.45 : 1}"/></g>`;
        });
        return s;
      }

      cap.addEventListener('click', inizia);
      root.addEventListener('pointerdown', giu);
      window.addEventListener('keydown', tasto);

      // ---------- la tessera ----------
      function foto() {
        const r = R || Rt.punteggio(Rt.battiti(0, P), [], P);
        return `<svg class="ritmo-foto" viewBox="0 0 300 300" role="img" aria-label="Precisione ${r.perc}%">` +
          `<text x="150" y="40" style="fill:var(--muted);font:600 11px var(--fb);letter-spacing:.14em;text-anchor:middle">PRECISIONE</text>` +
          `<text x="150" y="98" style="fill:var(--ink);font:700 60px var(--ft);text-anchor:middle;font-variant-numeric:tabular-nums">${r.perc}%</text>` +
          `<text x="150" y="126" style="fill:var(--muted);font:600 14px var(--fb);text-anchor:middle">${P.bpm} battiti al minuto</text>` +
          `<g transform="translate(0 156)">${rigaSVG(r, 300, 130)}</g></svg>`;
      }

      return {
        aiuto() {},
        foto,
        via() {
          cancelAnimationFrame(raf); raf = 0;
          timers.forEach(clearTimeout);
          cap.removeEventListener('click', inizia);
          root.removeEventListener('pointerdown', giu);
          window.removeEventListener('keydown', tasto);
          if (document.activeElement === cap) cap.blur();
          if (ac) { try { ac.close(); } catch (err) { /* già chiuso */ } ac = null; }
          fase = 'via';
        },
      };
    },
  };
})();
