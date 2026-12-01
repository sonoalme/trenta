// A metà: con un solo trascinamento tracci un taglio dritto che divide la forma in due parti uguali.
// Tre forme di fila; il punteggio è la media di quanto ti sei avvicinato al 50/50.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  const SPOSTA = 6;          // di quanto si separano le due metà (unità della tavola)
  const PAUSA = 1350;        // quanto resta in vista il taglio prima della forma dopo (ms)
  const FINALE = 2500;       // durata dello spettacolo finale (ms)

  const r1 = v => Math.round(v * 10) / 10;
  // l'articolo davanti a un numero: «l’88%», «il 95%»
  const elide = n => n === 1 || n === 8 || n === 11 || (n >= 80 && n <= 89);
  const NOMI = {
    uovo: 'l’uovo', limone: 'il limone', mela: 'la mela', pera: 'la pera', goccia: 'la goccia', nuvola: 'la nuvola',
    fagiolo: 'il fagiolo', patata: 'la patata', cuore: 'il cuore', fragola: 'la fragola', foglia: 'la foglia', pesce: 'il pesce',
    fungo: 'il fungo', ghianda: 'la ghianda', melanzana: 'la melanzana', banana: 'la banana', carota: 'la carota',
    peperoncino: 'il peperoncino', stivale: 'lo stivale', cornetto: 'il cornetto', osso: 'l’osso', balena: 'la balena',
    lumaca: 'la lumaca', uccellino: 'l’uccellino', gatto: 'il gatto',
  };

  // Una forma tagliata, centrata in (cx, cy) e grande al massimo «lato»: per il riassunto e la tessera.
  function miniatura(M, forma, taglio, cx, cy, lato) {
    const b = M.riquadro(forma.punti);
    const k = lato / Math.max(b.w, b.h);
    const tx = cx - (b.x0 + b.x1) / 2 * k, ty = cy - (b.y0 + b.y1) / 2 * k;
    const n = taglio.normale, s = 3.2 / k;
    return `<g transform="translate(${r1(tx)} ${r1(ty)}) scale(${k.toFixed(4)})">` +
      `<path class="me-a" transform="translate(${r1(n[0] * s)} ${r1(n[1] * s)})" d="${M.tracciato(taglio.parti[0].poligono)}"/>` +
      `<path class="me-b" transform="translate(${r1(-n[0] * s)} ${r1(-n[1] * s)})" d="${M.tracciato(taglio.parti[1].poligono)}"/></g>`;
  }
  // Il riassunto delle tre forme e la media: lo stesso disegno nel finale e nella tessera.
  function riassunto(M, P, tagli, media, conta) {
    let s = '';
    const xs = [54, 150, 246];
    tagli.forEach((t, i) => {
      const q = M.quote(t.frazione);
      s += `<g class="me-mini" style="animation-delay:${i * 160}ms">` + miniatura(M, P.forme[i], t, xs[i], 104, 80) +
        `<text class="me-mini-q" x="${xs[i]}" y="176">${M.virgola(q[0])} | ${M.virgola(q[1])}</text></g>`;
    });
    s += `<text class="me-eti" x="150" y="214">media</text>`;
    s += `<text class="me-media" x="150" y="268">${conta ? '0' : M.virgola(media)}%</text>`;
    return s;
  }

  window.Giochi.meta = {
    tipo: 'sfida',
    chip: 'Un taglio dritto, due metà uguali',
    mount(box, P, ctx, extra) {
      const M = window.Meta;
      const LATO = P.lato;
      const timers = [];
      const uid = Math.floor(Math.random() * 1e6).toString(36);   // per gli id dei ritagli, unici a ogni mount
      let raf = 0;
      const dopo = (ms, f) => { const t = setTimeout(f, ms); timers.push(t); return t; };

      // ---------- la tavola ----------
      const prova = M.ricampiona(M.leggiTracciato(M.SAGOME.limone), 120);
      const pb = M.riquadro(prova), pk = 190 / pb.w;
      const provaD = M.tracciato(prova.map(([x, y]) => [150 + (x - (pb.x0 + pb.x1) / 2) * pk, 138 + (y - (pb.y0 + pb.y1) / 2) * pk]));
      box.innerHTML =
        `<svg class="meta" viewBox="0 0 ${LATO} ${LATO}" role="img" aria-label="A metà: taglia la forma in due parti uguali">` +
        `<g class="me-attesa"><path class="me-ombra" d="${provaD}"/><path class="me-tratteggio" d="M58 262L242 52"/></g>` +
        `<g class="me-scena"></g>` +
        `<line class="me-linea" x1="0" y1="0" x2="0" y2="0"/><circle class="me-punta" r="6" cx="-50" cy="-50"/>` +
        `</svg>` +
        `<div class="me-pronto"><span class="me-sotto">3 forme · un taglio per forma</span><button type="button" class="me-inizia">Inizia</button></div>` +
        `<div class="me-avviso" aria-live="polite"></div>`;
      const svg = box.querySelector('.meta');
      const scena = svg.querySelector('.me-scena');
      const attesa = svg.querySelector('.me-attesa');
      const linea = svg.querySelector('.me-linea');
      const punta = svg.querySelector('.me-punta');
      const pronto = box.querySelector('.me-pronto');
      const inizia = box.querySelector('.me-inizia');
      const avviso = box.querySelector('.me-avviso');

      // ---------- stato ----------
      let attivo = false, bloccato = true, finito = false;
      let k = 0;                 // forma in corso (0, 1, 2)
      const tagli = [];          // i tagli riusciti, uno per forma
      const voti = [];
      let drag = null;

      function daPx(e) {
        const r = svg.getBoundingClientRect();
        const x = (e.clientX - r.left) * LATO / (r.width || LATO), y = (e.clientY - r.top) * LATO / (r.height || LATO);
        return [Math.max(-10, Math.min(LATO + 10, x)), Math.max(-10, Math.min(LATO + 10, y))];
      }

      function mostraForma() {
        const f = P.forme[k];
        scena.innerHTML = `<g class="me-forma"><path class="me-pieno" d="${f.d}"/></g>`;
        svg.setAttribute('aria-label', 'Forma ' + (k + 1) + ' di 3: ' + (NOMI[f.nome] || f.nome).replace(/^(il|la|lo|l’) ?/, ''));
        bloccato = false;
      }

      function parti() {
        if (!pronto.classList.contains('via')) {
          attivo = true;
          pronto.classList.add('via');
          attesa.classList.add('via');
          ctx.inizia();
          ctx.tocco();
          ctx.pill('–');
          ctx.avanz(0, 3, 'Forme tagliate');
          dopo(160, mostraForma);
        }
      }
      inizia.addEventListener('click', parti);

      // ---------- il trascinamento ----------
      function disegnaLinea() {
        const [ax, ay] = drag.A, [bx, by] = drag.B;
        linea.setAttribute('x1', r1(ax)); linea.setAttribute('y1', r1(ay));
        linea.setAttribute('x2', r1(bx)); linea.setAttribute('y2', r1(by));
        linea.classList.toggle('ok', M.attraversa(P.forme[k].punti, drag.A, drag.B).ok);
      }
      function giu(e) {
        if (!attivo || bloccato || finito) return;
        if (drag) {
          // un dito già giù: se è lo stesso non conta; se è un altro, il primo si era perso (niente pointerup)
          if (e.pointerId === drag.id) return;
          drag = null;
        }
        if (e.target === inizia) return;
        e.preventDefault();
        const p = daPx(e);
        drag = { id: e.pointerId, A: p, B: p };
        try { box.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
        punta.setAttribute('cx', r1(p[0])); punta.setAttribute('cy', r1(p[1]));
        punta.classList.remove('su'); void punta.getBoundingClientRect(); punta.classList.add('su');
        linea.classList.remove('no', 'ok', 'via');
        linea.classList.add('su');
        disegnaLinea();
        ctx.tocco();
      }
      function muovi(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
        drag.B = daPx(ev && ev.length ? ev[ev.length - 1] : e);
        disegnaLinea();
      }
      function nascondiLinea(cls) {
        linea.classList.remove('su', 'ok');
        if (cls) linea.classList.add(cls);
        punta.classList.remove('su');
      }
      function su(e) {
        if (!drag || e.pointerId !== drag.id) return;
        drag.B = daPx(e);
        const { A, B } = drag;
        drag = null;
        const t = M.taglia(P.forme[k].punti, A, B);
        if (!t.ok) {
          if (t.motivo === 'corto') { nascondiLinea(); return; }
          // non vale: si riprova la stessa forma
          nascondiLinea('no');
          ctx.errore();
          dimmi(t.motivo === 'fuori' ? 'Il taglio deve passare sulla forma' : 'Taglia da parte a parte');
          dopo(450, () => linea.classList.remove('no'));
          return;
        }
        nascondiLinea('via');
        taglia(t);
      }
      function annulla(e) {
        if (!drag || e.pointerId !== drag.id) return;
        drag = null;
        nascondiLinea();
      }
      let avvisoT = 0;
      function dimmi(testo) {
        avviso.textContent = testo;
        avviso.classList.add('su');
        clearTimeout(avvisoT);
        avvisoT = dopo(1500, () => avviso.classList.remove('su'));
      }

      box.addEventListener('pointerdown', giu);
      box.addEventListener('pointermove', muovi);
      box.addEventListener('pointerup', su);
      box.addEventListener('pointercancel', annulla);

      // ---------- il taglio riuscito ----------
      function taglia(t) {
        bloccato = true;
        const f = P.forme[k];
        const v = M.voto(t.frazione);
        tagli.push(t); voti.push(v);
        const q = M.quote(t.frazione);
        const n = t.normale;
        // la retta ideale (parallela, 50/50) passa sul pezzo più grande: la disegno lì, tratteggiata
        const dir = [-n[1], n[0]], piede = [n[0] * t.ideale, n[1] * t.ideale];
        const id = M.taglia(f.punti, [piede[0] - dir[0] * 600, piede[1] - dir[1] * 600], [piede[0] + dir[0] * 600, piede[1] + dir[1] * 600]);
        const grande = t.frazione >= 0.5 ? 0 : 1;
        // ritagliata dentro il pezzo: nelle forme concave la retta esce e rientra
        const cid = 'me-c' + uid + '-' + k;
        const ideale = id.ok && Math.abs(t.frazione - 0.5) > 0.004
          ? `<clipPath id="${cid}"><path d="${M.tracciato(t.parti[grande].poligono)}"/></clipPath>` +
            `<line class="me-ideale" clip-path="url(#${cid})" x1="${r1(id.ingresso[0])}" y1="${r1(id.ingresso[1])}" x2="${r1(id.uscita[0])}" y2="${r1(id.uscita[1])}"/>` : '';
        const etichetta = (j, val) => {
          const e = t.parti[j].etichetta, testo = M.virgola(val) + '%', w = 14 + testo.length * 8.6;
          const x = Math.max(w / 2 + 4, Math.min(LATO - w / 2 - 4, e.x)), y = Math.max(18, Math.min(LATO - 18, e.y));
          return `<g transform="translate(${r1(x)} ${r1(y)})"><g class="me-et-in"><rect x="${r1(-w / 2)}" y="-14" width="${r1(w)}" height="28" rx="14"/><text y="5.5">${testo}</text></g></g>`;
        };
        scena.innerHTML =
          `<g class="me-pezzi">` +
          `<g class="me-pz a"><path class="me-a" d="${M.tracciato(t.parti[0].poligono)}"/>${grande === 0 ? ideale : ''}</g>` +
          `<g class="me-pz b"><path class="me-b" d="${M.tracciato(t.parti[1].poligono)}"/>${grande === 1 ? ideale : ''}</g>` +
          `<line class="me-lampo" x1="${r1(t.ingresso[0])}" y1="${r1(t.ingresso[1])}" x2="${r1(t.uscita[0])}" y2="${r1(t.uscita[1])}"/>` +
          `<g class="me-ets"><g class="me-et a">${etichetta(0, q[0])}</g><g class="me-et b">${etichetta(1, q[1])}</g></g>` +
          `</g>`;
        const pa = scena.querySelectorAll('.me-pz.a, .me-et.a'), pbb = scena.querySelectorAll('.me-pz.b, .me-et.b');
        const ta = `translate(${r1(n[0] * SPOSTA)}px, ${r1(n[1] * SPOSTA)}px)`, tb = `translate(${r1(-n[0] * SPOSTA)}px, ${r1(-n[1] * SPOSTA)}px)`;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          pa.forEach(el => { el.style.transform = ta; });
          pbb.forEach(el => { el.style.transform = tb; });
        }));
        dopo(220, () => {
          const pz = scena.querySelector('.me-pezzi'); if (pz) pz.classList.add('numeri');
          ctx.nota(1 + Math.max(0, Math.min(9, Math.round((v - 78) / 2.5))));
        });
        const media = M.punteggio(voti);
        ctx.pill(M.virgola(media) + '%');
        ctx.avanz(tagli.length, 3, 'Forme tagliate');
        if (tagli.length < 3) {
          dopo(PAUSA, () => {
            const pz = scena.querySelector('.me-pezzi'); if (pz) pz.classList.add('via');
          });
          dopo(PAUSA + 260, () => { k++; mostraForma(); });
        } else {
          finisci(media);
        }
      }

      // ---------- il finale ----------
      function finisci(media) {
        finito = true;
        const oro = media >= P.oro;
        const migliore = Math.max(...voti);
        const qs = tagli.map(t => M.quote(t.frazione));
        const corte = qs.map(q => Math.round(q[0]) + '|' + (100 - Math.round(q[0]))).join(' · ');
        const titolo = media >= 99 ? 'Al millimetro!' : oro ? 'Taglio da chef!' : media >= P.oro - 4 ? 'Quasi a metà!' : media >= 80 ? 'Un po’ storto!' : 'Pezzi disuguali!';
        const el = elide(P.oro);
        const dettaglio = P.forme.map((f, i) => {
          const nome = NOMI[f.nome] || f.nome;
          return (i === 0 ? nome.charAt(0).toUpperCase() + nome.slice(1) : nome) + ' ' + M.virgola(qs[i][0]) + ' | ' + M.virgola(qs[i][1]);
        }).join(', ') + '.';
        const sv = M.virgola(media) + '%';
        ctx.vinto({
          titolo,
          dettaglio,
          oro: 'punti',
          punti: {
            v: sv,
            l: 'precisione',
            riga: sv + ' di precisione (' + corte + ')',
            oro,
            notaOro: (el ? 'Dall’' : 'Dal ') + P.oro + '% in su: tessera d’oro.',
            nota: 'Con ' + (el ? 'l’' : 'il ') + P.oro + '% o più sarebbe stata d’oro.',
            v2: { v: M.virgola(r1(migliore)) + '%', l: 'il taglio migliore' },
          },
        }, FINALE);
        // il taglio dell'ultima forma resta in vista un attimo, poi il riassunto
        dopo(1150, () => {
          const pz = scena.querySelector('.me-pezzi'); if (pz) pz.classList.add('via');
        });
        dopo(1400, () => {
          scena.innerHTML = `<g class="me-riassunto">${riassunto(M, P, tagli, media, true)}</g>`;
          [0, 1, 2].forEach(i => dopo(i * 160, () => ctx.nota(3 + 2 * i)));
          const num = scena.querySelector('.me-media');
          const t0 = performance.now(), dur = 850;
          const passo = now => {
            const u = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - u, 3);
            if (num) num.textContent = M.virgola(r1(media * e)) + '%';
            raf = u < 1 ? requestAnimationFrame(passo) : 0;
          };
          raf = requestAnimationFrame(passo);
        });
      }

      return {
        aiuto() {},
        foto() {
          if (tagli.length < 3) return svg.outerHTML;
          return `<svg class="meta foto" viewBox="0 0 ${LATO} ${LATO}" role="img" aria-label="A metà: tre forme tagliate">${riassunto(M, P, tagli, M.punteggio(voti), false)}</svg>`;
        },
        via() {
          timers.forEach(clearTimeout);
          cancelAnimationFrame(raf);
          inizia.removeEventListener('click', parti);
          box.removeEventListener('pointerdown', giu);
          box.removeEventListener('pointermove', muovi);
          box.removeEventListener('pointerup', su);
          box.removeEventListener('pointercancel', annulla);
          drag = null;
        },
      };
    },
  };
})();
