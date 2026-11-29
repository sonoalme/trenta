// Sagoma: trascina i pezzi nella sagoma finché è piena, senza avanzi; tocca un pezzo per girarlo.
// Alla fine i bordi tra i pezzi si fondono, la sagoma si colora come il disegno a ondata e fa un salto.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const C = 40;       // lato di una casella, in unità dell'SVG
  const GAP = 3;      // spazio fra il pezzo e il bordo delle sue caselle (fra due pezzi: il doppio)
  const RP = 9;       // raggio degli angoli dei pezzi
  const RIL = 5;      // rilievo dei pezzi: la stessa forma, più scura, spostata in basso
  const PAD = 10;     // spessore del contorno pieno della sagoma
  const LIFT = 60;    // quanto sta sopra il dito il pezzo trascinato (px)
  const SOGLIA = 8;   // px di movimento oltre i quali il tocco diventa un trascinamento
  // colori caramella dei pezzi: [pieno, rilievo]
  const TINTE = [
    ['#FF6B6B', '#D94848'], ['#4DABF7', '#2384D4'], ['#FFD43B', '#DEAE00'], ['#B07CFF', '#8A55E8'],
    ['#51CF66', '#2FA64A'], ['#FF922B', '#DB6E0A'], ['#F783AC', '#D45A88'], ['#22C3D6', '#0E98AB'],
    ['#A9E34B', '#7EB922'], ['#748FFC', '#4C67E0'], ['#38D9A9', '#14B185'], ['#DA77F2', '#B44FCF'],
  ];
  let conta = 0; // per gli id unici delle clipPath

  function titolo(nome) {
    if (nome === 'note musicali' || nome === 'ciliegie') return 'Sono ' + nome + '!';
    if (nome === 'luna e stella') return 'È la luna con una stella!';
    return (nome.split(' ')[0].endsWith('a') ? 'È una ' : 'È un ') + nome + '!';
  }

  // ---------- contorni arrotondati di un gruppo di caselle ----------
  const f = v => Math.round(v * 10) / 10;
  const f3 = v => Math.round(v * 1000) / 1000;

  // Anelli del bordo, in vertici di griglia, percorsi con le caselle a destra (senso orario sullo schermo).
  // Dove due caselle si toccano solo d'angolo si gira a destra, così ognuna tiene il suo anello.
  function anelli(cells) {
    const set = new Set(cells.map(([x, y]) => x + ',' + y));
    const has = (x, y) => set.has(x + ',' + y);
    const out = new Map();
    const add = (x1, y1, x2, y2) => { const k = x1 + ',' + y1; let l = out.get(k); if (!l) out.set(k, l = []); l.push([x2, y2]); };
    for (const [x, y] of cells) {
      if (!has(x, y - 1)) add(x, y, x + 1, y);
      if (!has(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!has(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!has(x - 1, y)) add(x, y + 1, x, y);
    }
    const loops = [];
    for (const [k0, l0] of out) {
      while (l0.length) {
        const [sx, sy] = k0.split(',').map(Number);
        const loop = [[sx, sy]];
        let [px, py] = l0.pop();
        let dx = px - sx, dy = py - sy, guard = 0;
        while ((px !== sx || py !== sy) && guard++ < 5000) {
          loop.push([px, py]);
          const opts = out.get(px + ',' + py);
          let pick = 0, best = 9;
          opts.forEach(([ax, ay], i) => {
            const ex = ax - px, ey = ay - py;
            const rank = ex === -dy && ey === dx ? 0 : ex === dx && ey === dy ? 1 : 2;
            if (rank < best) { best = rank; pick = i; }
          });
          const [ax, ay] = opts.splice(pick, 1)[0];
          dx = ax - px; dy = ay - py; px = ax; py = ay;
        }
        // tolgo i vertici in mezzo a un lato dritto
        const n = loop.length, pts = [];
        for (let i = 0; i < n; i++) {
          const p = loop[(i - 1 + n) % n], v = loop[i], q = loop[(i + 1) % n];
          if ((v[0] - p[0]) * (q[1] - v[1]) - (v[1] - p[1]) * (q[0] - v[0]) !== 0) pts.push(v);
        }
        if (pts.length >= 4) loops.push(pts);
      }
    }
    return loops;
  }
  // Tracciato SVG delle caselle: bordo spostato verso l'interno di g unità (g < 0 = verso l'esterno),
  // angoli arrotondati di raggio r, tutto traslato di (ox, oy).
  function tracciato(cells, g, r, ox, oy) {
    let d = '';
    for (const loop of anelli(cells)) {
      const n = loop.length;
      const pts = loop.map((v, i) => {
        const p = loop[(i - 1 + n) % n], q = loop[(i + 1) % n];
        const ax = Math.sign(v[0] - p[0]), ay = Math.sign(v[1] - p[1]), bx = Math.sign(q[0] - v[0]), by = Math.sign(q[1] - v[1]);
        // la normale a destra di (dx, dy) sullo schermo è (-dy, dx)
        return [v[0] * C + g * (-ay - by), v[1] * C + g * (ax + bx)];
      });
      for (let i = 0; i < n; i++) {
        const p = pts[(i - 1 + n) % n], v = pts[i], q = pts[(i + 1) % n];
        const l1 = Math.hypot(p[0] - v[0], p[1] - v[1]), l2 = Math.hypot(q[0] - v[0], q[1] - v[1]);
        const rr = Math.min(r, l1 / 2, l2 / 2);
        const a = [v[0] + (p[0] - v[0]) * rr / l1, v[1] + (p[1] - v[1]) * rr / l1];
        const b = [v[0] + (q[0] - v[0]) * rr / l2, v[1] + (q[1] - v[1]) * rr / l2];
        const k = 0.5523;
        d += (i ? 'L' : 'M') + f(a[0] + ox) + ' ' + f(a[1] + oy) +
          'C' + f(a[0] + (v[0] - a[0]) * k + ox) + ' ' + f(a[1] + (v[1] - a[1]) * k + oy) +
          ' ' + f(b[0] + (v[0] - b[0]) * k + ox) + ' ' + f(b[1] + (v[1] - b[1]) * k + oy) +
          ' ' + f(b[0] + ox) + ' ' + f(b[1] + oy);
      }
      d += 'Z';
    }
    return d;
  }

  window.Giochi.sagoma = {
    chip: 'Trascina un pezzo nella sagoma',
    mount(box, P, ctx, extra) {
      const S = window.Sagoma;
      const w = P.w, h = P.h, n = P.pieces.length;
      const base = P.pieces.map(p => p.cells);              // forma nel vassoio (rotazione 0)
      const bW = P.pieces.map(p => p.w), bH = P.pieces.map(p => p.h);
      const turns = new Array(n).fill(0);                    // quarti di giro fatti (crescono sempre)
      const place = new Array(n).fill(null);                 // { x, y } se posato
      const where = new Array(n).fill('vassoio');            // 'vassoio' | 'tavola' | 'volo'
      const occ = new Int16Array(w * h).fill(-1);
      let bloccato = false, drag = null, raf = 0, livello = null;
      const timers = [], voli = [], VOLO = new Array(n).fill(null);
      const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
      const tinta = k => `--pc:${TINTE[k % TINTE.length][0]};--pe:${TINTE[k % TINTE.length][1]}`;
      const rotOf = k => ((turns[k] % 4) + 4) % 4;
      const dimsR = k => (turns[k] & 1 ? [bH[k], bW[k]] : [bW[k], bH[k]]);
      const chiave = cells => cells.join(';');

      // ---------- la tavola ----------
      let minX = w, maxX = -1, minY = h, maxY = -1;
      const celle = [];
      for (let i = 0; i < w * h; i++) {
        if (!P.mask[i]) continue;
        const x = i % w, y = (i / w) | 0;
        celle.push([x, y]);
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      const sw = maxX - minX + 1, sh = maxY - minY + 1, side = Math.max(sw, sh);
      const M = 12, MB = 18;
      const VBW = side * C + 2 * M, VBH = sh * C + M + MB;
      const OX = M + (side - sw) * C / 2 - minX * C, OY = M - minY * C;
      const clipId = 'sg-clip-' + (++conta);
      const contorno = tracciato(celle, -PAD, 12, OX, OY);
      const esatta = tracciato(celle, 0, 8, OX, OY);

      // un pezzo nella sua forma di partenza, centrato sull'origine dai trasformatori: rilievo + forma + bottoni
      function interno(k) {
        const d = tracciato(base[k], GAP, RP, 0, 0);
        let s = `<g class="sg-k"><g class="sg-pe"><path class="sg-p-e" d="${d}"/></g><g class="sg-pm"><path class="sg-p" d="${d}"/>`;
        for (const [x, y] of base[k]) s += `<rect class="sg-p-b" x="${x * C + 12}" y="${y * C + 12}" width="${C - 24}" height="${C - 24}" rx="5"/>`;
        return s + '</g></g>';
      }

      let s = `<svg class="sagoma" viewBox="0 0 ${VBW} ${VBH}" role="img" aria-label="Sagoma da riempire con ${n} pezzi">` +
        `<defs><clipPath id="${clipId}"><path d="${esatta}"/></clipPath></defs><g class="sg-tutto">` +
        `<path class="sg-bordo-e" d="${contorno}" transform="translate(0 5)"/><path class="sg-bordo" d="${contorno}"/><path class="sg-fondo" d="${esatta}"/><g class="sg-celle">`;
      for (const [x, y] of celle) {
        const px = OX + x * C + 3, py = OY + y * C + 3;
        s += `<rect class="sg-cella-e" x="${px}" y="${py + 3}" width="${C - 6}" height="${C - 6}" rx="8"/><rect class="sg-cella" x="${px}" y="${py}" width="${C - 6}" height="${C - 6}" rx="8"/>`;
      }
      s += '</g><g class="sg-fant"></g><g class="sg-pezzi">';
      for (let k = 0; k < n; k++) s += `<g class="sg-pz" data-k="${k}" style="display:none;${tinta(k)}">${interno(k)}</g>`;
      s += `</g><g class="sg-col" clip-path="url(#${clipId})">`;
      for (const [x, y] of celle) s += `<rect class="sg-c" x="${OX + x * C - 0.5}" y="${OY + y * C - 0.5}" width="${C + 1}" height="${C + 1}" style="fill:${P.colors[y * w + x]}"/>`;
      box.innerHTML = s + '</g></g></svg>';
      const svg = box.firstElementChild;
      const tutto = svg.querySelector('.sg-tutto'), fant = svg.querySelector('.sg-fant'), pezzi = svg.querySelector('.sg-pezzi');
      const colEls = [...svg.querySelectorAll('.sg-c')];

      // ---------- il vassoio ----------
      // riquadri tutti uguali, abbastanza grandi per il pezzo più lungo girato in ogni verso
      const D = Math.max(...P.pieces.map(p => Math.max(p.w, p.h)));
      const SV = C * (D + 0.9);
      const cols = n <= 4 ? n : Math.ceil(n / 2);
      let t = `<div class="sagoma sg-vassoio" style="--cols:${cols}">`;
      for (let k = 0; k < n; k++) {
        t += `<div class="sg-slot" data-k="${k}" role="button" aria-label="Pezzo da ${P.pieces[k].size} caselle: trascinalo nella sagoma o toccalo per girarlo">` +
          `<svg viewBox="0 0 ${SV} ${SV}" aria-hidden="true"><g class="sg-pz" transform="translate(${SV / 2} ${SV / 2})" style="${tinta(k)}">${interno(k)}</g></svg></div>`;
      }
      extra.innerHTML = t + '</div>';
      const vassoio = extra.firstElementChild;

      // ---------- molle ----------
      const sp = v => ({ v, s: 0, t: v });
      const BP = [...pezzi.children].map(g => ({
        g, kk: g.firstElementChild, ge: g.querySelector('.sg-pe'), gm: g.querySelector('.sg-pm'),
        x: sp(0), y: sp(0), sc: sp(1), a: sp(0), on: false,
      }));
      const TP = [...vassoio.children].map(slot => {
        const g = slot.querySelector('.sg-pz');
        return { slot, kk: g.firstElementChild, ge: g.querySelector('.sg-pe'), gm: g.querySelector('.sg-pm'), a: sp(0) };
      });

      function ruotaG(ge, gm, k, a) {
        const r = `rotate(${f(a)}) translate(${-bW[k] * C / 2} ${-bH[k] * C / 2})`;
        ge.setAttribute('transform', `translate(0 ${RIL}) ${r}`);
        gm.setAttribute('transform', r);
      }
      function disegnaBP(k) {
        const b = BP[k];
        b.g.setAttribute('transform', `translate(${f(b.x.v)} ${f(b.y.v)}) scale(${f3(b.sc.v)})`);
        ruotaG(b.ge, b.gm, k, b.a.v);
      }
      const disegnaTP = k => ruotaG(TP[k].ge, TP[k].gm, k, TP[k].a.v);
      function disegnaVolo(v) {
        const half = v.px / 2;
        v.el.style.transform = `translate(${f(v.x.v - half)}px,${f(v.y.v - half)}px) scale(${f3(v.sc.v)})`;
        ruotaG(v.ge, v.gm, v.k, v.a.v);
      }
      // un passo di molla; true finché il valore cambia
      function passo(o, K, Dm, eps) {
        if (o.v === o.t && o.s === 0) return false;
        o.s = (o.s + (o.t - o.v) * K) * Dm;
        o.v += o.s;
        if (Math.abs(o.t - o.v) < eps && Math.abs(o.s) < eps) { o.v = o.t; o.s = 0; }
        return true;
      }
      function anima() {
        raf = 0;
        let ancora = false;
        for (let k = 0; k < n; k++) {
          const b = BP[k];
          if (b.on && (passo(b.x, 0.2, 0.66, 0.05) | passo(b.y, 0.2, 0.66, 0.05) | passo(b.sc, 0.22, 0.62, 0.002) | passo(b.a, 0.3, 0.58, 0.1))) { disegnaBP(k); ancora = true; }
          if (passo(TP[k].a, 0.3, 0.58, 0.1)) { disegnaTP(k); ancora = true; }
        }
        for (const v of voli.slice()) {
          const K = v.segue ? 0.42 : 0.2, Dm = v.segue ? 0.56 : 0.7;
          if (passo(v.x, K, Dm, 0.3) | passo(v.y, K, Dm, 0.3) | passo(v.sc, 0.25, 0.62, 0.002) | passo(v.a, 0.3, 0.58, 0.1)) { disegnaVolo(v); ancora = true; }
          else if (!v.segue && v.arriva) { const fn = v.arriva; v.arriva = null; fn(); }
        }
        if (ancora) raf = requestAnimationFrame(anima);
      }
      const spingi = () => { if (!raf) raf = requestAnimationFrame(anima); };
      for (let k = 0; k < n; k++) disegnaTP(k);

      // ---------- coordinate ----------
      const scala = () => (svg.getBoundingClientRect().width / VBW) || 1;          // px per unità della tavola
      function daPx(px, py) { const r = svg.getBoundingClientRect(), sc = (r.width / VBW) || 1; return [(px - r.left) / sc, (py - r.top) / sc]; }
      function aPx(ux, uy) { const r = svg.getBoundingClientRect(), sc = (r.width / VBW) || 1; return [r.left + ux * sc, r.top + uy * sc]; }
      function centro(k, gx, gy) { const [rw, rh] = dimsR(k); return [OX + (gx + rw / 2) * C, OY + (gy + rh / 2) * C]; }
      function inVassoio(k) {
        const r = TP[k].slot.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, sc: (r.width / SV) / scala() };
      }

      // ---------- stato dei pezzi ----------
      const sta = (k, gx, gy) => S.fits(P, occ, base[k], rotOf(k), gx, gy, k);
      function occupa(k) { for (const i of S.cellsAt(base[k], rotOf(k), place[k].x, place[k].y, w, h)) occ[i] = k; }
      function libera(k) { for (let i = 0; i < occ.length; i++) if (occ[i] === k) occ[i] = -1; }
      const avanz = () => ctx.avanz(place.filter(Boolean).length, n, 'Pezzi posati');

      function mostraBP(k, da) {
        const b = BP[k];
        const [tx, ty] = centro(k, place[k].x, place[k].y);
        b.x.v = da.x; b.y.v = da.y; b.sc.v = da.sc; b.a.v = da.a;
        b.x.s = b.y.s = b.sc.s = b.a.s = 0;
        b.x.t = tx; b.y.t = ty; b.sc.t = 1; b.a.t = turns[k] * 90;
        b.on = true; b.g.style.display = '';
        pezzi.appendChild(b.g); // l'ultimo posato sta sopra
        disegnaBP(k); spingi();
      }
      function nascondiBP(k) { BP[k].on = false; BP[k].g.style.display = 'none'; }
      function rimbalza(el) { el.classList.remove('rimbalzo'); void el.getBoundingClientRect(); el.classList.add('rimbalzo'); }

      // ---------- il livello del volo (sopra tutto) ----------
      function nuovoVolo(k, x, y, sc, a) {
        if (!livello) { livello = document.createElement('div'); livello.className = 'sagoma sg-volo'; document.body.appendChild(livello); }
        const s0 = scala(), px = SV * s0;
        livello.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${SV} ${SV}" aria-hidden="true" style="width:${f(px)}px;height:${f(px)}px">` +
          `<g class="sg-pz" transform="translate(${SV / 2} ${SV / 2})" style="${tinta(k)}">${interno(k)}</g></svg>`);
        const el = livello.lastElementChild, g = el.firstElementChild;
        const v = { k, el, kk: g.firstElementChild, ge: g.querySelector('.sg-pe'), gm: g.querySelector('.sg-pm'), px, s0, x: sp(x), y: sp(y), sc: sp(sc), a: sp(a), segue: false, arriva: null };
        voli.push(v); VOLO[k] = v;
        disegnaVolo(v);
        return v;
      }
      function togliVolo(v) {
        v.arriva = null;
        v.el.remove();
        const i = voli.indexOf(v); if (i >= 0) voli.splice(i, 1);
        if (VOLO[v.k] === v) VOLO[v.k] = null;
        if (livello && !voli.length) { livello.remove(); livello = null; }
      }
      // il pezzo in volo torna nel suo posto del vassoio, poi un rimbalzo
      function torna(k, v) {
        const q = inVassoio(k);
        v.segue = false;
        v.x.t = q.x; v.y.t = q.y; v.sc.t = q.sc * scala() / v.s0; v.a.t = turns[k] * 90;
        where[k] = 'volo';
        v.arriva = () => {
          togliVolo(v);
          const tp = TP[k];
          tp.a.v = tp.a.t = turns[k] * 90; tp.a.s = 0; disegnaTP(k);
          tp.slot.classList.remove('vuoto'); rimbalza(tp.kk);
          where[k] = 'vassoio';
        };
        later(() => { if (v.arriva) { const fn = v.arriva; v.arriva = null; fn(); } }, 1100);
        spingi();
      }
      // dal volo alla tavola: il pezzo parte da dove si vede e si aggancia con una molla
      function posaDaVolo(k, gx, gy, v) {
        const [ux, uy] = daPx(v.x.v, v.y.v);
        const da = { x: ux, y: uy, sc: v.sc.v * v.s0 / scala(), a: v.a.v };
        togliVolo(v);
        place[k] = { x: gx, y: gy }; occupa(k); where[k] = 'tavola';
        mostraBP(k, da);
      }
      function mandaNelVassoio(j) {
        if (where[j] === 'tavola') {
          const b = BP[j], [px, py] = aPx(b.x.v, b.y.v);
          nascondiBP(j); libera(j); place[j] = null;
          torna(j, nuovoVolo(j, px, py, b.sc.v, b.a.v));
        } else if (where[j] === 'volo' && VOLO[j]) {
          libera(j); place[j] = null;
          torna(j, VOLO[j]);
        }
      }

      // ---------- l'ombra dove si aggancerebbe ----------
      let fantKey = '';
      function fantasma(k, snap) {
        const key = snap ? k + ':' + rotOf(k) + ':' + snap.x + ':' + snap.y : '';
        if (key === fantKey) return;
        fantKey = key;
        if (!snap) { fant.innerHTML = ''; return; }
        fant.setAttribute('style', tinta(k));
        fant.innerHTML = `<path d="${tracciato(S.rotateCells(base[k], rotOf(k)), GAP, RP, OX + snap.x * C, OY + snap.y * C)}"/>`;
      }
      const nascondiFantasma = () => fantasma(0, null);
      // la posizione più vicina dove il pezzo sta (perdona quasi mezza casella), oppure null
      function aggancio(k, fx, fy) {
        const rx = Math.round(fx), ry = Math.round(fy);
        if (sta(k, rx, ry)) return { x: rx, y: ry };
        const c = [];
        for (const x of [Math.floor(fx), Math.ceil(fx)]) for (const y of [Math.floor(fy), Math.ceil(fy)]) c.push({ x, y, d: (x - fx) ** 2 + (y - fy) ** 2 });
        c.sort((a, b) => a.d - b.d);
        for (const p of c) if (p.d < 0.75 && sta(k, p.x, p.y)) return { x: p.x, y: p.y };
        return null;
      }

      // ---------- tocchi e trascinamenti ----------
      function inizia(e, k, src, el) {
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        ctx.inizia();
        drag = { id: e.pointerId, k, src, x0: e.clientX, y0: e.clientY, moved: false, lift: e.pointerType === 'mouse' ? 0 : LIFT, snap: null, from: null, volo: null };
      }
      function giuTavola(e) {
        if (bloccato || drag || e.button > 0) return;
        const [ux, uy] = daPx(e.clientX, e.clientY);
        const gx = Math.floor((ux - OX) / C), gy = Math.floor((uy - OY) / C);
        if (gx < 0 || gy < 0 || gx >= w || gy >= h) return;
        const k = occ[gy * w + gx];
        if (k < 0 || where[k] !== 'tavola') return;
        inizia(e, k, 'tavola', svg);
      }
      function giuVassoio(e) {
        if (bloccato || drag || e.button > 0) return;
        const slot = e.target.closest('.sg-slot'); if (!slot) return;
        const k = +slot.dataset.k;
        if (where[k] !== 'vassoio') return;
        inizia(e, k, 'vassoio', slot);
      }
      function alza() {
        const d = drag, k = d.k;
        d.moved = true;
        let da;
        if (d.src === 'vassoio') {
          da = inVassoio(k); da.a = TP[k].a.v;
          TP[k].slot.classList.add('vuoto');
        } else {
          const b = BP[k], [px, py] = aPx(b.x.v, b.y.v);
          da = { x: px, y: py, sc: b.sc.v, a: b.a.v };
          d.from = { x: place[k].x, y: place[k].y, rot: rotOf(k) };
          nascondiBP(k); libera(k); place[k] = null; avanz();
        }
        where[k] = 'volo';
        const v = nuovoVolo(k, da.x, da.y, da.sc, da.a);
        v.segue = true; v.sc.t = 1; v.a.t = turns[k] * 90;
        d.volo = v;
        ctx.tocco();
      }
      function segui(px, py) {
        const d = drag, k = d.k, v = d.volo;
        v.x.t = px; v.y.t = py - d.lift;
        const [ux, uy] = daPx(px, py - d.lift);
        const [rw, rh] = dimsR(k);
        d.snap = aggancio(k, (ux - OX) / C - rw / 2, (uy - OY) / C - rh / 2);
        fantasma(k, d.snap);
        spingi();
      }
      function muovi(e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
          if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < SOGLIA) return;
          alza();
        }
        segui(e.clientX, e.clientY);
      }
      function lascia(d) {
        const k = d.k, v = d.volo;
        nascondiFantasma();
        v.segue = false;
        if (!d.snap) { torna(k, v); ctx.tocco(); return; }
        const uguale = d.from && d.from.x === d.snap.x && d.from.y === d.snap.y && d.from.rot === rotOf(k);
        posaDaVolo(k, d.snap.x, d.snap.y, v);
        if (uguale) ctx.tocco(); else ctx.mossa(true);
        avanz();
        controlla();
      }
      function su(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null;
        if (!d.moved) gira(d.k); else lascia(d);
      }
      function annulla(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null;
        if (!d.moved) return;
        nascondiFantasma();
        d.volo.segue = false;
        if (d.from && sta(d.k, d.from.x, d.from.y)) { posaDaVolo(d.k, d.from.x, d.from.y, d.volo); avanz(); }
        else torna(d.k, d.volo);
      }

      // un tocco senza trascinare: un quarto di giro in senso orario
      function gira(k) {
        if (where[k] === 'vassoio') {
          turns[k]++; TP[k].a.t = turns[k] * 90;
          ctx.tocco(); spingi();
          return;
        }
        if (where[k] !== 'tavola') return;
        const old = place[k], [ow, oh] = dimsR(k);
        libera(k); place[k] = null; turns[k]++;
        const [rw, rh] = dimsR(k);
        // gira intorno al suo centro; se il centro cade a metà casella provo le due caselle vicine
        const fx = old.x + (ow - rw) / 2, fy = old.y + (oh - rh) / 2;
        let nuovo = null;
        for (const y of new Set([Math.floor(fy), Math.ceil(fy)])) for (const x of new Set([Math.floor(fx), Math.ceil(fx)])) if (!nuovo && sta(k, x, y)) nuovo = { x, y };
        const b = BP[k];
        if (nuovo) {
          place[k] = nuovo; occupa(k);
          const [tx, ty] = centro(k, nuovo.x, nuovo.y);
          b.x.t = tx; b.y.t = ty; b.a.t = turns[k] * 90;
          pezzi.appendChild(b.g);
          ctx.mossa(true); avanz(); spingi();
          controlla();
        } else {
          // girato non sta più: torna nel vassoio, finendo di girare in volo
          const [px, py] = aPx(b.x.v, b.y.v);
          nascondiBP(k);
          torna(k, nuovoVolo(k, px, py, b.sc.v, b.a.v));
          ctx.tocco(); avanz();
        }
      }

      vassoio.addEventListener('pointerdown', giuVassoio);
      vassoio.addEventListener('pointermove', muovi);
      vassoio.addEventListener('pointerup', su);
      vassoio.addEventListener('pointercancel', annulla);
      svg.addEventListener('pointerdown', giuTavola);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', su);
      svg.addEventListener('pointercancel', annulla);

      // ---------- fine ----------
      function controlla() {
        if (bloccato || place.some(p => !p)) return;
        if (S.isSolved(P, place.map((p, k) => ({ rot: rotOf(k), x: p.x, y: p.y })))) vinci();
      }
      function vinci() {
        bloccato = true; drag = null; nascondiFantasma();
        const ritardo = voli.length ? 520 : 0; // se un pezzo è ancora in volo, aspetto che atterri
        // l'onda parte dal centro della sagoma
        let mx = 0, my = 0;
        for (const [x, y] of celle) { mx += x + 0.5; my += y + 0.5; }
        mx /= celle.length; my /= celle.length;
        const dist = celle.map(([x, y]) => Math.hypot(x + 0.5 - mx, y + 0.5 - my));
        const dmax = Math.max(...dist);
        const passoMs = Math.max(70, Math.min(130, 1150 / (dmax + 1)));
        const t0 = ritardo + 320;
        later(() => svg.classList.add('fine'), ritardo); // i bordi tra i pezzi si fondono
        celle.forEach((c, j) => later(() => colEls[j].classList.add('on'), t0 + dist[j] * passoMs));
        const giri = Math.floor(dmax);
        for (let d = 0; d <= giri; d++) later(() => ctx.nota(2 + d), t0 + d * passoMs);
        const salto = t0 + dmax * passoMs + 420;
        later(() => { tutto.classList.add('salta'); ctx.nota(giri + 4); }, salto); // prende vita
        ctx.vinto({ titolo: titolo(P.name), dettaglio: n + ' pezzi, nessun avanzo.', par: n, oro: 'mosse' }, Math.round(salto + 900));
      }

      // ---------- aiuto ----------
      // posa un pezzo dove sta nella divisione generata, con la rotazione giusta, togliendo chi occupa quelle caselle
      const slotCelle = P.pieces.map(p => S.cellsAt(p.cells, p.sol.rot, p.sol.x, p.sol.y, w, h).sort((a, b) => a - b));
      const forme = P.pieces.map(p => p.shape);
      const celleDi = k => S.cellsAt(base[k], rotOf(k), place[k].x, place[k].y, w, h).sort((a, b) => a - b);
      function aiuto() {
        if (bloccato || drag) return;
        // posti della divisione già occupati da un pezzo uguale, nel modo giusto
        const fatto = new Array(n).fill(-1), usato = new Set();
        for (let q = 0; q < n; q++) {
          const k0 = occ[slotCelle[q][0]];
          if (k0 >= 0 && place[k0] && !usato.has(k0) && forme[k0] === forme[q] && celleDi(k0).join() === slotCelle[q].join()) { fatto[q] = k0; usato.add(k0); }
        }
        // il posto da riempire: prima uno libero, se no quello con meno pezzi da togliere
        let q = -1, meno = Infinity;
        for (let t = 0; t < n; t++) {
          if (fatto[t] >= 0) continue;
          const altri = new Set(slotCelle[t].map(i => occ[i]).filter(j => j >= 0)).size;
          if (altri < meno) { meno = altri; q = t; }
        }
        if (q < 0) return;
        // il pezzo: quello della divisione, o uno uguale non ancora a posto (meglio se nel vassoio)
        let kk = usato.has(q) ? -1 : q;
        if (kk < 0) for (let j = 0; j < n; j++) if (!usato.has(j) && forme[j] === forme[q] && (kk < 0 || where[j] === 'vassoio')) kk = j;
        if (kk < 0 || (where[kk] === 'volo' && !VOLO[kk])) return;
        new Set(slotCelle[q].map(i => occ[i]).filter(j => j >= 0 && j !== kk)).forEach(mandaNelVassoio);
        // lo prendo da dove si trova
        let da;
        if (where[kk] === 'tavola') {
          const b = BP[kk], [px, py] = aPx(b.x.v, b.y.v);
          da = { x: px, y: py, sc: b.sc.v, a: b.a.v };
          nascondiBP(kk); libera(kk); place[kk] = null;
        } else if (where[kk] === 'vassoio') {
          da = inVassoio(kk); da.a = TP[kk].a.v;
          TP[kk].slot.classList.add('vuoto');
        } else {
          const v = VOLO[kk];
          da = { x: v.x.v, y: v.y.v, sc: v.sc.v * v.s0 / scala(), a: v.a.v };
          togliVolo(v);
          if (place[kk]) { libera(kk); place[kk] = null; }
        }
        // la rotazione giusta, girando il meno possibile in senso orario
        const forma = S.normalize(slotCelle[q].map(i => [i % w, (i / w) | 0]));
        for (let r = 0; r < 4; r++) if (chiave(S.rotateCells(base[kk], rotOf(kk) + r)) === chiave(forma)) { turns[kk] += r; break; }
        const gx = Math.min(...slotCelle[q].map(i => i % w)), gy = Math.min(...slotCelle[q].map(i => (i / w) | 0));
        place[kk] = { x: gx, y: gy }; occupa(kk); where[kk] = 'volo';
        const v = nuovoVolo(kk, da.x, da.y, da.sc, da.a);
        const [cx, cy] = centro(kk, gx, gy), [tx, ty] = aPx(cx, cy);
        v.x.t = tx; v.y.t = ty; v.sc.t = 1; v.a.t = turns[kk] * 90;
        v.arriva = () => {
          togliVolo(v);
          where[kk] = 'tavola';
          mostraBP(kk, { x: cx, y: cy, sc: 1, a: turns[kk] * 90 });
          rimbalza(BP[kk].kk);
        };
        later(() => { if (v.arriva) { const fn = v.arriva; v.arriva = null; fn(); } }, 1100);
        spingi();
        ctx.aiuto();
        avanz();
        controlla();
      }

      avanz();
      return {
        aiuto,
        // il disegno a colori finito, dentro il contorno della sagoma
        foto() {
          const m = PAD + 8, L = side * C + 2 * m;
          const x0 = minX * C - (side - sw) * C / 2 - m, y0 = minY * C - (side - sh) * C / 2 - m;
          let ft = `<svg viewBox="${x0} ${y0} ${L} ${L}" role="img" aria-label="${P.name}">` +
            `<path d="${tracciato(celle, -PAD, 12, 0, 0)}" style="fill:var(--line)"/>`;
          for (const [x, y] of celle) ft += `<rect x="${x * C}" y="${y * C}" width="${C + 0.6}" height="${C + 0.6}" style="fill:${P.colors[y * w + x]}"/>`;
          return ft + '</svg>';
        },
        via() {
          cancelAnimationFrame(raf); raf = 0;
          timers.forEach(clearTimeout);
          drag = null;
          vassoio.removeEventListener('pointerdown', giuVassoio);
          vassoio.removeEventListener('pointermove', muovi);
          vassoio.removeEventListener('pointerup', su);
          vassoio.removeEventListener('pointercancel', annulla);
          svg.removeEventListener('pointerdown', giuTavola);
          svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', su);
          svg.removeEventListener('pointercancel', annulla);
          voli.slice().forEach(togliVolo);
          if (livello) { livello.remove(); livello = null; }
        },
      };
    },
  };
})();
