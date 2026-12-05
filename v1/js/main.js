/**
 * João Aquino — Portfólio
 * Cada recurso é um módulo pequeno, iniciado em boot().
 * Sem GSAP ou com movimento reduzido, a página fica completa e estática.
 */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HAS_GSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const EMAIL = 'joaoaquino.dev@outlook.com';

  /* ---------- Relógio no horário de Brasília ---------- */
  function initClock() {
    const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const tick = () => {
      const t = fmt.format(new Date());
      $('#clock').textContent = `BRASÍLIA ${t}`;
      $('#clock2').textContent = `BRT ${t}`;
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- Quebra de texto em letras/palavras ---------- */
  function splitText() {
    $$('.split').forEach(el => {
      el.innerHTML = [...el.textContent].map(c => `<span class="ch">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
    });
    const man = $('#manifesto');
    man.innerHTML = man.innerHTML.replace(/(<span class="hl">.*?<\/span>)|([^\s<]+)/g,
      (m, hl, w) => `<span class="w">${hl || w}</span>`);
  }

  /* ---------- Campo de pontos: grade que se curva ao redor do ponteiro ---------- */
  function initField() {
    const cv = $('#field'), cx = cv.getContext('2d');
    let W, H, D, mx = -1e4, my = -1e4, tx = -1e4, ty = -1e4;
    const resize = () => { D = Math.min(devicePixelRatio, 2); W = cv.width = cv.offsetWidth * D; H = cv.height = cv.offsetHeight * D; };
    resize();
    addEventListener('resize', resize);
    cv.parentElement.addEventListener('pointermove', e => { const b = cv.getBoundingClientRect(); tx = (e.clientX - b.left) * D; ty = (e.clientY - b.top) * D; });
    cv.parentElement.addEventListener('pointerleave', () => { tx = ty = -1e4; });

    const draw = t => {
      mx += (tx - mx) * .08; my += (ty - my) * .08;
      cx.fillStyle = '#f3f2ee'; cx.fillRect(0, 0, W, H);
      // manchas lentas de ultramarino, como tinta no papel
      [[.78, .32, .16], [.2, .8, .08]].forEach(([x, y, a], i) => {
        const x0 = W * (x + Math.sin(t * .00018 + i * 2) * .06), y0 = H * (y + Math.cos(t * .00015 + i) * .05), r = Math.max(W, H) * .45;
        const g = cx.createRadialGradient(x0, y0, 0, x0, y0, r);
        g.addColorStop(0, `rgba(43,43,255,${a})`); g.addColorStop(1, 'rgba(43,43,255,0)');
        cx.fillStyle = g; cx.fillRect(0, 0, W, H);
      });
      // grade de pontos com lente no ponteiro
      const gap = 26 * D, R = 180 * D;
      for (let y = gap / 2; y < H; y += gap) for (let x = gap / 2; x < W; x += gap) {
        const dx = x - mx, dy = y - my, d = Math.hypot(dx, dy) || 1;
        const k = d < R ? (1 - d / R) : 0, wave = Math.sin(x * .004 + y * .006 + t * .0012) * .5 + .5;
        const px = x + dx / d * k * 26 * D, py = y + dy / d * k * 26 * D;
        cx.fillStyle = k > .05 ? `rgba(43,43,255,${.3 + k * .7})` : `rgba(14,14,16,${.08 + wave * .14})`;
        const sz = (1 + k * 2.4) * D;
        cx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
      // véu de papel para leitura do texto
      const v = cx.createLinearGradient(0, 0, 0, H);
      v.addColorStop(0, 'rgba(243,242,238,.9)'); v.addColorStop(.35, 'rgba(243,242,238,0)'); v.addColorStop(1, 'rgba(243,242,238,.75)');
      cx.fillStyle = v; cx.fillRect(0, 0, W, H);
      if (!REDUCED) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  /* ---------- Commits ao vivo (API pública do GitHub) ----------
   * Cada .p-stats[data-repo] mostra o total de commits e a data do último.
   * Os números no HTML são o valor de reserva: se a API falhar ou bloquear,
   * a página continua correta. Resultado fica 30 min em sessionStorage
   * para não gastar o limite de 60 consultas/hora por visitante. */
  const CACHE_KEY = 'ja-commits-v1', CACHE_MS = 30 * 60 * 1000;
  const fmtDate = iso => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

  async function fetchRepoStats(repo) {
    const res = await fetch(`https://api.github.com/repos/${repo}/commits?per_page=1`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`${repo}: ${res.status}`);
    const [last] = await res.json();
    // com per_page=1, o número da última página é o total de commits
    const lastPage = (res.headers.get('Link') || '').match(/[?&]page=(\d+)>; rel="last"/);
    return { count: lastPage ? +lastPage[1] : 1, date: last.commit.committer.date };
  }

  function renderStats(box, { count, date }) {
    const n = box.querySelector('b[data-n]'), d = box.querySelector('b.date');
    n.dataset.n = count; n.textContent = count;
    d.textContent = fmtDate(date);
    box.querySelector('b.date + small').classList.add('live');
  }

  async function initLiveCommits() {
    const boxes = $$('.p-stats[data-repo]');
    if (!boxes.length || !window.fetch) return;
    let cache = null;
    try { cache = JSON.parse(sessionStorage.getItem(CACHE_KEY)); } catch (e) { /* sem storage */ }
    const fresh = cache && Date.now() - cache.at < CACHE_MS;
    const results = fresh ? cache.data : {};
    await Promise.all(boxes.map(async box => {
      const repo = box.dataset.repo;
      try {
        if (!results[repo]) results[repo] = await fetchRepoStats(repo);
        renderStats(box, results[repo]);
      } catch (e) { /* mantém o valor do HTML */ }
    }));
    const total = Object.values(results).reduce((s, r) => s + r.count, 0);
    if (Object.keys(results).length === boxes.length) {
      const cell = $('#totalCommits'); cell.dataset.n = total; cell.textContent = total;
      if (!fresh) try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: results })); } catch (e) { /* ok */ }
    }
  }

  /* ---------- Cursor, ímã e e-mail ---------- */
  function initCursor() {
    const dot = $('.cur'), ring = $('.cur-ring'), label = ring.querySelector('span');
    let rx = 0, ry = 0, px = 0, py = 0;
    addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; dot.style.transform = `translate(${px}px,${py}px)`; });
    (function loop() { rx += (px - rx) * .16; ry += (py - ry) * .16; ring.style.transform = `translate(${rx}px,${ry}px)`; requestAnimationFrame(loop); })();
    $$('[data-cur]').forEach(a => {
      a.addEventListener('pointerenter', () => { label.textContent = a.dataset.cur; ring.classList.add('big'); });
      a.addEventListener('pointerleave', () => ring.classList.remove('big'));
    });
  }

  function initMagnetic() {
    $$('.mag').forEach(el => {
      el.addEventListener('pointermove', e => {
        const b = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - b.left - b.width / 2) * .3}px,${(e.clientY - b.top - b.height / 2) * .35}px)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transition = 'transform .6s cubic-bezier(.2,.8,.2,1)'; el.style.transform = '';
        setTimeout(() => (el.style.transition = ''), 600);
      });
    });
  }

  function initEmailCopy() {
    const btn = $('#mail'), hint = $('#mailHint');
    const done = msg => { hint.textContent = msg; setTimeout(() => (hint.textContent = 'copiar'), 2000); };
    const select = () => { const r = document.createRange(); r.selectNodeContents(btn.firstChild); const s = getSelection(); s.removeAllRanges(); s.addRange(r); done('selecionado'); };
    btn.addEventListener('click', () => {
      try { navigator.clipboard.writeText(EMAIL).then(() => done('copiado ✓'), select); } catch (e) { select(); }
    });
  }

  /* ---------- Arquitetura: descrição de cada tecnologia ---------- */
  function initArchitecture() {
    const note = $('#archNote'), chips = $$('.chip');
    const show = c => { chips.forEach(x => x.classList.toggle('on', x === c)); note.innerHTML = `<b>${c.textContent}.</b> ${c.dataset.role}`; };
    chips.forEach(c => ['pointerenter', 'focus', 'click'].forEach(ev => c.addEventListener(ev, () => show(c))));
    show($('.chip.on') || chips[0]);
  }

  /* ---------- Animações com GSAP ---------- */
  function initMotion() {
    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);

    // rolagem suave
    let lenis = null;
    if (typeof window.Lenis !== 'undefined') {
      lenis = new window.Lenis({ lerp: .09 });
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(t => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
      $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
        const t = $(a.getAttribute('href')); if (t) { e.preventDefault(); lenis.scrollTo(t); }
      }));
      lenis.stop();
    }

    // carregamento: contador 000 → 100
    const clock = { v: 0 };
    gsap.timeline()
      .to(clock, { v: 100, duration: 1.7, ease: 'power2.inOut', onUpdate: () => {
        $('#count').textContent = String(Math.round(clock.v)).padStart(3, '0');
        $('#bar').style.transform = `scaleX(${clock.v / 100})`;
      } })
      .to('#loader', { yPercent: -100, duration: 1, ease: 'expo.inOut' })
      .from('.name .ch', { yPercent: 110, rotate: 8, duration: 1.2, ease: 'expo.out', stagger: .045 }, '-=.55')
      .from('.hero-meta>*, .hero-top', { y: 30, opacity: 0, duration: 1, ease: 'power3.out', stagger: .1 }, '-=.9')
      .from('.nav', { y: -30, opacity: 0, duration: .8 }, '-=.9')
      .add(() => { $('#loader')?.remove(); lenis?.start(); });

    // herói sai de cena
    const heroST = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
    gsap.to('.name', { yPercent: -25, scale: .92, filter: 'blur(6px)', opacity: .2, ease: 'none', scrollTrigger: heroST });
    gsap.to('#field', { yPercent: 30, ease: 'none', scrollTrigger: { ...heroST } });

    // manifesto acende palavra por palavra
    gsap.to('.manifesto .w', { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: '.manifesto', start: 'top 70%', end: 'bottom 55%', scrub: true } });

    // zoom através do "O"
    const setOrigin = () => {
      const h = $('#zoomText'), o = $('#zoomO');
      gsap.set(h, { scale: 1 });
      const hb = h.getBoundingClientRect(), ob = o.getBoundingClientRect();
      gsap.set(h, { transformOrigin: `${ob.left - hb.left + ob.width / 2}px ${ob.top - hb.top + ob.height * .55}px` });
    };
    setOrigin();
    gsap.timeline({ scrollTrigger: { trigger: '#zoom', start: 'top top', end: '+=180%', pin: true, scrub: 1, onRefreshInit: setOrigin } })
      .to('#zoomBg', { opacity: 1, duration: .6 }, 0)
      .to('.zoom-cap', { opacity: 0, duration: .2 }, 0)
      .to('#zoomText', { scale: 28, ease: 'power3.in', duration: .8 }, 0)
      .to('#zoomText', { opacity: 0, duration: .15 }, .65)
      .fromTo('#zoomEnd', { opacity: 0, scale: .85 }, { opacity: 1, scale: 1, duration: .3, ease: 'power2.out' }, .75)
      .to({}, { duration: .2 });

    // galeria horizontal (desktop) / vertical (mobile)
    gsap.matchMedia()
      .add('(min-width:900px)', () => {
        const track = $('#track'), work = $('.work'); const dist = () => track.scrollWidth - work.clientWidth;
        const h = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: {
          trigger: '.work', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true,
          onUpdate: s => gsap.set('#prog', { scaleX: s.progress }) } });
        $$('.panel').forEach(p => gsap.from(p.querySelectorAll('.p-title,.p-lead,.p-list,.chips,.btns'),
          { y: 60, opacity: 0, stagger: .06, ease: 'power3.out', scrollTrigger: { trigger: p, containerAnimation: h, start: 'left 75%', end: 'left 25%', scrub: 1 } }));
        $$('.par').forEach(el => gsap.fromTo(el, { x: +el.dataset.s * 2 }, { x: -el.dataset.s * 2, ease: 'none',
          scrollTrigger: { trigger: el.closest('.panel'), containerAnimation: h, start: 'left right', end: 'right left', scrub: true } }));
      })
      .add('(max-width:899px)', () => {
        $$('.par').forEach(el => gsap.fromTo(el, { y: +el.dataset.s }, { y: -el.dataset.s, ease: 'none',
          scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } }));
      });

    // números contam até o valor final
    $$('.cell b, .p-stats b[data-n]').forEach(b => {
      const n = { v: 0 };
      // lê data-n só na hora de animar: os commits ao vivo podem tê-lo atualizado
      ScrollTrigger.create({ trigger: b, start: 'top 85%', once: true,
        onEnter: () => gsap.fromTo(n, { v: 0 }, { v: +b.dataset.n, duration: 1.8, ease: 'power3.out', onUpdate: () => (b.textContent = Math.round(n.v)) }) });
    });

    // camadas da arquitetura entram em sequência
    gsap.from('.layer', { x: 60, opacity: 0, stagger: .08, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.layers', start: 'top 80%' } });

    // faixas reagem à velocidade da rolagem
    $$('.mq-in').forEach(r => r.parentNode.appendChild(r.cloneNode(true)));
    const rows = $$('.mq'), pos = [0, 0]; let vel = 0;
    ScrollTrigger.create({ onUpdate: s => (vel = gsap.utils.clamp(-40, 40, s.getVelocity() / 100)) });
    gsap.ticker.add(() => {
      rows.forEach((m, i) => {
        const w = m.firstElementChild.offsetWidth, dir = i ? 1 : -1;
        pos[i] = (((pos[i] + dir * (1.2 + Math.abs(vel) * .6)) % w) - w) % w;
        m.querySelectorAll('.mq-in').forEach(x => (x.style.transform = `translateX(${pos[i]}px) skewX(${-vel * .4 * dir}deg)`));
      });
      vel *= .92;
    });

    // contato
    gsap.from('.big span', { yPercent: 100, opacity: 0, stagger: .12, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.contact', start: 'top 70%' } });

    addEventListener('load', () => ScrollTrigger.refresh());
  }

  /* ---------- Boot ---------- */
  function boot() {
    initClock();
    splitText();
    initField();
    initLiveCommits();
    initCursor();
    initMagnetic();
    initEmailCopy();
    initArchitecture();
    if (HAS_GSAP && !REDUCED) initMotion();
    else { $('#loader')?.remove(); $$('.manifesto .w').forEach(w => (w.style.opacity = 1)); }
  }
  boot();
})();
