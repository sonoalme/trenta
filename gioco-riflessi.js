// Riflessi: cinque prove. La tavola aspetta un tempo a caso, poi cambia colore di colpo: tocca il prima possibile.
// Nel difficile invece compare un pallino in un punto a caso, e va toccato quello.
// Il tempo si misura dal fotogramma in cui il cambio arriva sullo schermo all'evento pointerdown
// (performance.now() e event.timeStamp, la stessa base): niente ritardo del «click».
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  function quando(e) {
    const n = performance.now(), t = e && e.timeStamp;
    return (t > 0 && t <= n + 5 && n - t < 1000) ? t : n;
  }

  window.Giochi.riflessi = {
    tipo: 'sfida',
    chip: 'Tocca appena cambia',
    mount(box, P, ctx) {
      const Rf = window.Riflessi;
      const N = P.prove.length;
      const timers = [];
      const dopo = (ms, fn) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
      let fase = 'pronto', i = 0, rip = 0, t0 = 0, tAtt = 0, tLento = 0, raf = 0, raf2 = 0, toccato = false;
      const prove = [];

      const slot = Array.from({ length: N }, () => '<span class="rf-slot"><b>–</b><i></i></span>').join('');
      const colonne = Array.from({ length: N }, () => '<span class="rf-col"><i class="rf-barra"><i class="rf-pen"></i></i></span>').join('');
      box.innerHTML = `
        <div class="riflessi" data-fase="pronto">
          <div class="rf-pad">
            <i class="rf-colore"></i>
            <div class="rf-msg"><span class="rf-eti">${N} prove</span><b class="rf-big">Pronto?</b></div>
            <i class="rf-respiro"></i>
            <i class="rf-bersaglio"></i>
            <button type="button" class="rf-cap">Inizia</button>
            <span class="rf-nota">${P.bersaglio ? 'Tocca il pallino appena compare' : 'Tocca appena cambia colore'}</span>
            <div class="rf-grafico" aria-hidden="true">${colonne}<i class="rf-linea"></i></div>
            <i class="rf-anello"></i>
          </div>
          <div class="rf-prove">${slot}</div>
        </div>`;
      const root = box.firstElementChild;
      if (P.bersaglio) root.classList.add('bersaglio');
      const $ = s => root.querySelector(s);
      const pad = $('.rf-pad'), eti = $('.rf-eti'), big = $('.rf-big'), cap = $('.rf-cap'), nota = $('.rf-nota');
      const bers = $('.rf-bersaglio'), anello = $('.rf-anello');
      const slots = [...root.querySelectorAll('.rf-slot')];
      const barre = [...root.querySelectorAll('.rf-barra')], pen = [...root.querySelectorAll('.rf-pen')];
      const linea = $('.rf-linea');

      // Scala delle barrette: almeno 1,7 volte la soglia d'oro; oltre 700 ms una barretta arriva in cima e basta.
      const scalaDi = vals => Math.max(P.oro * 1.7, Math.min(700, Math.max(...vals))) * 1.08;
      const alt = (v, scala) => Math.min(1, v / scala);

      function stato(f) {
        fase = f; root.dataset.fase = f;
        // durante l'attesa e il cambio la capsula non c'è: niente clic per sbaglio (anche da tastiera)
        cap.disabled = f === 'attesa' || f === 'via' || f === 'finale';
        if (cap.disabled && document.activeElement === cap) cap.blur();
      }
      function testi(e, b, n) { eti.textContent = e; big.textContent = b; nota.textContent = n || ''; }
      function riavvia(el, cls) { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }
      const prova = () => P.prove[i];
      const pos = () => rip ? prova().pos2 : prova().pos;
      const etichetta = () => 'Prova ' + (i + 1) + ' di ' + N + (rip ? ' · di nuovo' : '');

      function aggiornaPill() {
        if (prove.length) ctx.pill(Rf.media(prove, P) + ' ms');
      }
      function segnaSlot(k) {
        const p = prove[k], s = slots[k];
        s.querySelector('b').textContent = Rf.valore(p, P);
        s.classList.add('fatto');
        s.classList.toggle('pen', !!p.presto);
        riavvia(s, 'pop');
      }

      // ---------- l'attesa e il cambio ----------
      function aspetta() {
        stato('attesa');
        toccato = false;
        testi(etichetta(), 'Aspetta…', '');
        slots.forEach((s, k) => s.classList.toggle('ora', k === i));
        const ms = rip ? prova().attesa2 : prova().attesa;
        tAtt = dopo(ms, segnale);
      }
      function segnale() {
        // il cambio si applica dentro un fotogramma; t0 = l'inizio del fotogramma dopo, quando il cambio è a schermo
        raf = requestAnimationFrame(t1 => {
          raf = 0;
          if (fase !== 'attesa') return;
          if (P.bersaglio) {
            const q = pos();
            bers.classList.remove('preso');
            bers.style.left = (q.x * 100) + '%';
            bers.style.top = (q.y * 100) + '%';
          }
          stato('via');
          testi('', P.bersaglio ? '' : 'Tocca!', '');
          t0 = t1;
          raf2 = requestAnimationFrame(t2 => { raf2 = 0; if (fase === 'via' && !toccato) t0 = Math.max(t1, Math.min(t2, t1 + 34)); });
          tLento = dopo(P.tetto + 40, () => { if (fase === 'via') registra({ ms: P.tetto, presto: rip }, 'lento'); });
        });
      }

      // ---------- i tocchi ----------
      function cerchio(e) {
        const r = pad.getBoundingClientRect();
        anello.style.left = (e.clientX - r.left) + 'px';
        anello.style.top = (e.clientY - r.top) + 'px';
        riavvia(anello, 'va');
      }
      function giu(e) {
        if (e.button > 0 || e.isPrimary === false) return;
        // la capsula ha il suo click, e durante l'attesa e il cambio è trasparente ai tocchi (pointer-events:none)
        if (fase !== 'attesa' && fase !== 'via') return;
        e.preventDefault();
        const t = quando(e);
        cerchio(e);
        if (fase === 'attesa') { presto(); return; }
        if (P.bersaglio) {
          const r = pad.getBoundingClientRect(), q = pos();
          const dx = e.clientX - (r.left + q.x * r.width), dy = e.clientY - (r.top + q.y * r.height);
          if (Math.hypot(dx, dy) > Math.max(P.raggio * r.width * 1.35, 26)) { ctx.tocco(); riavvia(pad, 'fuori'); return; }
        }
        toccato = true;
        const dt = t - t0;
        if (Rf.giudica(dt, P) === 'presto') { presto(); return; }
        registra({ ms: Math.min(dt, P.tetto), presto: rip }, dt > P.tetto ? 'lento' : 'ok');
      }

      function presto() {
        clearTimeout(tAtt); clearTimeout(tLento);
        cancelAnimationFrame(raf); cancelAnimationFrame(raf2);
        ctx.errore();
        riavvia(pad, 'no');
        if (rip === 0) {
          rip = 1;
          stato('presto');
          testi(etichetta(), 'Presto!', 'Troppo presto: +' + P.penalita + ' ms, e si ripete');
          cap.textContent = 'Ripeti';
        } else {
          registra({ ms: null, presto: 2, persa: true }, 'persa');
        }
      }

      function registra(p, come) {
        clearTimeout(tLento);
        prove[i] = p;
        segnaSlot(i);
        aggiornaPill();
        const v = Rf.valore(p, P);
        stato('risultato');
        let parola;
        if (come === 'persa') parola = 'Di nuovo presto: la prova vale 1000 ms';
        else if (come === 'lento') parola = 'Troppo lento';
        else if (v <= P.oro - 60) parola = 'Fulmine!';
        else if (v <= P.oro) parola = 'Ottimo!';
        else if (v <= P.oro + 60) parola = 'Bene';
        else parola = 'Più svelto!';
        const pn = p.presto && !p.persa ? ' (+' + P.penalita + ' di penalità)' : '';
        testi(etichetta(), p.persa ? 'Persa' : Math.round(p.ms) + ' ms', parola + pn);
        if (come === 'ok') { riavvia(bers, 'preso'); ctx.bene(); } else if (come === 'lento') ctx.tocco();
        if (i === N - 1) { root.classList.add('ultima'); finale(); }
        else cap.textContent = 'Avanti';
      }

      function capsula() {
        if (fase === 'pronto') {
          ctx.inizia();
          ctx.tocco();
          aspetta();
        } else if (fase === 'presto') {
          ctx.tocco();
          aspetta();
        } else if (fase === 'risultato' && i < N - 1) {
          ctx.tocco();
          i++; rip = 0;
          aspetta();
        }
      }

      // ---------- il finale: le cinque barrette e la media ----------
      let E = null;
      // Chiamato appena registrata l'ultima prova: il guscio sa subito com'è andata,
      // l'ultimo tempo resta a schermo un attimo, poi crescono le barrette.
      function finale() {
        if (E || fase === 'via!') return;
        E = Rf.esito(prove, P);
        ctx.vinto({
          titolo: E.titolo,
          dettaglio: E.dettaglio,
          oro: 'punti',
          punti: {
            v: E.media + ' ms',
            l: 'di media',
            riga: E.media + ' ms di media',
            oro: E.oro,
            notaOro: 'Media entro ' + P.oro + ' ms: tessera d’oro.',
            nota: 'Con una media entro ' + P.oro + ' ms sarebbe stata d’oro.',
            v2: E.migliore != null ? { v: E.migliore + ' ms', l: 'la più veloce' } : { v: String(E.presti), l: 'partenze presto' },
          },
        }, 2500);
        dopo(550, spettacolo);
      }
      function spettacolo() {
        if (fase === 'via!') return;
        stato('finale');
        slots.forEach(s => s.classList.remove('ora'));
        E.scartate.forEach(k => slots[k].classList.add('via'));
        const scala = scalaDi(E.valori);
        E.valori.forEach((v, k) => {
          barre[k].style.height = (100 * alt(v, scala)).toFixed(1) + '%';
          const pv = prove[k].persa ? 0 : (prove[k].presto || 0) * P.penalita;
          pen[k].style.height = (100 * pv / v).toFixed(1) + '%';
          barre[k].classList.toggle('scartata', E.scartate.includes(k));
          dopo(60 + k * 130, () => { barre[k].classList.add('su'); ctx.nota(2 + k); });
        });
        linea.style.bottom = (100 * alt(E.media, scala)).toFixed(1) + '%';
        root.classList.toggle('oro', E.oro);
        testi('Media', '0 ms', '');
        ctx.pill(E.media + ' ms');
        // la media conta salendo mentre crescono le barrette
        const t1 = performance.now(), DUR = 1000;
        function conta(now) {
          const u = Math.min(1, (now - t1) / DUR), k = 1 - Math.pow(1 - u, 3);
          big.textContent = Math.round(E.media * k) + ' ms';
          raf = u < 1 ? requestAnimationFrame(conta) : 0;
        }
        raf = requestAnimationFrame(conta);
        dopo(950, () => { linea.classList.add('su'); if (E.oro) ctx.bene(); });
      }

      // sul computer: barra spaziatrice o Invio al posto del tocco (non nel difficile, dove serve il punto)
      function tasto(e) {
        if (P.bersaglio || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
        if (fase !== 'attesa' && fase !== 'via') return;
        e.preventDefault();
        const t = quando(e);
        if (fase === 'attesa') { presto(); return; }
        toccato = true;
        const dt = t - t0;
        if (Rf.giudica(dt, P) === 'presto') { presto(); return; }
        registra({ ms: Math.min(dt, P.tetto), presto: rip }, dt > P.tetto ? 'lento' : 'ok');
      }

      cap.addEventListener('click', capsula);
      root.addEventListener('pointerdown', giu);
      window.addEventListener('keydown', tasto);

      // ---------- la tessera: cinque barrette e la media ----------
      function foto() {
        const R = E || Rf.esito(prove.length ? prove : [{ ms: null, persa: true }], P);
        const vals = R.valori, n = vals.length;
        const scala = scalaDi(vals);
        const x0 = 46, x1 = 254, yb = 246, hMax = 128, w = 26;
        const passo = n > 1 ? (x1 - x0) / (n - 1) : 0;
        const f = v => +v.toFixed(1);
        let s = `<svg class="riflessi-foto" viewBox="0 0 300 300" role="img" aria-label="Media ${R.media} millisecondi">`;
        s += `<text x="150" y="40" style="fill:var(--muted);font:600 11px var(--fb);letter-spacing:.14em;text-anchor:middle">MEDIA</text>`;
        s += `<text x="150" y="92" style="fill:var(--ink);font:700 52px var(--ft);text-anchor:middle;font-variant-numeric:tabular-nums">${R.media}<tspan style="font-size:24px;fill:var(--muted)"> ms</tspan></text>`;
        s += `<rect x="24" y="${yb}" width="252" height="3" rx="1.5" style="fill:var(--line)"/>`;
        vals.forEach((v, k) => {
          const x = x0 + k * passo, h = Math.max(w, hMax * alt(v, scala));
          const p = prove[k] && !prove[k].persa ? (prove[k].presto || 0) * P.penalita : 0;
          const op = R.scartate.includes(k) ? 0.3 : 1;
          s += `<g style="opacity:${op}">`;
          if (p) {
            // la penalità è un segmento rosso sopra la barretta, staccato da un filo
            const hp = Math.max(w, h * p / v), hb = Math.max(w, h - hp - 4);
            s += `<rect x="${f(x - w / 2)}" y="${f(yb - 4 - hb - 4 - hp)}" width="${w}" height="${f(hp)}" rx="${w / 2}" style="fill:var(--hot)"/>` +
              `<rect x="${f(x - w / 2)}" y="${f(yb - 4 - hb)}" width="${w}" height="${f(hb)}" rx="${w / 2}" style="fill:var(--g)"/>`;
          } else s += `<rect x="${f(x - w / 2)}" y="${f(yb - h - 4)}" width="${w}" height="${f(h)}" rx="${w / 2}" style="fill:var(--g)"/>`;
          s += `<text x="${f(x)}" y="${yb + 30}" style="fill:var(--muted);font:600 14px var(--ft);text-anchor:middle;font-variant-numeric:tabular-nums">${v}</text></g>`;
        });
        const ym = f(yb - 4 - Math.max(w, hMax * alt(R.media, scala)));
        s += `<rect x="24" y="${f(ym - 1.5)}" width="252" height="3" rx="1.5" style="fill:${R.oro ? 'var(--gold)' : 'var(--ink)'};opacity:${R.oro ? 1 : 0.55}"/>`;
        return s + '</svg>';
      }

      return {
        aiuto() {},
        foto,
        via() {
          timers.forEach(clearTimeout);
          cancelAnimationFrame(raf); cancelAnimationFrame(raf2);
          cap.removeEventListener('click', capsula);
          root.removeEventListener('pointerdown', giu);
          window.removeEventListener('keydown', tasto);
          if (document.activeElement === cap) cap.blur();
          fase = 'via!';
        },
      };
    },
  };
})();
