const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const themeKey = 'portfolio-theme';
const root = document.documentElement;

try {
  const savedTheme = localStorage.getItem(themeKey);
  if (savedTheme === 'light' || savedTheme === 'dark') {
    root.dataset.theme = savedTheme;
  }
} catch {
  // The toggle still works when storage is unavailable.
}

document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.theme-toggle');

  function isDark() {
    return root.dataset.theme ? root.dataset.theme === 'dark' : systemTheme.matches;
  }

  function updateToggle() {
    toggle.setAttribute('aria-pressed', String(isDark()));
  }

  toggle.addEventListener('click', () => {
    const nextTheme = isDark() ? 'light' : 'dark';
    root.dataset.theme = nextTheme;
    updateToggle();
    try {
      localStorage.setItem(themeKey, nextTheme);
    } catch {
      // Keep the current theme for the rest of this visit.
    }
  });

  systemTheme.addEventListener('change', updateToggle);
  updateToggle();
  toggle.hidden = false;
});
