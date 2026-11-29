// Sfumatura: scambia le tessere finché la sfumatura torna perfetta; quelle col puntino stanno ferme.
// Tocchi una tessera (si solleva con una molla), poi un'altra: volano e si scambiano.
// Oppure trascini una tessera sopra un'altra. Alla fine le fughe si chiudono e resta una superficie unica.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  // Misure in unità della tavola: lato della tessera, fuga, passo, raggio, rilievo, sollevamento.
  const C = 100, G = 10, S = C + G, R = 18, D = 6, SU = 8;
  const VOLO = 340; // durata del volo di uno scambio (ms)

  // Superficie unica e morbida, per il finale e per la foto.
  // Righe di sfumatura orizzontali ogni mezza tessera (colori presi dagli angoli in OKLab, come le tessere),
  // fuse in verticale da una maschera a rampa: ogni riga sfuma sopra la precedente, quindi niente gradini.
  // Sotto c'è il rilievo Gommose, con le tinte scure dell'ultima riga.
  function superficie(SF, P, pre) {
    const w = P.w, h = P.h, VW = w * C + (w - 1) * G, SH = h * C + (h - 1) * G;
    const NX = 2 * (w - 1), NY = 2 * (h - 1), f = v => +v.toFixed(2);
    const riga = (id, colore) => {
      let s = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${C / 2}" y1="0" x2="${VW - C / 2}" y2="0">`;
      for (let j = 0; j <= NX; j++) s += `<stop offset="${f(j / NX)}" stop-color="${colore(j / NX)}"/>`;
      return s + '</linearGradient>';
    };
    let defs = `<linearGradient id="${pre}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>` +
      `<mask id="${pre}k" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#${pre}m)"/></mask>` +
      `<clipPath id="${pre}c"><rect width="${VW}" height="${SH}" rx="${R}"/></clipPath>`;
    for (let k = 0; k <= NY; k++) defs += riga(pre + 'r' + k, u => SF.colorAt(P.corners, u, k / NY));
    defs += riga(pre + 'e', u => SF.deepOf(SF.mix(P.corners, u, 1)));
    const yk = k => C / 2 + k * S / 2;
    let body = `<rect y="${D}" width="${VW}" height="${SH}" rx="${R}" fill="url(#${pre}e)"/>` +
      `<g clip-path="url(#${pre}c)"><rect width="${VW}" height="${SH}" fill="url(#${pre}r0)"/>`;
    for (let k = 1; k <= NY; k++) {
      body += `<rect y="${f(yk(k - 1))}" width="${VW}" height="${f(S / 2)}" fill="url(#${pre}r${k})" mask="url(#${pre}k)"/>` +
        `<rect y="${f(yk(k))}" width="${VW}" height="${f(SH - yk(k))}" fill="url(#${pre}r${k})"/>`;
    }
    return { defs, body: body + '</g>' };
  }

  window.Giochi.sfumatura = {
    chip: 'Tocca due tessere per scambiarle',
    mount(box, P, ctx) {
      const SF = window.Sfumatura;
      const w = P.w, h = P.h, N = w * h;
      const VW = w * C + (w - 1) * G, SH = h * C + (h - 1) * G, VH = SH + D;
      const liberi = P.free.length;
      const cur = P.start.slice();               // cur[casella] = tessera che ci sta adesso
      const dove = new Array(N);                 // dove[tessera] = casella in cui sta
      cur.forEach((id, p) => { dove[id] = p; });
      const xy = p => ({ x: (p % w) * S, y: ((p / w) | 0) * S });
      // stato visivo di ogni tessera: posizione, sollevamento l con la sua molla (v, lt = bersaglio), volo
      const st = [];
      for (let id = 0; id < N; id++) { const q = xy(dove[id]); st.push({ x: q.x, y: q.y, l: 0, v: 0, lt: 0, volo: null }); }
      const attivi = new Set(), timers = [];
      let sel = -1, drag = null, bloccato = false, raf = 0, anim = 0, last = 0, mosse = 0, aiuti = 0;
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

      const sup = superficie(SF, P, 'sfb-');
      let s = `<svg class="sfumatura" viewBox="0 0 ${VW} ${VH}" role="img" aria-label="Sfumatura di ${w} per ${h} tessere">` +
        `<defs>${sup.defs}<clipPath id="sfb-z"><rect width="${VW}" height="${VH}" rx="${R}"/></clipPath></defs><g class="tessere">`;
      for (let id = 0; id < N; id++) {
        const q = st[id];
        s += `<g class="tz${P.fixed[id] ? ' ferma' : ''}" transform="translate(${q.x} ${q.y})"><g class="tw"><g class="tk">` +
          `<rect class="anello" x="-6" y="-6" width="${C + 12}" height="${C + D + 12}" rx="${R + 6}"/>` +
          `<rect class="ombra" y="${D}" width="${C}" height="${C}" rx="${R}" style="fill:${P.deep[id]}"/>` +
          `<g class="fa"><rect class="fc" width="${C}" height="${C}" rx="${R}" style="fill:${P.colors[id]}"/>` +
          (P.fixed[id] ? `<circle class="pt" cx="${C / 2}" cy="${C / 2}" r="10" style="fill:${P.dot[id]}"/>` : '') +
          `<rect class="lu" width="${C}" height="${C}" rx="${R}"/></g></g></g></g>`;
      }
      box.innerHTML = s + `</g><g class="liscia">${sup.body}</g></svg>`;
      const svg = box.firstElementChild;
      const tess = svg.querySelector('.tessere'), liscia = svg.querySelector('.liscia');
      const tz = [...svg.querySelectorAll('.tz')];
      const pezzo = (cls) => tz.map(g => g.querySelector(cls));
      const tk = pezzo('.tk'), fa = pezzo('.fa'), an = pezzo('.anello'), fc = pezzo('.fc'), om = pezzo('.ombra'), pt = pezzo('.pt');

      // ---------- disegno e molle ----------
      function disegna(id) {
        const q = st[id];
        tz[id].setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`);
        tk[id].setAttribute('transform', `translate(${C / 2} ${C / 2}) scale(${(1 + 0.07 * q.l).toFixed(4)}) translate(${-C / 2} ${-C / 2})`);
        fa[id].setAttribute('transform', `translate(0 ${(-SU * q.l).toFixed(2)})`);
        an[id].setAttribute('y', (-6 - SU * q.l).toFixed(2));
        an[id].setAttribute('height', (C + D + 12 + SU * q.l).toFixed(2));
      }
      const liscio = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      function passo(now) {
        raf = 0;
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        for (const id of attivi) {
          const q = st[id];
          let fermo = true;
          if (q.volo) {
            const V = q.volo, t = Math.min(1, Math.max(0, (now - V.t0) / V.dur)), e = liscio(t), arco = Math.sin(Math.PI * t) * V.arco;
            q.x = V.fx + (V.tx - V.fx) * e + V.nx * arco;
            q.y = V.fy + (V.ty - V.fy) * e + V.ny * arco;
            if (t >= 1) { q.volo = null; q.x = V.tx; q.y = V.ty; atterra(id, V); }
            fermo = false;
          }
          // molla del sollevamento (passi piccoli, così va uguale a 60 e a 120 Hz)
          const n = Math.max(1, Math.ceil(dt / 0.008)), hh = dt / n;
          for (let k = 0; k < n; k++) { q.v += (420 * (q.lt - q.l) - 22 * q.v) * hh; q.l += q.v * hh; }
          if (Math.abs(q.lt - q.l) < 0.002 && Math.abs(q.v) < 0.02) { q.l = q.lt; q.v = 0; } else fermo = false;
          disegna(id);
          if (fermo && !(drag && drag.id === id)) attivi.delete(id);
        }
        if (attivi.size) raf = requestAnimationFrame(passo);
      }
      function sveglia(id) {
        attivi.add(id);
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(passo); }
      }
      const alza = (id, v) => { st[id].lt = v; sveglia(id); };
      const fronte = id => tess.appendChild(tz[id]);
      function segna(id, on) { tz[id].classList.toggle('sel', on); alza(id, on ? 1 : 0); }
      // fa ripartire una piccola animazione CSS della tessera (una sola alla volta)
      const MOTI = ['pop', 'aiutata', 'luce', 'no'];
      function riparti(id, cls) { const g = tz[id]; MOTI.forEach(c => g.classList.remove(c)); void g.getBoundingClientRect(); g.classList.add(cls); }

      // volo da dove si trova adesso alla casella p, lungo un arco (lato +1 / -1, 0 = dritto)
      function vola(id, p, lato, dur, fine) {
        const q = st[id], to = xy(p);
        const dx = to.x - q.x, dy = to.y - q.y, len = Math.hypot(dx, dy) || 1;
        q.volo = { fx: q.x, fy: q.y, tx: to.x, ty: to.y, nx: -dy / len, ny: dx / len, arco: lato * Math.min(55, len * 0.28), t0: performance.now(), dur, fine };
        q.lt = 1;
        sveglia(id);
      }
      function atterra(id, V) {
        const q = st[id];
        q.lt = sel >= 0 && cur[sel] === id ? 1 : 0;
        if (V.fine) V.fine();
      }

      // ---------- regole ----------
      function avanza() {
        ctx.avanz(SF.correctFree(P, cur), liberi, 'Tessere a posto');
      }
      function scambia(p, q, daAiuto) {
        const a = cur[p], b = cur[q];
        cur[p] = b; cur[q] = a; dove[a] = q; dove[b] = p;
        const buona = a === q || b === p;
        const fine = SF.isSolved(P, cur);
        if (fine) bloccato = true;
        fronte(b); fronte(a);
        const scatto = daAiuto ? 'aiutata' : 'pop'; // al posto giusto: pop (o lampo d'oro se è l'aiuto)
        vola(a, q, 1, VOLO, () => { if (a === q) riparti(a, scatto); });
        vola(b, p, -1, VOLO, () => { if (b === p) riparti(b, scatto); });
        if (!daAiuto) { mosse++; ctx.mossa(buona); }
        avanza();
        if (fine) vinci();
      }

      // ---------- tocchi ----------
      function punto(e) {
        const r = svg.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width * VW, y: (e.clientY - r.top) / r.height * VH };
      }
      function cella(pt) {
        const x = Math.floor((pt.x + G / 2) / S), y = Math.floor((pt.y + G / 2) / S);
        if (x < 0 || y < 0 || x >= w || y >= h) return -1;
        return y * w + x;
      }
      function giu(e) {
        if (bloccato || drag || (e.button != null && e.button > 0)) return;
        const pt = punto(e), p = cella(pt);
        if (p < 0) return;
        e.preventDefault();
        if (P.fixed[p]) { riparti(cur[p], 'no'); ctx.tocco(); return; }
        const id = cur[p];
        if (st[id].volo) return;
        ctx.inizia();
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        drag = { p, id, pid: e.pointerId, cx: e.clientX, cy: e.clientY, x0: pt.x, y0: pt.y, bx: st[id].x, by: st[id].y, mosso: false, sopra: -1 };
        fronte(id);
        alza(id, 1);
        if (sel < 0) ctx.tocco();
      }
      function muovi(e) {
        if (!drag || e.pointerId !== drag.pid) return;
        if (!drag.mosso) {
          if (Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < 8) return;
          drag.mosso = true;
          if (sel >= 0 && sel !== drag.p) segna(cur[sel], false);
          sel = -1;
          tz[drag.id].classList.add('sel');
        }
        const pt = punto(e), q = st[drag.id], m = S * 0.35; // la tessera non esce troppo dalla tavola
        q.x = Math.max(-m, Math.min(VW - C + m, drag.bx + pt.x - drag.x0));
        q.y = Math.max(-m, Math.min(SH - C + m, drag.by + pt.y - drag.y0));
        sveglia(drag.id);
        const c = cella(pt), t = c >= 0 && c !== drag.p && !P.fixed[c] && !st[cur[c]].volo ? c : -1;
        if (t !== drag.sopra) {
          if (drag.sopra >= 0) alza(cur[drag.sopra], 0);
          if (t >= 0) alza(cur[t], -0.55); // la tessera sotto si abbassa: «lasciami qui»
          drag.sopra = t;
        }
      }
      function su(e) {
        if (!drag || e.pointerId !== drag.pid) return;
        const d = drag; drag = null;
        if (d.sopra >= 0) alza(cur[d.sopra], 0);
        if (d.mosso) {
          tz[d.id].classList.remove('sel');
          const c = e.type === 'pointerup' ? cella(punto(e)) : -1;
          if (c >= 0 && c !== d.p && !P.fixed[c] && !st[cur[c]].volo && !bloccato) scambia(d.p, c, false);
          else vola(d.id, d.p, 0, 260, null); // torna a casa
          return;
        }
        if (e.type !== 'pointerup' || bloccato) { if (sel !== d.p) alza(d.id, 0); return; }
        if (sel < 0) { sel = d.p; segna(d.id, true); }
        else if (sel === d.p) { sel = -1; segna(d.id, false); }
        else { const a = sel; sel = -1; segna(cur[a], false); scambia(a, d.p, false); }
      }
      svg.addEventListener('pointerdown', giu);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', su);
      svg.addEventListener('pointercancel', su);

      // ---------- finale ----------
      function vinci() {
        bloccato = true;
        if (sel >= 0) { segna(cur[sel], false); sel = -1; }
        const perfetta = mosse <= P.par && aiuti === 0;
        const diag = w + h - 1, passoD = Math.max(60, Math.min(85, 820 / diag));
        const T0 = VOLO + 90;                                   // gli ultimi due atterrano
        const ondaFine = T0 + 120 + (diag - 1) * passoD + 420;  // l'onda di luce in diagonale
        const CH = 560;                                         // le fughe si chiudono
        ctx.vinto({
          titolo: perfetta ? 'Perfetta!' : 'Che sfumatura!',
          dettaglio: N + ' tessere al loro posto.',
          par: P.par, oro: 'mosse',
        }, ondaFine + CH + 650);
        for (let d = 0; d < diag; d++) {
          dopo(T0 + 120 + d * passoD, () => {
            for (let p = 0; p < N; p++) {
              if ((p % w) + ((p / w) | 0) !== d) continue;
              riparti(p, 'luce');
              st[p].v += 18; // un saltello
              sveglia(p);
            }
            ctx.nota(2 + d);
          });
        }
        dopo(ondaFine, chiudi);
      }

      // Le fughe si chiudono: ogni tessera si allarga verso le vicine (mai verso il bordo esterno),
      // gli angoli diventano dritti, i puntini spariscono; intanto la superficie liscia appare sopra.
      function chiudi() {
        attivi.clear(); cancelAnimationFrame(raf); raf = 0;
        for (let id = 0; id < N; id++) { const q = st[id]; q.l = q.lt = q.v = 0; q.volo = null; const c = xy(id); q.x = c.x; q.y = c.y; disegna(id); }
        svg.classList.add('chiude');
        tess.setAttribute('clip-path', 'url(#sfb-z)');
        const E = [];
        for (let p = 0; p < N; p++) {
          const x = p % w, y = (p / w) | 0;
          E.push([x > 0 ? G / 2 : 0, x < w - 1 ? G / 2 : 0, y > 0 ? G / 2 : 0, y < h - 1 ? G / 2 : 0, y === h - 1]);
        }
        const t0 = performance.now();
        function f(now) {
          const t = Math.min(1, Math.max(0, (now - t0) / 560)), k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          for (let p = 0; p < N; p++) {
            const [l, r, a, b, ultima] = E[p], rx = (R * (1 - k)).toFixed(2);
            fc[p].setAttribute('x', (-l * k).toFixed(2)); fc[p].setAttribute('width', (C + (l + r) * k).toFixed(2));
            fc[p].setAttribute('y', (-a * k).toFixed(2)); fc[p].setAttribute('height', (C + (a + b) * k).toFixed(2));
            fc[p].setAttribute('rx', rx);
            om[p].setAttribute('x', (-l * k).toFixed(2)); om[p].setAttribute('width', (C + (l + r) * k).toFixed(2));
            om[p].setAttribute('rx', rx);
            if (!ultima) om[p].style.opacity = Math.max(0, 1 - k * 3).toFixed(3);
            if (pt[p]) pt[p].style.opacity = Math.max(0, 1 - k * 2).toFixed(3);
          }
          liscia.style.opacity = Math.max(0, Math.min(1, (k - 0.35) / 0.6)).toFixed(3);
          if (t < 1) { anim = requestAnimationFrame(f); return; }
          anim = 0;
          liscia.style.opacity = '1';
          tess.style.visibility = 'hidden';
          svg.classList.add('fatta');
          ctx.nota(Math.min(15, 3 + w + h - 1));
        }
        anim = requestAnimationFrame(f);
      }

      // ---------- aiuto ----------
      // Porta al suo posto la tessera giusta per una casella sbagliata: quella con più vicine già a posto,
      // così l'aiuto allarga la parte di sfumatura che il giocatore ha già costruito.
      function aiuto() {
        if (bloccato || drag) return;
        let best = -1, bs = -1;
        for (const p of P.free) {
          if (cur[p] === p || st[cur[p]].volo || st[p].volo) continue;
          const x = p % w, y = (p / w) | 0;
          let sc = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h && cur[ny * w + nx] === ny * w + nx) sc++;
          }
          if (sc > bs) { bs = sc; best = p; }
        }
        if (best < 0) return;
        if (sel >= 0) { segna(cur[sel], false); sel = -1; }
        aiuti++;
        ctx.aiuto();
        scambia(best, dove[best], true);
      }

      avanza();
      return {
        aiuto,
        foto() {
          const f = superficie(SF, P, 'sff-');
          return `<svg viewBox="0 0 ${VW} ${VH}" role="img" aria-label="La sfumatura di oggi"><defs>${f.defs}</defs>${f.body}</svg>`;
        },
        via() {
          cancelAnimationFrame(raf); cancelAnimationFrame(anim); raf = anim = 0;
          timers.forEach(clearTimeout); timers.length = 0;
          attivi.clear(); drag = null;
          svg.removeEventListener('pointerdown', giu); svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', su); svg.removeEventListener('pointercancel', su);
        },
      };
    },
  };
})();
