// Ponti: trascina da un'isola verso una vicina per gettare un ponte (al massimo due, senza incroci);
// il numero dice quanti ponti partono dall'isola e alla fine tutte le isole devono essere collegate.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};
  let uid = 0;

  // misure in unità SVG: una casella è 100
  const C = 100, M = 26, R = 37, OMB = 6;
  const W1 = 24, W2 = 16, GAP = 14; // asse singola, assi doppie e spazio tra le due
  const f1 = v => Math.round(v * 10) / 10;

  // Assi di un tratto con c ponti (1 o 2): rettangoli da centro a centro, coperti dalle isole alle estremità.
  function assi(P, e, c) {
    const E = P.edges[e], A = P.islands[E.a], B = P.islands[E.b];
    const x1 = A.j * C + C / 2, y1 = A.i * C + C / 2, x2 = B.j * C + C / 2, y2 = B.i * C + C / 2;
    const w = c === 2 ? W2 : W1, offs = c === 2 ? [-(W2 + GAP) / 2, (W2 + GAP) / 2] : [0];
    return offs.map(o => E.h ? { x: x1, y: y1 + o - w / 2, w: x2 - x1, h: w } : { x: x1 + o - w / 2, y: y1, w, h: y2 - y1 });
  }
  const rett = (q, cls, dy) => `<rect class="${cls}" x="${f1(q.x)}" y="${f1(q.y + (dy || 0))}" width="${f1(q.w)}" height="${f1(q.h)}" rx="${f1(Math.min(q.w, q.h) / 2)}"/>`;
  // un'asse è la forma piena più il suo rilievo scuro spostato in basso
  function tavole(P, e, c) {
    const qs = assi(P, e, c);
    return qs.map(q => rett(q, 'om', OMB)).join('') + qs.map(q => rett(q, 'to')).join('');
  }

  // Onde decorative: poche, in caselle d'acqua che nessun ponte della soluzione attraversa.
  function onde(P) {
    const n = P.n, r = window.Ponti.rng('onde|' + P.level + '|' + P.seed);
    const pieno = new Uint8Array(n * n);
    P.islands.forEach(s => { pieno[s.i * n + s.j] = 1; });
    P.edges.forEach((E, e) => {
      if (!P.solution[e]) return;
      const A = P.islands[E.a], B = P.islands[E.b];
      if (E.h) for (let j = A.j + 1; j < B.j; j++) pieno[A.i * n + j] = 1;
      else for (let i = A.i + 1; i < B.i; i++) pieno[i * n + A.j] = 1;
    });
    const liberi = [];
    for (let c = 0; c < n * n; c++) if (!pieno[c]) liberi.push(c);
    window.Ponti.shuffle(liberi, r);
    const scelte = [], quante = Math.round(n * 0.8);
    for (const c of liberi) {
      if (scelte.length >= quante) break;
      const i = (c / n) | 0, j = c % n;
      if (scelte.some(d => Math.abs(((d / n) | 0) - i) + Math.abs((d % n) - j) < 2)) continue;
      scelte.push(c);
    }
    return scelte.map(c => {
      const x = (c % n) * C + C / 2 + (r() - 0.5) * 24, y = ((c / n) | 0) * C + C / 2 + (r() - 0.5) * 24;
      return `<path class="onda" d="M${f1(x - 20)} ${f1(y)}q10 -11 20 0t20 0"/>`;
    }).join('');
  }

  // Riga senza isole più vicina al centro, dove può passare la barchetta (-1 se non c'è).
  function rigaLibera(P) {
    const n = P.n, piene = new Uint8Array(n);
    P.islands.forEach(s => { piene[s.i] = 1; });
    let best = -1;
    for (let i = 0; i < n; i++) if (!piene[i] && (best < 0 || Math.abs(i - (n - 1) / 2) < Math.abs(best - (n - 1) / 2))) best = i;
    return best;
  }
  // barchetta stilizzata: scafo rosa, vela gialla e fiocco chiaro; (0,0) è il pelo dell'acqua
  const BARCA = '<g transform="scale(1.2)"><path class="b-om" d="M-36 10H36L26 28H-26Z" transform="translate(0 5)"/><path class="b-sc" d="M-36 10H36L26 28H-26Z"/>' +
    '<path class="b-vela" d="M5 2V-46L33 2Z"/><path class="b-vela2" d="M-4 2V-34L-26 2Z"/></g>';

  window.Giochi.ponti = {
    chip: 'Trascina da un’isola all’altra',
    mount(box, P, ctx) {
      const Pt = window.Ponti;
      const n = P.n, VB = n * C + 2 * M;
      const isl = P.islands, ed = P.edges, N = isl.length, m = ed.length;
      const inc = isl.map(() => []);
      ed.forEach((E, e) => { inc[E.a].push(e); inc[E.b].push(e); });
      const cx = v => isl[v].j * C + C / 2, cy = v => isl[v].i * C + C / 2;
      const stato = new Array(m).fill(0);
      const id = 'pt' + (++uid) + '-mare';
      let bloccato = false, drag = null, mira = -1, raf = 0;
      const timers = [];
      const dopo = (fn, ms) => { timers.push(setTimeout(fn, ms)); };

      // ---------- disegno ----------
      let s = `<svg class="ponti" viewBox="${-M} ${-M} ${VB} ${VB}" role="img" aria-label="Mare ${n} per ${n} con ${N} isole">` +
        `<defs><clipPath id="${id}"><rect x="${-M}" y="${-M}" width="${VB}" height="${VB}" rx="44"/></clipPath></defs>` +
        `<rect class="mare" x="${-M}" y="${-M}" width="${VB}" height="${VB}" rx="44"/>` + onde(P) +
        `<g clip-path="url(#${id})"><g class="barca" transform="translate(-200 -200)">${BARCA}</g></g><g class="pl">`;
      ed.forEach((E, e) => {
        s += `<g class="pb ${E.h ? 'h' : 'v'}" data-e="${e}"><g class="u u1">${tavole(P, e, 1)}</g><g class="u u2">${tavole(P, e, 2)}</g></g>`;
      });
      s += '</g><g class="ant"></g><g class="pis">';
      isl.forEach((v, k) => {
        s += `<g class="pi" data-i="${k}" transform="translate(${cx(k)} ${cy(k)})"><g class="k">` +
          `<circle class="pi-o" cy="${OMB}" r="${R}"/><circle class="pi-b" r="${R}"/>` +
          `<text class="pn" y="19">${v.k}</text><path class="spunta" d="M-15 1L-5 11L15-10"/></g></g>`;
      });
      box.innerHTML = s + '</g></svg>';
      const svg = box.firstElementChild;
      const pb = [...svg.querySelectorAll('.pb')], gi = [...svg.querySelectorAll('.pi')];
      const ant = svg.querySelector('.ant'), barca = svg.querySelector('.barca');

      const riparti = (el, cls) => { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };
      function disegnaPonte(e) {
        pb[e].classList.toggle('n1', stato[e] === 1);
        pb[e].classList.toggle('n2', stato[e] === 2);
      }

      // stato delle isole: a posto (verde con la spunta) o con troppi ponti (rosa)
      function aggiorna() {
        const d = Pt.degrees(stato, P);
        let ok = 0;
        for (let v = 0; v < N; v++) {
          const giusta = d[v] === isl[v].k, troppi = d[v] > isl[v].k, g = gi[v];
          if (giusta && !g.classList.contains('ok')) riparti(g, 'pop');
          if (troppi && !g.classList.contains('troppo')) riparti(g, 'scuoti');
          g.classList.toggle('ok', giusta);
          g.classList.toggle('troppo', troppi);
          if (giusta) ok++;
        }
        ctx.avanz(ok, N, 'Isole a posto');
        return d;
      }

      // ---------- tocchi ----------
      const punto = e => {
        const r = svg.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width * VB - M, y: (e.clientY - r.top) / r.height * VB - M };
      };
      function isolaVicina(p, raggio) {
        let best = -1, bd = raggio;
        for (let v = 0; v < N; v++) { const d = Math.hypot(p.x - cx(v), p.y - cy(v)); if (d < bd) { bd = d; best = v; } }
        return best;
      }
      // ponte già messo sotto il dito (fuori dalle isole)
      function ponteSotto(p) {
        for (let e = 0; e < m; e++) {
          if (!stato[e]) continue;
          const E = ed[e];
          if (E.h) { if (Math.abs(p.y - cy(E.a)) <= 0.45 * C && p.x > cx(E.a) + R && p.x < cx(E.b) - R) return e; }
          else if (Math.abs(p.x - cx(E.a)) <= 0.45 * C && p.y > cy(E.a) + R && p.y < cy(E.b) - R) return e;
        }
        return -1;
      }

      function togliAnteprima() {
        ant.innerHTML = '';
        pb.forEach(g => g.classList.remove('prova'));
        if (mira >= 0) { gi[mira].classList.remove('mira'); mira = -1; }
      }
      function anteprima() {
        togliAnteprima();
        if (!drag || drag.e < 0) return;
        const e = drag.e, E = ed[e];
        const x = stato[e] === 0 ? Pt.crossed(stato, P, e) : -1;
        if (x >= 0) ant.innerHTML = `<g class="gh no">${tavole(P, e, 1)}</g>`; // un ponte taglia la strada
        else {
          const nx = (stato[e] + 1) % 3;
          ant.innerHTML = nx ? `<g class="gh">${tavole(P, e, nx)}</g>` : `<g class="gh via">${tavole(P, e, stato[e])}</g>`;
          pb[e].classList.add('prova');
        }
        mira = E.a === drag.a ? E.b : E.a;
        gi[mira].classList.add('mira');
      }

      function giu(ev) {
        if (bloccato || drag) return;
        const p = punto(ev);
        const a = isolaVicina(p, 0.64 * C), b = ponteSotto(p);
        if (a < 0 && b < 0) return;
        ev.preventDefault();
        try { svg.setPointerCapture(ev.pointerId); } catch (err) { /* niente */ }
        ctx.inizia();
        drag = { id: ev.pointerId, a, b, p0: p, dir: -1, e: -1, mosso: false };
        if (a >= 0) gi[a].classList.add('su');
      }
      function muovi(ev) {
        if (!drag || ev.pointerId !== drag.id) return;
        const p = punto(ev), vx = p.x - drag.p0.x, vy = p.y - drag.p0.y;
        if (Math.hypot(vx, vy) > 0.3 * C) drag.mosso = true;
        if (drag.a < 0) return;
        // basta trascinare oltre mezza casella: vince l'asse dove il dito si è mosso di più
        let dir = -1;
        if (Math.max(Math.abs(vx), Math.abs(vy)) > 0.5 * C) dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 1 : 3) : (vy > 0 ? 2 : 0);
        if (dir !== drag.dir) {
          drag.dir = dir;
          drag.e = dir >= 0 ? P.nbr[drag.a][dir] : -1;
          anteprima();
        }
      }
      function su(ev) {
        if (!drag || ev.pointerId !== drag.id) return;
        const D = drag;
        drag = null;
        if (D.a >= 0) gi[D.a].classList.remove('su');
        togliAnteprima();
        if (ev.type === 'pointercancel' || bloccato) return;
        if (D.a >= 0 && D.dir >= 0) {
          if (D.e < 0) { riparti(gi[D.a], 'scuoti'); ctx.tocco(); return; } // nessuna isola da quella parte
          const x = stato[D.e] === 0 ? Pt.crossed(stato, P, D.e) : -1;
          if (x >= 0) { riparti(pb[x], 'blocca'); ctx.tocco(); return; }
          cambia(D.e);
        } else if (!D.mosso && D.b >= 0) cambia(D.b);
        else if (!D.mosso && D.a >= 0) { riparti(gi[D.a], 'salto'); ctx.tocco(); }
      }
      svg.addEventListener('pointerdown', giu);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', su);
      svg.addEventListener('pointercancel', su);

      // un cambio di ponte: 0 → 1 → 2 → 0
      function cambia(e) {
        const E = ed[e], d0 = Pt.degrees(stato, P);
        const prima = [d0[E.a] === isl[E.a].k, d0[E.b] === isl[E.b].k];
        stato[e] = (stato[e] + 1) % 3;
        disegnaPonte(e);
        const d = aggiorna();
        const buona = (!prima[0] && d[E.a] === isl[E.a].k) || (!prima[1] && d[E.b] === isl[E.b].k);
        ctx.mossa(buona);
        if (Pt.isSolved(stato, P)) vinci();
      }

      // ---------- finale ----------
      function vinci() {
        if (bloccato) return;
        bloccato = true;
        drag = null; togliAnteprima();
        svg.classList.add('fatto');
        // i ponti si accendono in ampiezza, a partire dall'isola col numero più alto
        let start = 0;
        isl.forEach((v, k) => { if (v.k > isl[start].k) start = k; });
        const vista = new Uint8Array(N), acceso = new Uint8Array(m), ordine = [];
        vista[start] = 1;
        const q = [start];
        for (let t = 0; t < q.length; t++) {
          const v = q[t];
          for (const e of inc[v]) {
            if (!stato[e] || acceso[e]) continue;
            acceso[e] = 1;
            const u = ed[e].a === v ? ed[e].b : ed[e].a;
            ordine.push({ e, u: vista[u] ? -1 : u });
            if (!vista[u]) { vista[u] = 1; q.push(u); }
          }
        }
        const L = ordine.length, passo = Math.max(55, Math.min(120, 1700 / L)), t0 = 250;
        dopo(() => riparti(gi[start], 'salto'), 120);
        ordine.forEach((o, k) => dopo(() => {
          pb[o.e].classList.add('luce');
          if (o.u >= 0) riparti(gi[o.u], 'salto');
          ctx.nota(2 + Math.round(k * 12 / Math.max(1, L - 1)));
        }, t0 + k * passo));
        const fine = t0 + L * passo;
        // la barchetta attraversa il mare, sotto i ponti, se c'è una riga senza isole
        const riga = rigaLibera(P);
        if (riga >= 0) {
          const y = riga * C + C / 2 + 12, da = -M - 60, a = VB - M + 60, tA = performance.now() + 200, T = Math.max(1500, fine + 450 - 200);
          const vai = now => {
            const t = Math.min(1, Math.max(0, (now - tA) / T));
            const x = da + (a - da) * t, dy = Math.sin(t * Math.PI * 6) * 3, rot = Math.sin(t * Math.PI * 6 + 1) * 4;
            barca.setAttribute('transform', `translate(${f1(x)} ${f1(y + dy)}) rotate(${f1(rot)})`);
            raf = t < 1 ? requestAnimationFrame(vai) : 0;
          };
          raf = requestAnimationFrame(vai);
        }
        ctx.vinto({ titolo: 'Collegate!', dettaglio: N + ' isole, ' + P.bridges + ' ponti.', par: P.bridges, oro: 'mosse' }, fine + 1000);
      }

      // ---------- aiuto ----------
      // Sistema un tratto sbagliato o mancante come nella soluzione: prima quello che completa più isole,
      // poi quello vicino alle isole a cui mancano meno ponti. Se un ponte sbagliato taglia la strada, si toglie quello.
      function aiuto() {
        if (bloccato) return;
        const sol = P.solution, d = Pt.degrees(stato, P);
        let best = -1, bestPunti = -Infinity;
        for (let e = 0; e < m; e++) {
          if (stato[e] === sol[e]) continue;
          let f = e;
          if (sol[e] > 0 && stato[e] === 0) { const x = Pt.crossed(stato, P, e); if (x >= 0) f = x; }
          const E = ed[f], delta = sol[f] - stato[f];
          let punti = f !== e ? 3 : 0;
          for (const v of [E.a, E.b]) {
            const resta = Math.abs(isl[v].k - d[v]);
            if (d[v] + delta === isl[v].k && resta) punti += 10;
            punti -= resta * 0.5;
          }
          if (punti > bestPunti) { bestPunti = punti; best = f; }
        }
        if (best < 0) return;
        stato[best] = sol[best];
        disegnaPonte(best);
        riparti(pb[best], 'aiutata');
        riparti(gi[ed[best].a], 'aiutata');
        riparti(gi[ed[best].b], 'aiutata');
        ctx.aiuto();
        aggiorna();
        if (Pt.isSolved(stato, P)) vinci();
      }

      // ---------- foto: l'arcipelago finito, senza numeri ----------
      function foto() {
        let f = `<svg class="ponti foto" viewBox="${-M} ${-M} ${VB} ${VB}" role="img" aria-label="Arcipelago di ${N} isole collegate">` +
          `<rect class="mare" x="${-M}" y="${-M}" width="${VB}" height="${VB}" rx="44"/>` + onde(P);
        const riga = rigaLibera(P);
        if (riga >= 0) {
          // la barchetta ferma nella riga libera, dove nessun ponte la copre (se possibile)
          let col = Math.floor((n - 1) / 2), bd = Infinity;
          for (let j = 0; j < n; j++) {
            const coperta = ed.some((E, e) => P.solution[e] && !E.h && isl[E.a].j === j && isl[E.a].i < riga && isl[E.b].i > riga);
            const dist = Math.abs(j - (n - 1) / 2) + (coperta ? 100 : 0);
            if (dist < bd) { bd = dist; col = j; }
          }
          f += `<g class="barca" transform="translate(${col * C + C / 2} ${riga * C + C / 2 + 12}) rotate(-4)">${BARCA}</g>`;
        }
        ed.forEach((E, e) => { if (P.solution[e]) f += `<g class="pb">${tavole(P, e, P.solution[e])}</g>`; });
        isl.forEach((v, k) => {
          f += `<g class="pi ok" transform="translate(${cx(k)} ${cy(k)})"><circle class="pi-o" cy="${OMB}" r="${R}"/><circle class="pi-b" r="${R}"/></g>`;
        });
        return f + '</svg>';
      }

      aggiorna();
      return {
        aiuto,
        foto,
        via() {
          cancelAnimationFrame(raf);
          timers.forEach(clearTimeout);
          svg.removeEventListener('pointerdown', giu); svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', su); svg.removeEventListener('pointercancel', su);
        },
      };
    },
  };
})();
