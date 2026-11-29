// Fili: trascina da un pallino e traccia il filo fino al pallino dello stesso colore.
// I fili non si incrociano e devono riempire tutta la griglia; alla fine la griglia diventa un tessuto.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  window.Giochi.fili = {
    chip: 'Trascina da un pallino',
    mount(box, P, ctx) {
      const F = window.Fili;
      const n = P.n, k = P.k, N = n * n, C = 100, G = 8, S = C + G, L = n * C + (n - 1) * G;
      const VX = -8, VY = -8, VW = L + 16, VH = L + 16;
      const col = P.colori;
      const cx = i => (i % n) * S + C / 2, cy = i => ((i / n) | 0) * S + C / 2;
      const vars = c => `--c:${col[c].c};--cd:${col[c].d};--cl:${col[c].l}`;
      const traccia = q => 'M' + q.map(i => cx(i) + ' ' + cy(i)).join('L');
      // il pezzo di tessuto di una casella: la casella più metà fuga per lato, senza uscire dalla griglia
      // (1 unità in più a destra e in basso, così tra un pezzo e l'altro non si vede la cucitura)
      function pezzo(i) {
        const x0 = Math.max(0, (i % n) * S - G / 2), y0 = Math.max(0, ((i / n) | 0) * S - G / 2);
        const x1 = Math.min(L, (i % n) * S + C + G / 2), y1 = Math.min(L, ((i / n) | 0) * S + C + G / 2);
        return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      }

      const paths = Array.from({ length: k }, () => []); // per colore: caselle dal pallino di partenza
      const own = new Int8Array(N).fill(-1);             // per casella: colore del filo che la occupa
      let bloccato = false, drag = null, avPrec = '';
      const timers = [];
      const dopo = (f, ms) => { timers.push(setTimeout(f, ms)); };

      // ---------- la tavola ----------
      let h = `<svg class="fili" viewBox="${VX} ${VY} ${VW} ${VH}" role="img" aria-label="Tavola di Fili, ${n} per ${n}, ${k} colori">` +
        `<defs><clipPath id="fl-cb"><rect width="${L}" height="${L}" rx="16"/></clipPath>` +
        `<clipPath id="fl-ce"><rect y="6" width="${L}" height="${L}" rx="16"/></clipPath></defs>`;
      // il tessuto del finale, sotto le caselle: pezzi a filo che riempiono anche le fughe,
      // con il rilievo sotto; resta nascosto finché le fughe non si chiudono
      let te = '', tb = '';
      for (let i = 0; i < N; i++) {
        const p = pezzo(i);
        te += `<rect class="tle" x="${p.x}" y="${p.y + 6}" width="${p.w}" height="${p.h}"/>`;
        tb += `<rect class="tlb" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/>`;
      }
      h += `<g class="tela" opacity="0"><g clip-path="url(#fl-ce)">${te}</g><g clip-path="url(#fl-cb)">${tb}</g></g><g class="celle">`;
      for (let i = 0; i < N; i++) {
        h += `<g class="cel" transform="translate(${(i % n) * S} ${((i / n) | 0) * S})"><g class="tg">` +
          '<rect x="-5" y="-5" width="110" height="110" fill="none"/>' +
          '<rect class="te" y="5" width="100" height="100" rx="16"/><rect class="t" width="100" height="100" rx="16"/></g></g>';
      }
      h += '</g>';
      // i fili: prima tutti i rilievi, poi i corpi, poi il lucido dei fili chiusi (in alto a sinistra, come sui pallini)
      h += '<g class="fl-e">' + col.map((x, c) => `<path class="fe" style="${vars(c)}" transform="translate(0 5)"/>`).join('') + '</g>';
      h += '<g class="fl-b">' + col.map((x, c) => `<path class="fb" style="${vars(c)}"/>`).join('') + '</g>';
      h += '<g class="fl-s">' + col.map((x, c) => `<path class="fs" style="${vars(c)}" transform="translate(-6 -6)"/>`).join('') + '</g>';
      // i pallini, due per colore
      h += '<g class="punti">';
      P.ends.forEach((e, c) => e.forEach(i => {
        h += `<g class="pt" style="${vars(c)}" transform="translate(${cx(i)} ${cy(i)})"><g class="k">` +
          '<circle r="42" fill="none"/><circle class="pe" cy="5" r="33"/><circle class="pb" r="33"/><circle class="ps" cx="-11" cy="-12" r="8"/></g></g>';
      }));
      box.innerHTML = h + '</g></svg>';
      const svg = box.firstElementChild;
      const cel = [...svg.querySelectorAll('.cel')];
      const tle = [...svg.querySelectorAll('.tle')], tlb = [...svg.querySelectorAll('.tlb')];
      const fe = [...svg.querySelectorAll('.fe')], fb = [...svg.querySelectorAll('.fb')], fs = [...svg.querySelectorAll('.fs')];
      const pt = [...svg.querySelectorAll('.pt')];
      const pallini = c => [pt[2 * c], pt[2 * c + 1]];

      // ---------- stato ----------
      const altro = (c, x) => (P.ends[c][0] === x ? P.ends[c][1] : P.ends[c][0]);
      // il filo parte sempre da un suo pallino: è chiuso se finisce sull'altro
      const collegato = c => { const q = paths[c]; return q.length >= 2 && q[q.length - 1] === altro(c, q[0]); };
      const uguali = (a, b) => a.length === b.length && (a.every((x, i) => x === b[i]) || a.every((x, i) => x === b[b.length - 1 - i]));
      function proprietari() {
        own.fill(-1);
        paths.forEach((q, c) => { for (const x of q) own[x] = c; });
      }
      // taglia il filo q prima della prima casella che sta in «via»; se resta solo il pallino, niente filo
      function tagliato(q, via) {
        let j = 0;
        while (j < q.length && !via.has(q[j])) j++;
        return j >= 2 ? q.slice(0, j) : [];
      }

      // ---------- disegno ----------
      const dPrec = new Array(k).fill(''), okPrec = new Array(k).fill(false), ownPrec = new Int16Array(N).fill(-2);
      function disegna() {
        let coll = 0, pieni = 0;
        const chiuso = [];
        for (let c = 0; c < k; c++) {
          const q = paths[c], d = q.length >= 2 ? traccia(q) : '';
          if (d !== dPrec[c]) {
            dPrec[c] = d;
            for (const el of [fe[c], fb[c], fs[c]]) { if (d) el.setAttribute('d', d); else el.removeAttribute('d'); }
          }
          const ok = collegato(c);
          chiuso.push(ok);
          if (ok) coll++;
          if (ok !== okPrec[c]) {
            okPrec[c] = ok;
            fs[c].classList.toggle('ok', ok);
            for (const g of pallini(c)) {
              g.classList.remove('pop');
              if (ok) { void g.getBoundingClientRect(); g.classList.add('pop'); }
            }
          }
        }
        // caselle: tinta leggera del filo che le occupa, un po' più forte se il filo è chiuso
        for (let i = 0; i < N; i++) {
          const o = own[i], stato = o < 0 ? -1 : 2 * o + (chiuso[o] ? 1 : 0);
          if (o >= 0) pieni++;
          if (stato !== ownPrec[i]) {
            ownPrec[i] = stato;
            cel[i].classList.toggle('on', o >= 0);
            cel[i].classList.toggle('ok', o >= 0 && chiuso[o]);
            if (o >= 0) cel[i].setAttribute('style', vars(o));
          }
        }
        // tutte le coppie collegate ma restano caselle vuote: le vuote pulsano piano
        svg.classList.toggle('vuote', coll === k && pieni < N);
        const testo = coll + ' di ' + k + ' · caselle piene ' + Math.floor(100 * pieni / N) + '%';
        if (testo !== avPrec) { avPrec = testo; ctx.avanz(coll, k, 'Fili collegati', testo); }
      }
      // durante un tratto gli altri fili si tagliano dove passa quello nuovo, e tornano se si torna indietro
      function aggiorna() {
        if (drag) {
          const via = new Set(paths[drag.c]);
          for (let d = 0; d < k; d++) if (d !== drag.c) paths[d] = tagliato(drag.snap[d], via);
        }
        proprietari();
        disegna();
      }

      // ---------- tocchi ----------
      function punto(e) {
        const r = svg.getBoundingClientRect();
        return { x: VX + (e.clientX - r.left) / r.width * VW, y: VY + (e.clientY - r.top) / r.height * VH };
      }
      const lim = v => Math.max(0, Math.min(n - 1, v));
      const cellaDi = p => lim(Math.floor((p.y + G / 2) / S)) * n + lim(Math.floor((p.x + G / 2) / S));
      const dentro = p => p.x > -G && p.y > -G && p.x < L + G && p.y < L + G;

      function giu(e) {
        if (bloccato || drag) return;
        const p = punto(e);
        if (!dentro(p)) return;
        const i = cellaDi(p), snap = paths.map(q => q.slice());
        let c;
        if (P.dots[i] >= 0) {
          // da un pallino si riparte da capo (se il filo era chiuso, si cancella)
          c = P.dots[i];
          paths[c] = [i];
        } else if (own[i] >= 0) {
          // dalla fine di un filo si continua; da metà il filo si accorcia fino a lì
          c = own[i];
          paths[c] = paths[c].slice(0, paths[c].indexOf(i) + 1);
        } else return;
        e.preventDefault();
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        ctx.inizia(); ctx.tocco();
        drag = { c, id: e.pointerId, snap };
        for (const g of pallini(c)) g.classList.add('su');
        aggiorna();
      }

      // un passo del filo che si sta tracciando verso la casella vicina y; false se lì non si può andare
      function passo(y) {
        const c = drag.c, q = paths[c], j = q.indexOf(y);
        if (j >= 0) { paths[c] = q.slice(0, j + 1); return true; } // indietro sul proprio filo: si accorcia
        if (collegato(c)) return false;                            // già chiuso: si può solo tornare indietro
        const dc = P.dots[y];
        if (dc >= 0 && dc !== c) return false;                     // sui pallini degli altri non si passa
        q.push(y);                                                 // anche sull'altro pallino: il filo si chiude
        return true;
      }

      function muovi(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const p = punto(e), t = cellaDi(p), c = drag.c;
        let cambiato = false;
        const jt = paths[c].indexOf(t);
        if (jt >= 0) {
          if (jt < paths[c].length - 1) { paths[c] = paths[c].slice(0, jt + 1); cambiato = true; }
        } else {
          // casella per casella; se il dito salta, si riempiono quelle in mezzo
          // (in diagonale prima lungo il lato dove il dito si è spostato di più)
          for (let guard = 0; guard < 2 * n; guard++) {
            const q = paths[c], tip = q[q.length - 1];
            if (tip === t) break;
            const ti = (tip / n) | 0, tj = tip % n, gi = (t / n) | 0, gj = t % n;
            let ni = ti, nj = tj;
            if (gi === ti) nj += Math.sign(gj - tj);
            else if (gj === tj) ni += Math.sign(gi - ti);
            else if (Math.abs(p.x - cx(tip)) >= Math.abs(p.y - cy(tip))) nj += Math.sign(gj - tj);
            else ni += Math.sign(gi - ti);
            if (!passo(ni * n + nj)) break;
            cambiato = true;
          }
        }
        if (cambiato) aggiorna();
      }

      function su(e) { if (drag && e.pointerId === drag.id) fineTratto(); }
      // un tratto finito: conta come mossa se ha cambiato qualcosa, ed è buona se chiude il filo
      function fineTratto() {
        const { c, snap } = drag;
        drag = null;
        for (const g of pallini(c)) g.classList.remove('su');
        if (paths[c].length < 2) paths[c] = [];
        proprietari();
        disegna();
        if (paths.every((q, d) => uguali(q, snap[d]))) return;
        ctx.mossa(collegato(c));
        if (F.isSolved(paths, P)) vinci();
      }
      svg.addEventListener('pointerdown', giu);
      svg.addEventListener('pointermove', muovi);
      svg.addEventListener('pointerup', su);
      svg.addEventListener('pointercancel', su);

      // ---------- finale: la griglia diventa un tessuto ----------
      function vinci() {
        if (bloccato) return;
        bloccato = true; drag = null;
        svg.classList.remove('vuote');
        svg.classList.add('fine');
        for (let i = 0; i < N; i++) { tle[i].style.fill = col[own[i]].d; tlb[i].style.fill = col[own[i]].c; }
        // l'onda percorre i fili uno dopo l'altro, dal più vicino all'angolo in alto a sinistra,
        // ognuno dal suo capo più vicino a quell'angolo; una nota per filo
        const peso = x => ((x / n) | 0) + x % n;
        const ordine = paths.map((q, c) => ({ c, q: peso(q[0]) <= peso(q[q.length - 1]) ? q : q.slice().reverse() }))
          .sort((a, b) => peso(a.q[0]) - peso(b.q[0]) || a.q[0] - b.q[0]);
        const TD = Math.min(240, Math.round(1200 / k)), CD = 40, T0 = 150;
        let fineOnda = 0;
        ordine.forEach(({ c, q }, t) => {
          const t0 = T0 + t * TD;
          dopo(() => {
            ctx.nota(2 + t);
            for (const el of [fe[c], fb[c], fs[c], ...pallini(c)]) el.classList.add('cuce');
          }, t0);
          q.forEach((i, j) => dopo(() => cel[i].classList.add('pieno'), t0 + j * CD));
          fineOnda = Math.max(fineOnda, t0 + (q.length - 1) * CD);
        });
        // poi le fughe tra le caselle si chiudono
        const tCuci = fineOnda + 460;
        dopo(() => svg.classList.add('cucito'), tCuci);
        ctx.vinto({ titolo: 'Tessuto!', dettaglio: k + ' fili, ' + N + ' caselle, nessun incrocio.', par: k, oro: 'mosse' }, tCuci + 750);
      }

      // ---------- aiuto: un filo intero della soluzione ----------
      function aiuto() {
        if (bloccato) return;
        if (drag) fineTratto();
        if (bloccato) return;
        // prima i fili non ancora chiusi (quello che taglia meno lavoro fatto, a parità il più lungo);
        // se sono tutti chiusi ma la griglia non è piena, il primo diverso dalla soluzione
        const taglia = c => P.solution[c].reduce((t, x) => t + (own[x] >= 0 && own[x] !== c ? 1 : 0), 0);
        let best = -1;
        for (let c = 0; c < k; c++) {
          if (collegato(c)) continue;
          if (best < 0 || taglia(c) < taglia(best) || (taglia(c) === taglia(best) && P.solution[c].length > P.solution[best].length)) best = c;
        }
        if (best < 0) for (let c = 0; c < k; c++) if (!uguali(paths[c], P.solution[c])) { best = c; break; }
        if (best < 0) return;
        const sol = P.solution[best], via = new Set(sol);
        for (let d = 0; d < k; d++) if (d !== best) paths[d] = tagliato(paths[d], via);
        paths[best] = sol.slice();
        proprietari();
        disegna();
        sol.forEach((x, j) => dopo(() => {
          const g = cel[x];
          g.classList.remove('aiutata'); void g.getBoundingClientRect(); g.classList.add('aiutata');
        }, j * 35));
        ctx.aiuto();
        if (F.isSolved(paths, P)) vinci();
      }

      // ---------- la tessera: il tessuto finito con i fili sopra ----------
      function foto() {
        const fl = F.isSolved(paths, P) ? paths : P.solution;
        const g = new Int8Array(N);
        fl.forEach((q, c) => { for (const x of q) g[x] = c; });
        let s = `<svg viewBox="-6 -6 ${L + 12} ${L + 19}" role="img" aria-label="Il tessuto di Fili">` +
          `<defs><clipPath id="flf-b"><rect width="${L}" height="${L}" rx="16"/></clipPath>` +
          `<clipPath id="flf-e"><rect y="7" width="${L}" height="${L}" rx="16"/></clipPath></defs>`;
        let e = '', b = '';
        for (let i = 0; i < N; i++) {
          const p = pezzo(i);
          e += `<rect x="${p.x}" y="${p.y + 7}" width="${p.w}" height="${p.h}" fill="${col[g[i]].d}"/>`;
          b += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${col[g[i]].c}"/>`;
        }
        s += `<g clip-path="url(#flf-e)">${e}</g><g clip-path="url(#flf-b)">${b}</g>`;
        const tratto = 'fill="none" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"';
        fl.forEach((q, c) => { s += `<path d="${traccia(q)}" transform="translate(0 4)" stroke="${col[c].d}" ${tratto}/>`; });
        fl.forEach((q, c) => { s += `<path d="${traccia(q)}" stroke="${col[c].l}" ${tratto}/>`; });
        fl.forEach((q, c) => [q[0], q[q.length - 1]].forEach(i => {
          s += `<circle cx="${cx(i)}" cy="${cy(i) + 4}" r="24" fill="${col[c].d}"/><circle cx="${cx(i)}" cy="${cy(i)}" r="24" fill="${col[c].l}"/>`;
        }));
        return s + '</svg>';
      }

      proprietari();
      disegna();
      return {
        aiuto,
        foto,
        via() {
          timers.forEach(clearTimeout); timers.length = 0;
          drag = null;
          svg.removeEventListener('pointerdown', giu); svg.removeEventListener('pointermove', muovi);
          svg.removeEventListener('pointerup', su); svg.removeEventListener('pointercancel', su);
        },
      };
    },
  };
})();
