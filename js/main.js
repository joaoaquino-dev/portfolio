(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scenes = $$('main .scene');
  const navLinks = $$('.site-nav a');
  const hudRoom = $('#hudRoom');
  const progressBar = $('#progressBar');
  const stage = $('#stage');

  let gallery = null;
  let anchors = [];
  let activeStation = -1;

  /* ---------- 1. Mapeamento Scroll -> Estação 3D ---------- */
  function measure() {
    const vh = window.innerHeight;
    anchors = scenes.map((sec) => sec.offsetTop + sec.offsetHeight * 0.5 - vh * 0.5);
  }

  function scrollToK(y) {
    if (!anchors.length) return 0;
    if (y <= anchors[0]) return 0;
    const last = anchors.length - 1;
    if (y >= anchors[last]) return last;
    for (let i = 0; i < last; i++) {
      if (y < anchors[i + 1]) {
        const span = Math.max(1, anchors[i + 1] - anchors[i]);
        return i + (y - anchors[i]) / span;
      }
    }
    return last;
  }

  function jumpTo(stationIdx) {
    measure();
    const target = scenes[stationIdx];
    if (!target) return;
    const top = document.documentElement.classList.contains('mode-reading')
      ? Math.max(0, target.offsetTop - 72)
      : Math.max(0, anchors[stationIdx]);
    window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function updateScrollState() {
    const k = scrollToK(window.scrollY);
    if (gallery) gallery.setK(k);

    const maxIdx = Math.max(1, scenes.length - 1);
    if (progressBar) {
      progressBar.style.transform = `scaleX(${Math.max(0, Math.min(1, k / maxIdx))})`;
    }

    const idx = Math.round(k);
    if (idx !== activeStation && scenes[idx]) {
      activeStation = idx;
      if (hudRoom) hudRoom.textContent = `Galeria / ${scenes[idx].dataset.room || ''}`;
      const navIdx = idx === 0 ? -1 : idx <= 4 ? 0 : idx === 5 ? 1 : idx === 6 ? 2 : 3;
      navLinks.forEach((a, i) => a.classList.toggle('is-active', i === navIdx));
    }
  }

  /* ---------- 2. Inicialização WebGL (com fallback limpo) ---------- */
  function hasWebGL() {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }

  function init3D() {
    if (!stage || !window.createGallery3D || !hasWebGL()) {
      document.documentElement.classList.add('no-gl');
      return;
    }
    stage.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      document.documentElement.classList.add('no-gl');
    });
    try {
      gallery = window.createGallery3D(stage, { reduceMotion });
      updateScrollState();
    } catch (err) {
      console.error('Fallback para modo leitura:', err);
      document.documentElement.classList.add('no-gl');
    }
  }

  /* ---------- 3. Parallax do mouse + arraste orbital na câmera ---------- */
  function initCameraInteraction() {
    let dragging = false;
    let startX = 0;
    let startY = 0;

    window.addEventListener('pointermove', (e) => {
      if (!gallery) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = -(e.clientY / window.innerHeight - 0.5) * 2;
      gallery.setMouse(nx, ny);

      if (dragging) {
        const dx = (e.clientX - startX) / window.innerWidth;
        const dy = (e.clientY - startY) / window.innerHeight;
        gallery.setDrag(
          Math.max(-0.55, Math.min(0.55, dx * 1.4)),
          Math.max(-0.32, Math.min(0.32, -dy * 0.9))
        );
      }
    }, { passive: true });

    if (stage) {
      stage.addEventListener('pointerdown', (e) => {
        if (!gallery || e.pointerType !== 'mouse' || e.button !== 0) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        stage.classList.add('is-dragging');
      });

      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        stage.classList.remove('is-dragging');
        if (gallery) gallery.setDrag(0, 0);
      };

      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }
  }

  /* ---------- 4. Modo Leitura (2D claro) vs Galeria 3D ---------- */
  function initModeToggle() {
    const btn = $('#modeToggle');
    const metaTheme = $('meta[name="theme-color"]');
    if (!btn) return;

    const applyMode = (reading) => {
      document.documentElement.classList.toggle('mode-reading', reading);
      btn.setAttribute('aria-pressed', String(reading));
      btn.textContent = reading ? 'Galeria 3D' : 'Modo leitura';
      if (metaTheme) metaTheme.content = reading ? '#fafafa' : '#090b0f';
      if (gallery) gallery.setPaused(reading);
      measure();
      updateScrollState();
    };

    if (document.documentElement.classList.contains('no-gl')) {
      btn.hidden = true;
      return;
    }

    btn.addEventListener('click', () => {
      const next = !document.documentElement.classList.contains('mode-reading');
      applyMode(next);
    });
  }

  /* ---------- 5. Abas Produto / Explodir Arquitetura 3D ---------- */
  function initTabs() {
    $$('[role="tablist"]').forEach((list) => {
      const tabs = $$('[role="tab"]', list);
      const section = list.closest('[data-project]');
      const projectKey = section ? section.dataset.project : null;

      const activate = (tab) => {
        tabs.forEach((t) => {
          const selected = t === tab;
          t.setAttribute('aria-selected', String(selected));
          t.tabIndex = selected ? 0 : -1;
          const panel = document.getElementById(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !selected;
        });

        if (gallery && projectKey) {
          gallery.setExploded(projectKey, tab.dataset.explode === '1');
        }
      };

      tabs.forEach((tab, idx) => {
        tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
        tab.addEventListener('click', () => activate(tab));
        tab.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          const next = tabs[(idx + dir + tabs.length) % tabs.length];
          activate(next);
          next.focus();
        });
      });
    });
  }

  /* ---------- 6. Alternador ao vivo da tela 3D do Aquino Code ---------- */
  function initHubProtoSwitcher() {
    const buttons = $$('.proto-btn[data-proto]');
    if (!buttons.length) return;

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const proto = btn.dataset.proto;
        buttons.forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        if (gallery) gallery.setHubProto(proto);
      });
    });
  }

  /* ---------- 7. Lightbox nativo (<dialog>) ---------- */
  function initLightbox() {
    const dialog = $('#lightbox');
    const img = $('#lightboxImg');
    const caption = $('#lightboxCaption');
    const closeBtn = $('#lightboxClose');
    if (!dialog || !img || !caption || !closeBtn) return;

    $$('[data-lightbox]').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        img.src = trigger.dataset.lightbox;
        img.alt = trigger.dataset.caption || '';
        caption.textContent = trigger.dataset.caption || '';
        dialog.showModal();
      });
    });

    closeBtn.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      img.removeAttribute('src');
      img.alt = '';
    });
  }

  /* ---------- 8. Copiar e-mail ---------- */
  function initCopyEmail() {
    const btn = $('#copyEmail');
    const status = $('#copyStatus');
    if (!btn || !status) return;

    let timer = null;
    btn.addEventListener('click', async () => {
      const email = btn.dataset.email || 'joaoaquino.dev@outlook.com';
      try {
        await navigator.clipboard.writeText(email);
        status.textContent = 'E-mail copiado para a área de transferência.';
      } catch {
        status.textContent = `Endereço: ${email}`;
      }
      clearTimeout(timer);
      timer = setTimeout(() => { status.textContent = ''; }, 3000);
    });
  }

  /* ---------- 9. Commits ao vivo via API pública do GitHub ---------- */
  function initGithubStats() {
    const items = $$('[data-repo]');
    if (!items.length) return;

    const CACHE_KEY = 'ja-gh-commits-v2';
    const TTL = 30 * 60 * 1000;
    let cache = {};
    try {
      const parsed = JSON.parse(sessionStorage.getItem(CACHE_KEY) || '{}');
      if (parsed.ts && Date.now() - parsed.ts < TTL) cache = parsed.data || {};
    } catch {}

    const formatDate = (iso) => {
      try {
        return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      } catch {
        return '';
      }
    };

    const paint = (el, info) => {
      const target = $('[data-live]', el);
      if (!target || !info) return;
      const parts = [];
      if (info.commits) parts.push(`${info.commits} commits`);
      if (info.date) parts.push(`atualizado em ${info.date}`);
      if (parts.length) target.textContent = parts.join(' · ');
    };

    items.forEach(async (el) => {
      const repo = el.dataset.repo;
      if (!repo) return;
      if (cache[repo]) {
        paint(el, cache[repo]);
        return;
      }
      try {
        const res = await fetch(`https://api.github.com/repos/${repo}/commits?per_page=1`, {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!res.ok) return;
        const link = res.headers.get('link') || '';
        const match = link.match(/&page=(\d+)>;\s*rel="last"/);
        const data = await res.json();
        const commits = match ? Number(match[1]) : (Array.isArray(data) ? data.length : 0);
        const rawDate = data?.[0]?.commit?.committer?.date;
        const info = { commits, date: rawDate ? formatDate(rawDate) : '' };
        if (info.commits) {
          cache[repo] = info;
          try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: cache })); } catch {}
          paint(el, info);
        }
      } catch {}
    });
  }

  /* ---------- Boot ---------- */
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-jump]');
    if (!link) return;
    e.preventDefault();
    jumpTo(Number(link.dataset.jump));
  });

  window.addEventListener('scroll', updateScrollState, { passive: true });
  window.addEventListener('resize', () => {
    measure();
    if (gallery) gallery.resize();
    updateScrollState();
  });

  measure();
  init3D();
  initCameraInteraction();
  initModeToggle();
  initTabs();
  initHubProtoSwitcher();
  initLightbox();
  initCopyEmail();
  initGithubStats();
  updateScrollState();

  // Utilitário de teste para navegar diretamente a uma estação
  window.__jumpTo = jumpTo;
})();
