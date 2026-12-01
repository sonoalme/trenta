// Lampo: alcune caselle si accendono per un attimo, poi si spengono; toccale a memoria.
// Si parte da 3 caselle e a ogni giro riuscito se ne aggiunge una. Tre errori e finisce.
// Finale: le caselle del giro più lungo ricordato si riaccendono una alla volta, contando.
(function () {
  'use strict';
  window.Giochi = window.Giochi || {};

  window.Giochi.lampo = {
    tipo: 'sfida',
    chip: 'Ricorda le caselle accese',
    mount(box, P, ctx) {
      const L = window.Lampo;
      const n = P.n, N = n * n;
      const timers = [];
      const dopo = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
      let st = L.nuovoStato(P), schema = [], presi = new Set(), attivo = false, avviata = false, finita = false;
      let ultimo = [];   // l'ultimo schema ricordato per intero (per il finale e la foto)

      let h = `<div class="lampo gioco" data-fase="pronto" style="--n:${n}">` +
        `<div class="lp-testa"><span class="lp-fase">Pronto?</span><span class="lp-err" aria-label="Errori"><i></i><i></i><i></i></span><b class="lp-conta">0</b></div>` +
        `<div class="lp-griglia">`;
      for (let k = 0; k < N; k++) h += `<button type="button" class="lp-c" data-i="${k}" aria-label="Casella ${k + 1}"></button>`;
      h += `</div><div class="lp-velo"><p>Ricorda le caselle che si accendono, poi toccale.<small>Tre errori e finisce</small></p><button type="button" class="lp-inizia">Inizia</button></div></div>`;
      box.innerHTML = h;
      const root = box.firstElementChild;
      const $ = s => root.querySelector(s);
      const celle = [...root.querySelectorAll('.lp-c')];
      const faseEl = $('.lp-fase'), conta = $('.lp-conta'), err = [...root.querySelectorAll('.lp-err i')];
      ctx.pill('0');

      const STATI = ['acc', 'ok', 'no', 'manca', 'onda', 'fin', 'pop'];
      function pulisci() { celle.forEach(c => STATI.forEach(s => c.classList.remove(s))); }
      // fa ripartire una piccola animazione CSS
      function riparti(c, cls) { c.classList.remove(cls); void c.offsetWidth; c.classList.add(cls); }
      function scrivi(t, cls) { faseEl.textContent = t; root.dataset.fase = cls; }

      // ---------- un giro ----------
      function giro() {
        if (finita) return;
        pulisci(); presi = new Set(); attivo = false;
        schema = L.giro(P, st);
        scrivi(schema.length + ' caselle · guarda', 'guarda');
        dopo(450, () => {
          schema.forEach(k => celle[k].classList.add('acc'));
          ctx.tocco();
        });
        dopo(450 + P.acceso, () => {
          schema.forEach(k => celle[k].classList.remove('acc'));
          scrivi('Tocca le ' + schema.length + ' caselle', 'tocca');
          attivo = true;
        });
      }
      function riuscito() {
        attivo = false;
        ultimo = schema.slice();
        st = L.esito(P, st, true);
        ctx.pill(String(st.migliore));
        scrivi('Giusto!', 'bene');
        dopo(200, () => { schema.forEach((k, i) => dopo(i * 40, () => riparti(celle[k], 'onda'))); ctx.bene(); });
        dopo(1000, () => { if (st.finita) finale(); else giro(); });
      }
      function sbagliato(k) {
        attivo = false;
        riparti(celle[k], 'no');
        ctx.errore();
        st = L.esito(P, st, false);
        err.forEach((e, i) => e.classList.toggle('on', i < st.errori));
        scrivi('Erano queste', 'errore');
        dopo(260, () => schema.forEach(c => { if (!presi.has(c)) celle[c].classList.add('manca'); }));
        dopo(1500, () => { if (st.finita) finale(); else giro(); });
      }

      // ---------- tocchi ----------
      function tocco(e) {
        if (e.button != null && e.button > 0) return;
        const c = e.target.closest ? e.target.closest('.lp-c') : null;
        if (!c || !attivo) return;
        e.preventDefault();
        const k = +c.dataset.i;
        if (presi.has(k)) return;
        if (schema.includes(k)) {
          presi.add(k);
          c.classList.add('ok');
          riparti(c, 'pop');
          ctx.nota(presi.size);
          if (presi.size === schema.length) riuscito();
        } else sbagliato(k);
      }
      function inizia(e) {
        if (e) e.preventDefault();
        if (avviata) return;
        avviata = true;
        ctx.inizia(); ctx.tocco();
        root.classList.add('via');
        dopo(250, giro);
      }

      // ---------- finale ----------
      function finale() {
        if (finita) return;
        finita = true; attivo = false;
        const m = st.migliore, R = L.punteggio(P, m);
        pulisci();
        scrivi(m ? 'Caselle ricordate' : 'Nessun giro completo', 'fine');
        conta.textContent = '0';
        const passo = m ? Math.min(150, 1100 / m) : 0;
        const durata = Math.max(1500, 450 + m * passo + 850);
        const titolo = m >= P.max ? 'Memoria perfetta!' : R.oro ? 'Memoria di ferro!' : m >= P.oro - 2 ? 'Bella memoria!' : m ? 'Lampo preso!' : 'Lampo sfuggito!';
        ctx.vinto({
          titolo,
          dettaglio: m ? 'Hai ricordato ' + m + ' caselle accese su una griglia ' + n + '×' + n + '.' : 'Nessun giro completo: domani va meglio.',
          oro: 'punti',
          punti: {
            v: String(m), l: m === 1 ? 'casella' : 'caselle',
            riga: m + (m === 1 ? ' casella' : ' caselle') + ' a memoria',
            oro: R.oro,
            notaOro: 'Da ' + P.oro + ' caselle in su: tessera d’oro.',
            nota: 'Con ' + P.oro + ' caselle sarebbe stata d’oro.',
          },
        }, durata);
        ultimo.forEach((k, i) => dopo(450 + i * passo, () => {
          celle[k].classList.add('fin'); riparti(celle[k], 'pop');
          conta.textContent = String(i + 1);
          ctx.nota(i + 1);
        }));
        dopo(450 + m * passo + 150, () => { ultimo.forEach((k, i) => dopo(i * 30, () => riparti(celle[k], 'onda'))); root.classList.add('contato'); });
      }

      // ---------- foto: la griglia con il giro più lungo ricordato ----------
      function foto() {
        const C = 64, G = 10, S = C + G, W = n * C + (n - 1) * G, R = n > 4 ? 15 : 18;
        const acc = new Set(ultimo);
        let s = `<svg class="lampo foto" viewBox="0 0 ${W} ${W}" role="img" aria-label="${ultimo.length} caselle ricordate">`;
        for (let k = 0; k < N; k++) {
          s += `<rect x="${(k % n) * S}" y="${((k / n) | 0) * S}" width="${C}" height="${C}" rx="${R}" style="fill:var(${acc.has(k) ? '--g' : '--soft'})"/>`;
        }
        return s + '</svg>';
      }

      // da tastiera (Invio o Spazio su una casella) arriva un click senza puntatore
      const tastiera = e => { if (e.detail === 0 && e.target !== bInizia) tocco(e); };
      const bInizia = $('.lp-inizia');
      bInizia.addEventListener('click', inizia);
      root.addEventListener('pointerdown', tocco);
      root.addEventListener('click', tastiera);

      return {
        aiuto() {},
        foto,
        via() {
          finita = true;
          timers.forEach(clearTimeout); timers.length = 0;
          bInizia.removeEventListener('click', inizia);
          root.removeEventListener('pointerdown', tocco);
          root.removeEventListener('click', tastiera);
          const a = document.activeElement;
          if (a && root.contains && root.contains(a) && a.blur) a.blur();
        },
      };
    },
  };
})();
