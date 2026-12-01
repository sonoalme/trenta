// Intruso: una griglia di tessere tutte dello stesso colore tranne una, appena diversa: toccala.
// Ogni tessera trovata ne porta una nuova, più difficile. 30 secondi; un errore toglie 3 secondi.
// I colori stanno nella famiglia del colore del gioco: si legge --g e il motore calcola base e intrusa.
// Finale: l'ultima intrusa si mostra con un anello e il numero delle trovate sale contando.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  // Il colore del gioco come [r, g, b] 0–1: dal colore calcolato di un elemento con color:var(--g),
  // con una tela di riserva per i formati che non si leggono a mano (oklch, color-mix…).
  function coloreGioco(el) {
    try {
      const prova = document.createElement('i');
      prova.style.color = 'var(--g)';
      prova.style.display = 'none';
      el.appendChild(prova);
      const s = getComputedStyle(prova).color || '';
      prova.remove();
      let m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s);
      if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255];
      m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(s);
      if (m) return [+m[1], +m[2], +m[3]];
      const tela = document.createElement('canvas');
      tela.width = tela.height = 1;
      const c2 = tela.getContext('2d');
      c2.fillStyle = '#000'; c2.fillStyle = s; c2.fillRect(0, 0, 1, 1);
      const d = c2.getImageData(0, 0, 1, 1).data;
      if (d[0] + d[1] + d[2] > 0) return [d[0] / 255, d[1] / 255, d[2] / 255];
    } catch (e) { /* si usa il colore di riserva */ }
    return null;
  }
  const pad = v => String(v).padStart(2, '0');

  window.Giochi.intruso = {
    tipo: 'sfida',
    chip: 'Trova la tessera diversa',
    mount(box, P, ctx) {
      const I = window.Intruso;
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      let fase = 'pronto', k = 0, trovate = 0, errori = 0, penalita = 0, t0 = 0, raf = 0, bloccato = false, ultimoAvanz = -1;

      box.innerHTML =
        `<div class="intruso gioco" data-fase="pronto">` +
        `<div class="in-campo"><div class="in-griglia"></div>` +
        `<div class="in-conta"><b>0</b><span>trovate</span></div></div>` +
        `<span class="in-meno" aria-hidden="true">−${P.penale / 1000} s</span>` +
        `<div class="in-velo"><p>Tocca la tessera di colore diverso. Hai ${P.durata / 1000} secondi.<small>Ogni errore toglie ${P.penale / 1000} secondi</small></p>` +
        `<button type="button" class="in-inizia">Inizia</button></div></div>`;
      const root = box.firstElementChild;
      const $ = s => root.querySelector(s);
      const griglia = $('.in-griglia'), meno = $('.in-meno'), contaB = $('.in-conta b');
      // se --g non c'è (si legge il colore del testo, grigio) si usa il colore di riserva del motore
      let rgb = coloreGioco(root);
      if (!rgb || Math.hypot(...I.rgbToOklab(rgb).slice(1)) < 0.04) rgb = I.hexToRgb(I.RIFERIMENTO);
      const cache = {};
      const colori = j => cache[j] || (cache[j] = I.colori(rgb, P.giri[j]));
      let tessere = [];
      // prima di iniziare: una griglia neutra dietro il velo
      griglia.style.setProperty('--n', 3);
      griglia.innerHTML = '<i class="in-t finto"></i>'.repeat(9);
      ctx.pill('0');

      function riparti(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

      // ---------- un giro ----------
      function mostraGiro() {
        const g = P.giri[k], col = colori(k);
        griglia.style.setProperty('--n', g.n);
        let h = '';
        for (let i = 0; i < g.n * g.n; i++) h += `<button type="button" class="in-t" data-i="${i}" aria-label="Tessera ${i + 1}" style="background:${i === g.odd ? col.diverso : col.base}"></button>`;
        griglia.innerHTML = h;
        tessere = [...griglia.querySelectorAll('.in-t')];
        riparti(griglia, 'entra');
      }

      // ---------- il tempo ----------
      function resta() { return P.durata - (performance.now() - t0) - penalita; }
      function aggiorna(ms) {
        const dec = Math.max(0, Math.round(ms / 100));
        if (dec === ultimoAvanz) return;
        ultimoAvanz = dec;
        ctx.avanz(dec / 10, P.durata / 1000, 'Tempo', '0:' + pad(Math.ceil(dec / 10)));
        root.classList.toggle('ultimi', ms < 5000);
      }
      function tick() {
        raf = 0;
        if (document.hidden) { raf = requestAnimationFrame(tick); return; }
        const r = resta();
        aggiorna(r);
        if (r <= 0) { fine(); return; }
        raf = requestAnimationFrame(tick);
      }

      // ---------- tocchi ----------
      function inizia(e) {
        if (e) e.preventDefault();
        if (fase !== 'pronto') return;
        fase = 'gioco';
        ctx.inizia(); ctx.tocco();
        root.dataset.fase = 'gioco';
        mostraGiro();
        t0 = performance.now();
        raf = requestAnimationFrame(tick);
      }
      function tocco(e) {
        if (e.button != null && e.button > 0) return;
        const t = e.target.closest ? e.target.closest('.in-t') : null;
        if (!t || fase !== 'gioco' || bloccato) return;
        e.preventDefault();
        const i = +t.dataset.i;
        if (i === P.giri[k].odd) {
          trovate++;
          ctx.pill(String(trovate));
          ctx.nota(Math.min(15, trovate));
          riparti(t, 'preso');
          bloccato = true;
          dopo(110, () => {
            bloccato = false;
            if (fase !== 'gioco') return;
            k = Math.min(k + 1, P.giri.length - 1);
            mostraGiro();
          });
        } else {
          errori++;
          penalita += P.penale;
          ctx.errore();
          riparti(t, 'no');
          riparti(meno, 'su');
          aggiorna(resta());
        }
      }

      // ---------- finale ----------
      function fine() {
        if (fase !== 'gioco') return;
        fase = 'fine';
        cancelAnimationFrame(raf); raf = 0;
        root.dataset.fase = 'fine';
        root.classList.remove('ultimi');
        const R = I.punteggio(P, trovate);
        const err = errori === 1 ? '1 errore' : errori + ' errori';
        const titolo = R.oro ? 'Occhio di falco!' : trovate >= P.oro - 4 ? 'Occhio fino!' : trovate >= 8 ? 'Niente male!' : 'Tutte uguali?';
        ctx.vinto({
          titolo,
          dettaglio: (trovate === 1 ? '1 tessera trovata' : trovate + ' tessere trovate') + ' in ' + (P.durata / 1000) + ' secondi' + (errori ? ', ' + err + '.' : ', senza errori.'),
          oro: 'punti',
          punti: {
            v: String(trovate), l: trovate === 1 ? 'trovata' : 'trovate',
            riga: trovate + (trovate === 1 ? ' trovata' : ' trovate') + ' in ' + (P.durata / 1000) + ' s',
            oro: R.oro,
            notaOro: 'Da ' + P.oro + ' in su: tessera d’oro.',
            nota: 'Con ' + P.oro + ' trovate sarebbe stata d’oro.',
            v2: { v: String(errori), l: errori === 1 ? 'errore' : 'errori' },
          },
        }, 2400);
        // l'intrusa che mancava si mostra, poi il conto sale
        const odd = tessere[P.giri[k].odd];
        if (odd) dopo(60, () => odd.classList.add('svela'));
        dopo(650, () => {
          root.classList.add('conta');
          const tc = performance.now(), D = Math.min(1000, 250 + trovate * 40);
          let tappa = 0;
          const su = () => {
            const t = Math.min(1, (performance.now() - tc) / D), v = Math.round(trovate * (1 - Math.pow(1 - t, 3)));
            contaB.textContent = String(v);
            while (tappa < 6 && trovate && v >= trovate * (tappa + 1) / 6) { tappa++; ctx.nota(tappa + 1); }
            raf = t < 1 ? requestAnimationFrame(su) : 0;
            if (t >= 1) root.classList.add('contato');
          };
          raf = requestAnimationFrame(su);
        });
      }

      // ---------- foto: la differenza più sottile che hai trovato, con un anello sull'intrusa ----------
      function foto() {
        const j = Math.max(0, trovate - 1), g = P.giri[j], col = colori(j);
        const W = 300, G = g.n > 4 ? 8 : 10, C = (W - (g.n - 1) * G) / g.n, R = Math.round(Math.max(10, 44 / g.n + 8));
        const f = v => +v.toFixed(1);
        let s = `<svg class="intruso foto" viewBox="0 0 ${W} ${W}" role="img" aria-label="La differenza più sottile trovata">`;
        for (let i = 0; i < g.n * g.n; i++) {
          const x = f((i % g.n) * (C + G)), y = f(((i / g.n) | 0) * (C + G));
          s += `<rect x="${x}" y="${y}" width="${f(C)}" height="${f(C)}" rx="${R}" style="fill:${i === g.odd ? col.diverso : col.base}"/>`;
          if (i === g.odd) s += `<rect class="in-f-anello" x="${f(x + 3)}" y="${f(y + 3)}" width="${f(C - 6)}" height="${f(C - 6)}" rx="${R - 3}"/>`;
        }
        return s + '</svg>';
      }

      // da tastiera (Invio o Spazio su una tessera) arriva un click senza puntatore
      const tastiera = e => { if (e.detail === 0 && e.target !== bInizia) tocco(e); };
      // pagina nascosta (telefono bloccato, altra app): il tempo si ferma e riparte al ritorno
      let nascosta = 0;
      const visibilita = () => {
        if (fase !== 'gioco') return;
        if (document.hidden) nascosta = performance.now();
        else if (nascosta) { t0 += performance.now() - nascosta; nascosta = 0; }
      };
      const bInizia = $('.in-inizia');
      bInizia.addEventListener('click', inizia);
      root.addEventListener('pointerdown', tocco);
      root.addEventListener('click', tastiera);
      document.addEventListener('visibilitychange', visibilita);

      return {
        aiuto() {},
        foto,
        via() {
          fase = 'via';
          timers.forEach(clearTimeout); timers.length = 0;
          cancelAnimationFrame(raf); raf = 0;
          bInizia.removeEventListener('click', inizia);
          root.removeEventListener('pointerdown', tocco);
          root.removeEventListener('click', tastiera);
          document.removeEventListener('visibilitychange', visibilita);
          const a = document.activeElement;
          if (a && root.contains && root.contains(a) && a.blur) a.blur();
        },
      };
    },
  };
})();
