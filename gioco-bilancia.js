// Bilancia: appendi i pesi del vassoio ai ganci liberi perché ogni asta del mobile stia dritta.
// Le aste si inclinano davvero (con una molla) secondo lo squilibrio: si vede subito se una mossa aiuta.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  // Colori caramella dei pesi, per valore: corpo, rilievo, numero.
  const CAR = [null,
    ['#FF6FA3', '#DE4A80', '#fff'], // 1 rosa
    ['#FF9A3C', '#DE761B', '#fff'], // 2 arancio
    ['#3DB2FF', '#1C8EDD', '#fff'], // 3 azzurro
    ['#A17BFF', '#7E57EC', '#fff'], // 4 viola
    ['#FF5A52', '#D73B34', '#fff'], // 5 rosso
    ['#FFC21A', '#DB9E00', '#6B4700'], // 6 giallo
    ['#6C7BFF', '#4A58E3', '#fff'], // 7 indaco
    ['#E05BD8', '#B93AB1', '#fff'], // 8 fucsia
    ['#A0704E', '#7B5034', '#fff'], // 9 caramello
  ];
  const DEG = 180 / Math.PI;
  const f1 = v => Math.round(v * 10) / 10;
  const f2 = v => Math.round(v * 100) / 100;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  // Goccia appesa per la punta: punta in (0, 0), tondo di raggio R con il centro in (0, 1.25 R).
  function goccia(R) {
    const c = 1.25 * R, tx = f2(0.6 * R), ty = f2(c - 0.8 * R);
    return `M0 0L${tx} ${ty}A${f2(R)} ${f2(R)} 0 1 1 ${-tx} ${ty}Z`;
  }
  // Il disegno di un peso (senza posizione). o.fisso: anellino in cima; o.pulito: senza numero (per la tessera).
  function pesoSVG(v, o) {
    o = o || {};
    const R = window.Bilancia.raggio(v), c = 1.25 * R, col = CAR[v], d = goccia(R);
    const pieno = k => `fill="${k}" stroke="${k}" stroke-width="3" stroke-linejoin="round"`;
    const lx = f1(-0.42 * R), ly = f1(c - 0.4 * R);
    let s = '';
    if (!o.pulito) s += `<circle class="bl-alone" cy="${f1(c)}" r="${f1(R + 9)}" fill="${col[0]}"/>`;
    s += `<path d="${d}" transform="translate(0 4.5)" ${pieno(col[1])}/>`;
    s += `<path d="${d}" ${pieno(col[0])}/>`;
    s += `<ellipse cx="${lx}" cy="${ly}" rx="${f1(0.22 * R)}" ry="${f1(0.13 * R)}" transform="rotate(-38 ${lx} ${ly})" fill="#fff" fill-opacity=".5"/>`;
    if (o.pulito) return s;
    s += `<path class="bl-lampo" d="${d}" ${pieno('#fff')}/>`;
    s += `<text x="0" y="${f1(c)}" dy=".36em" font-size="${f1(1.08 * R)}" fill="${col[2]}">${v}</text>`;
    if (o.fisso) s += '<circle class="bl-anello" cy="-1.5" r="5"/>';
    return s;
  }
  // L'asta nel suo sistema: fulcro in (0, 0), ganci a pos × u. Tacche a ogni passo per contare le distanze.
  function astaSVG(a, P, pulita) {
    const m = f1(a.mezza), maxP = Math.round((a.mezza - window.Bilancia.GEOM.TAPPO) / a.u);
    let s = `<rect class="bl-ar" x="${-m}" y="-1" width="${f1(2 * m)}" height="12" rx="6"/>` +
      `<rect class="bl-ab" x="${-m}" y="-6" width="${f1(2 * m)}" height="12" rx="6"/>`;
    for (let k = 1; k <= maxP; k++) for (const sg of [-1, 1]) s += `<circle class="bl-tacca" cx="${f1(sg * k * a.u)}" r="2.3"/>`;
    for (const h of a.ganci) s += `<circle class="bl-gk" cx="${f1(P.ganci[h].pos * a.u)}" cy="6.5" r="3.6"/>`;
    s += '<circle class="bl-perno-o" cy="2.5" r="9"/><circle class="bl-perno" r="9"/>';
    if (!pulita) s += '<circle class="bl-perno-c" r="3.6"/>';
    return s;
  }

  window.Giochi.bilancia = {
    chip: 'Trascina un peso su un gancio',
    mount(box, P, ctx, extra) {
      const B = window.Bilancia;
      const W = P.W, H = P.H, X0 = P.X0, Y0 = P.Y0, nA = P.aste.length, nG = P.ganci.length;
      const ORD = P.postordine;
      const stato = P.inizio.slice();
      const items = P.vassoio.map((v, k) => ({ k, v, h: -1 })); // h = gancio a cui è appeso, −1 nel vassoio
      const appeso = new Array(nG).fill(-1);                     // gancio → peso del vassoio appeso lì
      const pesiH = P.ganci.filter(g => g.figlia < 0).map(g => g.id);
      // molle: aste (angolo in radianti) e pesi (lunghezza del filo, oscillazione)
      const th = new Float64Array(nA), om = new Float64Array(nA), tgt = new Float64Array(nA);
      const len = new Float64Array(nG).fill(P.FILO), lv = new Float64Array(nG), ph = new Float64Array(nG), pv = new Float64Array(nG);
      let bloccato = false, raf = 0, last = 0, drag = null, volo = null, scelto = -1, giro = null, dritteOra = [];
      const timers = [], volanti = new Set();
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

      // ---------- il disegno ----------
      let s = `<svg class="bilancia" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mobile con ${nA} ${nA === 1 ? 'asta' : 'aste'} da mettere in equilibrio">` +
        `<g class="bl-soff"><rect class="bl-soff-o" x="${f1(X0 - 24)}" y="-4" width="48" height="16" rx="8"/><rect class="bl-soff-b" x="${f1(X0 - 24)}" y="-8" width="48" height="16" rx="8"/></g>`;
      s += '<g class="bl-fili"><line class="bl-filo" data-f="-1"/>';
      for (let h = 0; h < nG; h++) s += `<line class="bl-filo" data-f="${h}"/>`;
      s += '</g><g class="bl-aste">';
      for (let i = 0; i < nA; i++) s += `<g class="bl-asta" data-a="${i}">${astaSVG(P.aste[i], P)}</g>`;
      s += '</g><g class="bl-vuoti">';
      const yA = P.FILO + 11;
      for (const h of pesiH) {
        if (P.ganci[h].fisso) continue;
        s += `<g class="bl-gv" data-h="${h}"><line class="bl-gfilo" y1="2" y2="${P.FILO}"/><circle class="bl-ganello" cy="${yA}" r="11"/><circle class="bl-hit" cy="${yA + 2}" r="24"/></g>`;
      }
      s += '</g><g class="bl-pesi">';
      for (const h of pesiH) s += `<g class="bl-pw${P.ganci[h].fisso ? ' fisso' : ''}" data-h="${h}"></g>`;
      box.innerHTML = s + '</g></svg>';
      const svg = box.firstElementChild;
      const filoEl = {};
      svg.querySelectorAll('.bl-filo').forEach(l => { filoEl[l.dataset.f] = l; });
      const astaEl = [...svg.querySelectorAll('.bl-asta')];
      const gvEl = {}, pwEl = {};
      svg.querySelectorAll('.bl-gv').forEach(g => { gvEl[g.dataset.h] = g; });
      svg.querySelectorAll('.bl-pw').forEach(g => { pwEl[g.dataset.h] = g; });
      const gruppoPesi = svg.querySelector('.bl-pesi');

      function vesti(h) {
        const g = pwEl[h], v = stato[h];
        if (!v) { g.innerHTML = ''; g.style.display = 'none'; if (gvEl[h]) gvEl[h].style.display = ''; filoEl[h].style.display = 'none'; return; }
        const R = B.raggio(v);
        g.innerHTML = `<circle class="bl-hit" cy="${f1(1.25 * R)}" r="${f1(Math.max(R + 6, 21))}"/><g class="k">${pesoSVG(v, { fisso: P.ganci[h].fisso })}</g>`;
        g.style.display = '';
        filoEl[h].style.display = '';
        if (gvEl[h]) gvEl[h].style.display = 'none';
      }
      for (const h of pesiH) vesti(h);

      // ---------- il vassoio ----------
      extra.innerHTML = '<div class="bl-vassoio" role="group" aria-label="Pesi da appendere">' + items.map(it => {
        const R = B.raggio(it.v), w = 2 * R + 8, hh = 2.25 * R + 12;
        return `<button type="button" class="bl-t" data-k="${it.k}" aria-label="Peso ${it.v}"><svg viewBox="${f1(-w / 2)} -5 ${f1(w)} ${f1(hh)}" width="${f1(w)}" height="${f1(hh)}" aria-hidden="true"><g class="k">${pesoSVG(it.v)}</g></svg></button>`;
      }).join('') + '<p class="bl-msg">Tutti i pesi sono appesi. Tocca un peso per riprenderlo.</p></div>';
      const vass = extra.firstElementChild;
      const tEl = [...vass.querySelectorAll('.bl-t')];
      function mostraVassoio() {
        items.forEach(it => tEl[it.k].classList.toggle('via', it.h >= 0));
        vass.classList.toggle('vuoto', items.every(it => it.h >= 0));
      }
      mostraVassoio();
      function riaccendi(el, cls) { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }

      // ---------- posizioni ----------
      // Dall'alto: il fulcro di ogni asta pende dal suo gancio (il filo resta verticale, si sposta solo l'attacco).
      function calcola(ang) {
        const piv = new Array(nA), hp = new Array(nG);
        for (let j = ORD.length - 1; j >= 0; j--) {
          const i = ORD[j], a = P.aste[i];
          piv[i] = a.padre < 0 ? [X0, Y0] : [hp[a.gancio][0], hp[a.gancio][1] + P.CALO];
          const c = Math.cos(ang[i]), sn = Math.sin(ang[i]);
          for (const h of a.ganci) { const x = P.ganci[h].pos * a.u; hp[h] = [piv[i][0] + x * c, piv[i][1] + x * sn]; }
        }
        return { piv, hp };
      }
      const linea = (l, x1, y1, x2, y2) => { l.setAttribute('x1', f1(x1)); l.setAttribute('y1', f1(y1)); l.setAttribute('x2', f1(x2)); l.setAttribute('y2', f1(y2)); };
      let ultimePos = null;
      function disegna() {
        const { piv, hp } = calcola(th);
        ultimePos = { piv, hp };
        const sc = giro ? giro.s : 1, sn = giro ? giro.z : 0;
        const X = x => X0 + (x - X0) * sc;
        linea(filoEl[-1], X0, 6, X0, Y0);
        for (let i = 0; i < nA; i++) {
          astaEl[i].setAttribute('transform', `translate(${f1(X(piv[i][0]))} ${f1(piv[i][1])})` + (giro ? ` scale(${f2(sc)} 1)` : '') + ` rotate(${f2(th[i] * DEG)})`);
        }
        const prof = [];
        for (let h = 0; h < nG; h++) {
          const g = P.ganci[h], p = hp[h];
          if (g.figlia >= 0) { const q = piv[g.figlia]; linea(filoEl[h], X(p[0]), p[1], X(q[0]), q[1] - 6); continue; }
          if (!stato[h]) { gvEl[h].setAttribute('transform', `translate(${f1(X(p[0]))} ${f1(p[1])})`); continue; }
          const tx = p[0] + len[h] * Math.sin(ph[h]), ty = p[1] + len[h] * Math.cos(ph[h]);
          linea(filoEl[h], X(p[0]), p[1], X(tx), ty);
          let t = `translate(${f1(X(tx))} ${f1(ty)}) rotate(${f1(-ph[h] * DEG)})`;
          if (giro) { const z = (tx - X0) * sn; t += ` scale(${f2(1 + z / 650)})`; prof.push([z, h]); }
          pwEl[h].setAttribute('transform', t);
        }
        // nel giro finale i pesi più vicini passano davanti
        if (giro && prof.length) {
          prof.sort((a, b) => a[0] - b[0]);
          const ord = prof.map(x => x[1]).join(',');
          if (ord !== giro.ord) { giro.ord = ord; prof.forEach(([, h]) => gruppoPesi.appendChild(pwEl[h])); }
        }
      }

      // ---------- molle ----------
      function passo(dt) {
        let muove = false;
        for (let i = 0; i < nA; i++) {
          om[i] += (110 * (tgt[i] - th[i]) - 8.5 * om[i]) * dt;
          th[i] += om[i] * dt;
          if (Math.abs(tgt[i] - th[i]) > 1e-4 || Math.abs(om[i]) > 1e-3) muove = true;
          else { th[i] = tgt[i]; om[i] = 0; }
        }
        for (const h of pesiH) {
          if (!stato[h]) continue;
          lv[h] += (260 * (P.FILO - len[h]) - 11 * lv[h]) * dt;
          len[h] += lv[h] * dt;
          pv[h] += (-30 * ph[h] - 3 * pv[h]) * dt;
          ph[h] += pv[h] * dt;
          if (Math.abs(P.FILO - len[h]) > 0.02 || Math.abs(lv[h]) > 0.05 || Math.abs(ph[h]) > 1e-3 || Math.abs(pv[h]) > 1e-3) muove = true;
          else { len[h] = P.FILO; lv[h] = 0; ph[h] = 0; pv[h] = 0; }
        }
        return muove;
      }
      function anima(now) {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        const n = Math.max(1, Math.ceil(dt * 120));
        let muove = false;
        for (let k = 0; k < n; k++) muove = passo(dt / n) || muove;
        if (giro) muove = aggiornaGiro(now) || muove;
        if (volo) muove = dondolaVolo(dt) || muove;
        disegna();
        raf = muove ? requestAnimationFrame(anima) : 0;
      }
      function spingi() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(anima); } }

      // ---------- stato del gioco ----------
      function aggiorna() {
        const sq = P.squilibri(stato);
        const dr = sq.map(q => q.diff === 0);
        sq.forEach((q, i) => {
          tgt[i] = P.angolo(i, q.diff) / DEG;
          astaEl[i].classList.toggle('dritta', dr[i]);
          if (dr[i] && dritteOra.length && !dritteOra[i]) riaccendi(astaEl[i], 'appena');
        });
        dritteOra = dr;
        const n = dr.filter(Boolean).length, resto = items.filter(it => it.h < 0).length;
        ctx.avanz(n, nA, 'Aste in equilibrio', n === nA && resto ? (resto === 1 ? 'manca 1 peso' : 'mancano ' + resto + ' pesi') : undefined);
        spingi();
        return dr;
      }
      // Appende il peso k del vassoio al gancio h (se c'era un peso mobile torna nel vassoio).
      // da = punto (unità del viewBox) dove si trovava la punta del peso: decide quanto dondola.
      function appendi(k, h, da) {
        const via = stato[h] && appeso[h] >= 0 ? appeso[h] : -1;
        if (via >= 0) { items[via].h = -1; appeso[h] = -1; }
        items[k].h = h; appeso[h] = k; stato[h] = items[k].v;
        vesti(h);
        const p = ultimePos ? ultimePos.hp[h] : calcola(th).hp[h];
        len[h] = 3; lv[h] = 0; pv[h] = 0;
        ph[h] = da ? lim(Math.atan2(da.x - p[0], Math.max(14, da.y - p[1])), -0.75, 0.75) : 0.3;
        riaccendi(pwEl[h].querySelector('.k'), 'nuovo');
        mostraVassoio();
        if (via >= 0) riaccendi(tEl[via], 'torna');
      }
      function togli(h) {
        const k = appeso[h];
        if (k < 0) return -1;
        items[k].h = -1; appeso[h] = -1; stato[h] = 0;
        vesti(h);
        mostraVassoio();
        return k;
      }
      function posa(k, h, da) {
        const prima = dritteOra.slice();
        appendi(k, h, da);
        const ora = aggiorna();
        ctx.mossa(ora.some((x, i) => x && !prima[i]));
        if (P.isSolved(stato)) vinci();
      }
      function scegli(k) {
        if (scelto >= 0) tEl[scelto].classList.remove('scelto');
        scelto = k;
        if (k >= 0) tEl[k].classList.add('scelto');
        svg.classList.toggle('scegli', k >= 0);
      }

      // ---------- trascinamento: un livello sopra tutto, con il peso un po' sopra il dito ----------
      const SOPRA = 22;
      function scala() { return svg.getBoundingClientRect().width / W; }
      function creaVolo(v) {
        const sc = scala(), R = B.raggio(v), w = 2 * R + 14, hh = 2.25 * R + 24;
        const el = document.createElement('div');
        el.className = 'bl-volo';
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = `<svg viewBox="${f1(-w / 2)} -9 ${f1(w)} ${f1(hh)}" width="${f1(w * sc)}" height="${f1(hh * sc)}"><g class="k">${pesoSVG(v)}</g></svg>`;
        el.style.transformOrigin = `${f1(w / 2 * sc)}px ${f1(9 * sc)}px`;
        document.body.appendChild(el);
        volanti.add(el);
        return { el, v, R, w, hh, sc, ang: 0, av: 0, vx: 0, px: null, tx: 0, ty: 0 };
      }
      // posizione della punta del peso in volo (pixel dello schermo)
      function puntaVolo(o, x, y) { return { x, y: y - SOPRA - 2.25 * o.R * o.sc }; }
      function piazzaVolo(o, tx, ty, ang) {
        o.tx = tx; o.ty = ty;
        o.el.style.transform = `translate(${f1(tx - o.w / 2 * o.sc)}px, ${f1(ty - 9 * o.sc)}px) rotate(${f1(ang)}deg)`;
      }
      function dondolaVolo(dt) {
        if (!volo || !drag) return false;
        const t = puntaVolo(volo, drag.x, drag.y);
        if (volo.px != null && dt > 0) volo.vx += ((t.x - volo.px) / dt - volo.vx) * 0.3;
        volo.px = t.x;
        const meta = lim(volo.vx * 0.045, -32, 32);
        volo.av += (90 * (meta - volo.ang) - 9 * volo.av) * dt;
        volo.ang += volo.av * dt;
        piazzaVolo(volo, t.x, t.y, volo.ang);
        return true;
      }
      const inSvg = (cx, cy) => { const r = svg.getBoundingClientRect(); return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H }; };
      const suSchermo = (x, y) => { const r = svg.getBoundingClientRect(); return { x: r.left + x / W * r.width, y: r.top + y / H * r.height }; };
      // il gancio più vicino al peso in volo: vuoto, oppure con un peso mobile (che verrà scambiato)
      function mira() {
        const t = puntaVolo(volo, drag.x, drag.y), q = inSvg(t.x, t.y);
        const c = { x: q.x, y: q.y + 1.25 * volo.R };
        const hp = (ultimePos || calcola(th)).hp;
        let best = -1, bd = 46;
        for (const h of pesiH) {
          if (P.ganci[h].fisso) continue;
          const R = stato[h] ? B.raggio(stato[h]) : volo.R;
          const d = Math.hypot(c.x - hp[h][0], c.y - (hp[h][1] + P.FILO + 1.25 * R));
          if (d < bd) { bd = d; best = h; }
        }
        if (best !== drag.mira) {
          if (drag.mira >= 0) { const e = gvEl[drag.mira]; e.classList.remove('mira'); pwEl[drag.mira].classList.remove('mira'); }
          if (best >= 0) (stato[best] ? pwEl[best] : gvEl[best]).classList.add('mira');
          drag.mira = best;
        }
        return q;
      }
      function decolla() {
        drag.vola = true;
        if (drag.da >= 0) { togli(drag.da); aggiorna(); tEl[drag.k].classList.add('preso'); tEl[drag.k].classList.remove('via'); }
        else tEl[drag.k].classList.add('preso');
        scegli(-1);
        volo = creaVolo(drag.v);
        const t = puntaVolo(volo, drag.x, drag.y);
        piazzaVolo(volo, t.x, t.y, 0);
        svg.classList.add('trascina');
        spingi();
      }
      // il peso in volo torna al suo posto nel vassoio
      function rientra(o, k) {
        const b = tEl[k];
        b.classList.remove('via');
        b.classList.add('preso');
        const rb = b.getBoundingClientRect();
        o.el.style.transition = 'transform .3s cubic-bezier(.3,.8,.4,1)';
        const sc2 = 1 / o.sc;
        o.el.style.transform = `translate(${f1(rb.left + rb.width / 2 - o.w / 2 * o.sc)}px, ${f1(rb.top + 5 - 9 * o.sc)}px) rotate(0deg) scale(${f2(sc2)})`;
        o.el.style.transformOrigin = `${f1(o.w / 2 * o.sc)}px ${f1(9 * o.sc)}px`;
        dopo(310, () => { o.el.remove(); volanti.delete(o.el); b.classList.remove('preso'); riaccendi(b, 'torna'); });
      }
      function fineVolo() {
        if (drag && drag.mira >= 0) { gvEl[drag.mira] && gvEl[drag.mira].classList.remove('mira'); pwEl[drag.mira].classList.remove('mira'); }
        svg.classList.remove('trascina');
        const o = volo; volo = null;
        return o;
      }

      function giuVassoio(e) {
        if (bloccato || drag) return;
        const b = e.target.closest('.bl-t');
        if (!b || b.classList.contains('via')) return;
        e.preventDefault();
        try { vass.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        drag = { k: +b.dataset.k, v: items[+b.dataset.k].v, da: -1, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, vola: false, mira: -1 };
        ctx.inizia();
      }
      function giuTavola(e) {
        if (bloccato || drag) return;
        const pw = e.target.closest('.bl-pw'), gv = e.target.closest('.bl-gv');
        if (pw) {
          const h = +pw.dataset.h;
          e.preventDefault();
          ctx.inizia();
          if (P.ganci[h].fisso) { riaccendi(pw.querySelector('.k'), 'no'); ctx.tocco(); return; }
          if (!stato[h]) return;
          try { svg.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
          drag = { k: appeso[h], v: stato[h], da: h, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, vola: false, mira: -1 };
        } else if (gv) {
          e.preventDefault();
          ctx.inizia();
          if (scelto >= 0) { const k = scelto; scegli(-1); posa(k, +gv.dataset.h, null); }
          else { riaccendi(vass, 'chiama'); ctx.tocco(); }
        }
      }
      function muovi(e) {
        if (!drag || e.pointerId !== drag.id) return;
        drag.x = e.clientX; drag.y = e.clientY;
        if (!drag.vola) {
          if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 7) return;
          decolla();
        }
        mira();
        spingi();
      }
      function su(e, annulla) {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag;
        if (!d.vola) {
          drag = null;
          if (annulla) return;
          if (d.da < 0) { scegli(scelto === d.k ? -1 : d.k); ctx.tocco(); }
          else torna(d.da);
          return;
        }
        if (!annulla) { d.x = e.clientX; d.y = e.clientY; mira(); }
        const h = annulla ? -1 : d.mira;
        const t = puntaVolo(volo, d.x, d.y);
        const o = fineVolo();
        drag = null;
        if (h >= 0) {
          o.el.remove(); volanti.delete(o.el);
          tEl[d.k].classList.remove('preso');
          const da = inSvg(t.x, t.y);
          if (h === d.da) { appendi(d.k, h, da); aggiorna(); ctx.tocco(); } // rimesso dove stava: non è una mossa
          else posa(d.k, h, da);
        } else if (annulla && d.da >= 0) {
          o.el.remove(); volanti.delete(o.el);
          tEl[d.k].classList.remove('preso');
          appendi(d.k, d.da, null); aggiorna();
        } else {
          rientra(o, d.k);
          if (d.da >= 0) ctx.tocco();
        }
      }
      const suOk = e => su(e, false), suNo = e => su(e, true);
      // un peso appeso (non fisso) toccato torna nel vassoio, volando
      function torna(h) {
        const v = stato[h], p = ultimePos.hp[h];
        const tip = suSchermo(p[0] + len[h] * Math.sin(ph[h]), p[1] + len[h] * Math.cos(ph[h]));
        const k = togli(h);
        aggiorna();
        const o = creaVolo(v);
        piazzaVolo(o, tip.x, tip.y, 0);
        tEl[k].classList.remove('via');
        tEl[k].classList.add('preso');
        void o.el.getBoundingClientRect();
        rientra(o, k);
        ctx.tocco();
      }

      vass.addEventListener('pointerdown', giuVassoio);
      vass.addEventListener('pointermove', muovi);
      vass.addEventListener('pointerup', suOk);
      vass.addEventListener('pointercancel', suNo);
      svg.addEventListener('pointerdown', giuTavola);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', suOk);
      svg.addEventListener('pointercancel', suNo);

      // ---------- finale ----------
      const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      function aggiornaGiro(now) {
        const t = lim((now - giro.t0) / giro.T, 0, 1), a = 2 * Math.PI * ease(t);
        giro.s = Math.cos(a); giro.z = Math.sin(a);
        if (t >= 1) { giro.s = 1; giro.z = 0; return false; }
        return true;
      }
      function vinci() {
        if (bloccato) return;
        bloccato = true;
        scegli(-1);
        svg.classList.add('fine');
        vass.classList.add('fine');
        vass.querySelector('.bl-msg').textContent = 'Tutto in equilibrio!';
        giro = { t0: performance.now() + 420, T: 2200, s: 1, z: 0, ord: '' };
        // i pesi si illuminano dal basso verso l'alto, ognuno con la sua nota
        const riposo = calcola(new Float64Array(nA)).hp;
        const ordine = pesiH.slice().sort((a, b) => (riposo[b][1] + 1.25 * B.raggio(stato[b])) - (riposo[a][1] + 1.25 * B.raggio(stato[a])) || riposo[a][0] - riposo[b][0]);
        const pas = Math.min(170, 1800 / ordine.length);
        ordine.forEach((h, j) => dopo(480 + j * pas, () => { riaccendi(pwEl[h].querySelector('.k'), 'luce'); ctx.nota(1 + j); }));
        const nP = pesiH.length;
        const durata = Math.max(420 + 2200 + 300, 480 + nP * pas + 700);
        ctx.vinto({
          titolo: 'In equilibrio!',
          dettaglio: `${nA} ${nA === 1 ? 'asta' : 'aste'}, ${nP} pesi, tutto dritto.`,
          par: P.par, oro: 'mosse',
        }, durata);
        spingi();
      }

      // ---------- aiuto: un peso giusto al gancio giusto ----------
      function aiuto() {
        if (bloccato) return;
        if (drag) return;
        scegli(-1);
        const h = P.vuoti.find(x => stato[x] !== P.soluzione[x]);
        if (h === undefined) return;
        const v = P.soluzione[h];
        if (stato[h]) togli(h);
        let it = items.find(x => x.h < 0 && x.v === v);
        if (!it) { it = items.find(x => x.h >= 0 && x.v === v && P.soluzione[x.h] !== v); togli(it.h); }
        appendi(it.k, h, null);
        riaccendi(pwEl[h].querySelector('.k'), 'aiutato');
        ctx.aiuto();
        aggiorna();
        if (P.isSolved(stato)) vinci();
      }

      // ---------- tessera: il mobile in equilibrio, fermo, senza numeri ----------
      function foto() {
        const { piv, hp } = calcola(new Float64Array(nA));
        const val = h => stato[h] || P.soluzione[h];
        let x1 = X0 - 26, x2 = X0 + 26, y2 = 0;
        P.aste.forEach((a, i) => { x1 = Math.min(x1, piv[i][0] - a.mezza); x2 = Math.max(x2, piv[i][0] + a.mezza); });
        for (const h of pesiH) {
          const R = B.raggio(val(h));
          x1 = Math.min(x1, hp[h][0] - R - 2); x2 = Math.max(x2, hp[h][0] + R + 2);
          y2 = Math.max(y2, hp[h][1] + P.FILO + 2.25 * R + 6);
        }
        const pad = 16, y1 = -8;
        let vw = x2 - x1 + 2 * pad, vh = y2 - y1 + 2 * pad;
        if (vw < vh * 0.9) vw = vh * 0.9;
        if (vh < vw * 0.8) vh = vw * 0.8;
        const vx = (x1 + x2) / 2 - vw / 2, vy = (y1 + y2) / 2 - vh / 2;
        let f = `<svg class="bilancia bl-foto" viewBox="${f1(vx)} ${f1(vy)} ${f1(vw)} ${f1(vh)}" role="img" aria-label="Il mobile in equilibrio">` +
          `<rect class="bl-soff-o" x="${f1(X0 - 24)}" y="-4" width="48" height="16" rx="8"/><rect class="bl-soff-b" x="${f1(X0 - 24)}" y="-8" width="48" height="16" rx="8"/>` +
          `<line class="bl-filo" x1="${f1(X0)}" y1="6" x2="${f1(X0)}" y2="${Y0}"/>`;
        for (let h = 0; h < nG; h++) {
          const g = P.ganci[h], p = hp[h];
          if (g.figlia >= 0) f += `<line class="bl-filo" x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(p[0])}" y2="${f1(piv[g.figlia][1] - 6)}"/>`;
          else f += `<line class="bl-filo" x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(p[0])}" y2="${f1(p[1] + P.FILO)}"/>`;
        }
        P.aste.forEach((a, i) => { f += `<g transform="translate(${f1(piv[i][0])} ${f1(piv[i][1])})">${astaSVG(a, P, true)}</g>`; });
        for (const h of pesiH) f += `<g transform="translate(${f1(hp[h][0])} ${f1(hp[h][1] + P.FILO)})">${pesoSVG(val(h), { pulito: true })}</g>`;
        return f + '</svg>';
      }

      aggiorna();
      disegna();
      return {
        aiuto,
        foto,
        via() {
          cancelAnimationFrame(raf); raf = 0;
          timers.forEach(clearTimeout);
          volanti.forEach(el => el.remove()); volanti.clear();
          volo = null; drag = null;
          vass.removeEventListener('pointerdown', giuVassoio);
          vass.removeEventListener('pointermove', muovi);
          vass.removeEventListener('pointerup', suOk);
          vass.removeEventListener('pointercancel', suNo);
          svg.removeEventListener('pointerdown', giuTavola);
          svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', suOk);
          svg.removeEventListener('pointercancel', suNo);
        },
      };
    },
  };
})();
