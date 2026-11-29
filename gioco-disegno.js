// Disegno nascosto: i numeri su righe e colonne dicono le serie di caselle piene; alla fine appare il disegno a colori.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  function titolo(nome) {
    if (nome === 'note musicali' || nome === 'ciliegie') return 'Sono ' + nome + '!';
    if (nome === 'luna e stella') return 'È la luna con una stella!';
    return (nome.split(' ')[0].endsWith('a') ? 'È una ' : 'È un ') + nome + '!';
  }
  const ICO_PIENA = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="currentColor"/></svg>';
  const ICO_CROCE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  window.Giochi.disegno = {
    chip: 'Tocca una casella per colorarla',
    mount(box, P, ctx, extra) {
      const w = P.w, h = P.h, C = 40, NW = 23, NH = 26;
      const rc = P.rowClues, cc = P.colClues;
      const mr = Math.max(...rc.map(r => r.length)), mc = Math.max(...cc.map(c => c.length));
      const LW = mr * NW + 10, TH = mc * NH + 8, W = LW + w * C, HT = TH + h * C;
      const st = new Uint8Array(w * h); // 0 vuota, 1 piena, 2 croce, 3 errore (croce rossa)
      const tot = P.mask.reduce((a, b) => a + b, 0);
      let piene = 0, bloccato = false, modo = 'piena', drag = null;
      const rigaOk = new Uint8Array(h), colOk = new Uint8Array(w);

      let s = `<svg class="disegno" viewBox="0 0 ${W} ${HT}" role="img" aria-label="Disegno nascosto ${w} per ${h}">`;
      rc.forEach((r, y) => r.forEach((v, k) => {
        s += `<text class="n r${y}" x="${LW - 13 - (r.length - 1 - k) * NW}" y="${TH + y * C + C / 2 + 8}">${v}</text>`;
      }));
      cc.forEach((c, x) => c.forEach((v, k) => {
        s += `<text class="n c${x}" x="${LW + x * C + C / 2}" y="${TH - 10 - (c.length - 1 - k) * NH}">${v}</text>`;
      }));
      for (let i = 0; i < w * h; i++) {
        const x = i % w, y = (i / w) | 0, px = LW + x * C, py = TH + y * C;
        s += `<g class="cc" data-i="${i}"><rect class="c" x="${px + 2}" y="${py + 2}" width="${C - 4}" height="${C - 4}" rx="7"/>` +
          `<path class="xx" d="M${px + 13} ${py + 13}L${px + C - 13} ${py + C - 13}M${px + C - 13} ${py + 13}L${px + 13} ${py + C - 13}"/></g>`;
      }
      for (let k = 5; k < w; k += 5) s += `<line class="sep" x1="${LW + k * C}" y1="${TH + 3}" x2="${LW + k * C}" y2="${HT - 3}"/>`;
      for (let k = 5; k < h; k += 5) s += `<line class="sep" x1="${LW + 3}" y1="${TH + k * C}" x2="${W - 3}" y2="${TH + k * C}"/>`;
      box.innerHTML = s + '</svg>';
      const svg = box.firstElementChild;
      const cel = [...svg.querySelectorAll('.cc')];

      // selettore colora / croce
      extra.innerHTML = `<div class="seg" role="group" aria-label="Cosa fa il tocco"><button type="button" data-m="piena" aria-pressed="true">${ICO_PIENA}Colora</button><button type="button" data-m="croce" aria-pressed="false">${ICO_CROCE}Segna vuota</button></div>`;
      const seg = extra.firstElementChild;
      const scegli = m => { modo = m; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m))); if (window.TrentaKnob) window.TrentaKnob(seg); };
      seg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { scegli(b.dataset.m); ctx.tocco(); } });
      requestAnimationFrame(() => scegli('piena'));

      function disegna(i) {
        const g = cel[i];
        g.classList.toggle('on', st[i] === 1);
        g.classList.toggle('x', st[i] === 2);
        g.classList.toggle('err', st[i] === 3);
      }
      function scuoti(i) { const g = cel[i]; g.classList.remove('scuoti'); void g.getBoundingClientRect(); g.classList.add('scuoti'); }

      function controllaLinee(x, y) {
        let nuove = 0;
        if (!rigaOk[y]) {
          let ok = true;
          for (let k = 0; k < w; k++) if (P.mask[y * w + k] && st[y * w + k] !== 1) { ok = false; break; }
          if (ok) {
            rigaOk[y] = 1; nuove++;
            svg.querySelectorAll('.r' + y).forEach(t => t.classList.add('ok'));
            for (let k = 0; k < w; k++) { const i = y * w + k; if (st[i] === 0) { st[i] = 2; disegna(i); } }
          }
        }
        if (!colOk[x]) {
          let ok = true;
          for (let k = 0; k < h; k++) if (P.mask[k * w + x] && st[k * w + x] !== 1) { ok = false; break; }
          if (ok) {
            colOk[x] = 1; nuove++;
            svg.querySelectorAll('.c' + x).forEach(t => t.classList.add('ok'));
            for (let k = 0; k < h; k++) { const i = k * w + x; if (st[i] === 0) { st[i] = 2; disegna(i); } }
          }
        }
        if (nuove) ctx.bene();
      }

      // applica l'azione del tocco a una casella; false se la passata deve fermarsi
      function applica(i) {
        const x = i % w, y = (i / w) | 0;
        if (drag.az === 'togli') { if (st[i] === 2) { st[i] = 0; disegna(i); } return true; }
        if (st[i] !== 0) return true;
        if (drag.az === 'piena') {
          if (P.mask[i]) { st[i] = 1; piene++; disegna(i); ctx.mossa(true); controllaLinee(x, y); }
          else { st[i] = 3; disegna(i); scuoti(i); ctx.errore(); return false; }
        } else {
          if (!P.mask[i]) { st[i] = 2; disegna(i); ctx.tocco(); }
          else { st[i] = 1; piene++; disegna(i); scuoti(i); ctx.errore(); controllaLinee(x, y); return false; }
        }
        ctx.avanz(piene, tot, 'Caselle colorate');
        if (piene === tot) vinci();
        return true;
      }

      function cella(e) {
        const r = svg.getBoundingClientRect();
        const sx = (e.clientX - r.left) / r.width * W, sy = (e.clientY - r.top) / r.height * HT;
        const x = Math.floor((sx - LW) / C), y = Math.floor((sy - TH) / C);
        if (x < 0 || y < 0 || x >= w || y >= h) return -1;
        return y * w + x;
      }
      function giu(e) {
        if (bloccato) return;
        const i = cella(e); if (i < 0) return;
        e.preventDefault();
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        ctx.inizia();
        let az = null;
        if (st[i] === 0) az = modo; else if (st[i] === 2) az = 'togli';
        if (!az) return;
        drag = { az, x0: i % w, y0: (i / w) | 0, dir: null, id: e.pointerId };
        if (!applica(i)) { drag = null; ctx.avanz(piene, tot, 'Caselle colorate'); }
      }
      function muovi(e) {
        if (!drag || e.pointerId !== drag.id || bloccato) return;
        const i = cella(e); if (i < 0) return;
        const x = i % w, y = (i / w) | 0;
        if (!drag.dir) { if (x !== drag.x0) drag.dir = 'r'; else if (y !== drag.y0) drag.dir = 'c'; else return; }
        const a = drag.dir === 'r' ? drag.x0 : drag.y0, b = drag.dir === 'r' ? x : y, pa = Math.sign(b - a);
        for (let t = a + pa; pa && (pa > 0 ? t <= b : t >= b); t += pa) {
          const j = drag.dir === 'r' ? drag.y0 * w + t : t * w + drag.x0;
          if (!drag || !applica(j)) { drag = null; ctx.avanz(piene, tot, 'Caselle colorate'); return; }
        }
        if (drag) { if (drag.dir === 'r') drag.x0 = b; else drag.y0 = b; }
      }
      function su(e) { if (drag && e.pointerId === drag.id) drag = null; }
      svg.addEventListener('pointerdown', giu);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', su);
      svg.addEventListener('pointercancel', su);

      function vinci() {
        if (bloccato) return;
        bloccato = true; drag = null;
        svg.classList.add('fine');
        const passo = 42;
        for (let i = 0; i < w * h; i++) {
          const x = i % w, y = (i / w) | 0;
          setTimeout(() => {
            const r = cel[i].querySelector('.c');
            if (P.mask[i]) { r.style.fill = P.colors[i]; r.setAttribute('rx', '3'); }
            else cel[i].classList.add('via');
          }, 150 + (x + y) * passo);
        }
        for (let d = 0; d < w + h - 1; d += 2) setTimeout(() => ctx.nota(2 + d / 2), 150 + d * passo);
        ctx.vinto({ titolo: titolo(P.name), dettaglio: tot + ' caselle colorate su ' + w * h + ', senza mai tirare a indovinare.', par: 0, oro: 'errori' }, 150 + (w + h) * passo + 800);
      }

      function aiuto() {
        if (bloccato) return;
        // una casella giusta nella linea più vicina a finire
        let best = -1, bestResto = 1e9;
        for (let y = 0; y < h; y++) {
          let resto = 0, cand = -1;
          for (let x = 0; x < w; x++) { const i = y * w + x; if (P.mask[i] && st[i] !== 1) { resto++; if (cand < 0) cand = i; } }
          if (cand >= 0 && resto < bestResto) { bestResto = resto; best = cand; }
        }
        if (best < 0) return;
        if (st[best] === 2 || st[best] === 3) st[best] = 0;
        st[best] = 1; piene++; disegna(best);
        const g = cel[best]; g.classList.remove('aiutata'); void g.getBoundingClientRect(); g.classList.add('aiutata');
        ctx.aiuto();
        controllaLinee(best % w, (best / w) | 0);
        ctx.avanz(piene, tot, 'Caselle colorate');
        if (piene === tot) vinci();
      }

      ctx.avanz(0, tot, 'Caselle colorate');
      return {
        aiuto,
        foto() {
          let f = `<svg viewBox="0 0 ${w * 10} ${h * 10}" role="img" aria-label="${P.name}">`;
          for (let i = 0; i < w * h; i++) if (P.mask[i]) f += `<rect x="${(i % w) * 10 + 0.4}" y="${((i / w) | 0) * 10 + 0.4}" width="9.2" height="9.2" rx="1.6" style="fill:${P.colors[i]}"/>`;
          return f + '</svg>';
        },
        via() {
          svg.removeEventListener('pointerdown', giu); svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', su); svg.removeEventListener('pointercancel', su);
        },
      };
    },
  };
})();
