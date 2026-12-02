(() => {
  const valid = ['light', 'dark', 'system'];
  let stored = null;
  try {
    stored = localStorage.getItem('models-monitor-theme');
  } catch {
    // ignore storage restrictions
  }
  const desktop = window.desktopTheme && window.desktopTheme.initial;
  const preference = valid.includes(stored) ? stored : valid.includes(desktop) ? desktop : 'dark';
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  const resolved = preference === 'system' ? (prefersDark ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
})();
