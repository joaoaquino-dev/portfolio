(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* 1. Tema claro / escuro */
  function initTheme() {
    const toggle = $('#themeToggle');
    const metaTheme = $('meta[name="theme-color"]');
    if (!toggle) return;

    const apply = (theme, persist) => {
      document.documentElement.dataset.theme = theme;
      toggle.setAttribute('aria-pressed', String(theme === 'dark'));
      toggle.setAttribute(
        'aria-label',
        theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'
      );
      if (metaTheme) metaTheme.content = theme === 'dark' ? '#101214' : '#fafafa';
      if (persist) {
        try { localStorage.setItem('ja-theme', theme); } catch {}
      }
    };

    const current = document.documentElement.dataset.theme || 'light';
    apply(current, false);

    toggle.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next, true);
    });
  }

  /* 2. Abas Produto / Arquitetura com suporte a teclado */
  function initTabs() {
    $$('[role="tablist"]').forEach((list) => {
      const tabs = $$('[role="tab"]', list);

      const activate = (tab) => {
        tabs.forEach((t) => {
          const selected = t === tab;
          t.setAttribute('aria-selected', String(selected));
          t.tabIndex = selected ? 0 : -1;
          const panel = document.getElementById(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !selected;
        });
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

  /* 3. Demonstração interativa de protocolos do Aquino Code */
  function initHubDemo() {
    const pills = $$('.hub-pill[data-proto]');
    const transport = $('#hubTransport');
    const bridge = $('#hubBridge');
    const file = $('#hubFile');
    const code = $('#hubCode');
    if (!pills.length || !transport || !bridge || !file || !code) return;

    const states = {
      claude: {
        transport: 'stdin / stdout (stream-json, shell: false)',
        bridge: 'src/models.js → aprovação antes de escrita',
        file: 'src/fs.js',
        lines: [
          ['diff-ctx', "  const full = path.resolve(root, rel);"],
          ['diff-del', "- if (!full.startsWith(root)) throw new Error('denied');"],
          ['diff-add', "+ const relPath = path.relative(root, full);"],
          ['diff-add', "+ if (relPath.startsWith('..') || path.isAbsolute(relPath))"],
          ['diff-add', "+   throw new Error('Caminho fora do workspace');"],
        ],
      },
      agy: {
        transport: 'stdin / stdout (JSON-RPC / ACP, shell: false)',
        bridge: 'src/browser-mcp.js → CDP local (127.0.0.1)',
        file: 'src/models.js',
        lines: [
          ['diff-ctx', "  const req = { jsonrpc: '2.0', id: ++seq, method, params };"],
          ['diff-del', "- proc.stdin.write(JSON.stringify(req));"],
          ['diff-add', "+ if (!proc.stdin.writable) throw new Error('CLI encerrado');"],
          ['diff-add', "+ proc.stdin.write(JSON.stringify(req) + '\\n');"],
          ['diff-ctx', "  return pending.set(req.id, { resolve, reject });"],
        ],
      },
    };

    const renderCode = (lines) => {
      code.textContent = '';
      lines.forEach(([cls, text], i) => {
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = text + (i < lines.length - 1 ? '\n' : '');
        code.appendChild(span);
      });
    };

    pills.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.proto;
        const data = states[key];
        if (!data) return;

        pills.forEach((p) => {
          const on = p === btn;
          p.classList.toggle('is-active', on);
          p.setAttribute('aria-pressed', String(on));
        });

        transport.textContent = data.transport;
        bridge.textContent = data.bridge;
        file.textContent = data.file;
        renderCode(data.lines);
      });
    });
  }

  /* 4. Lightbox nativo com <dialog> */
  function initLightbox() {
    const dialog = $('#lightbox');
    const img = $('#lightboxImg');
    const caption = $('#lightboxCaption');
    const closeBtn = $('#lightboxClose');
    if (!dialog || !img || !caption || !closeBtn) return;

    $$('[data-lightbox]').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const src = trigger.dataset.lightbox;
        const text = trigger.dataset.caption || '';
        const thumb = $('img', trigger);

        img.src = src;
        img.alt = thumb ? thumb.alt : text;
        caption.textContent = text;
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

  /* 5. Copiar e-mail */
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
        status.textContent = 'Endereço: ' + email;
      }
      clearTimeout(timer);
      timer = setTimeout(() => { status.textContent = ''; }, 3000);
    });
  }

  /* 6. Contagem de commits ao vivo via API pública do GitHub (cache 30 min) */
  function initGithubStats() {
    const items = $$('[data-repo]');
    if (!items.length) return;

    const CACHE_KEY = 'ja-gh-commits-v1';
    const TTL = 30 * 60 * 1000;

    let cache = {};
    try {
      const parsed = JSON.parse(sessionStorage.getItem(CACHE_KEY) || '{}');
      if (parsed.ts && Date.now() - parsed.ts < TTL) cache = parsed.data || {};
    } catch {}

    const formatDate = (iso) => {
      try {
        const d = new Date(iso);
        return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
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

    const saveCache = () => {
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: cache }));
      } catch {}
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
          saveCache();
          paint(el, info);
        }
      } catch {
        /* mantém o fallback estático já escrito no HTML */
      }
    });
  }

  initTheme();
  initTabs();
  initHubDemo();
  initLightbox();
  initCopyEmail();
  initGithubStats();
})();
