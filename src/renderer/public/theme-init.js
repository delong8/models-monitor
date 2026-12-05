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

  const languageValid = ['zh-CN', 'en', 'system'];
  let languageStored = null;
  try {
    languageStored = localStorage.getItem('models-monitor-language');
  } catch {
    // ignore storage restrictions
  }
  const languageDesktop = window.desktopLanguage && window.desktopLanguage.initial;
  const languagePreference = languageValid.includes(languageStored)
    ? languageStored
    : languageValid.includes(languageDesktop)
      ? languageDesktop
      : 'zh-CN';
  const systemLanguage = (navigator.language || '').toLowerCase().startsWith('zh')
    ? 'zh-CN'
    : 'en';
  const language = languagePreference === 'system' ? systemLanguage : languagePreference;
  document.documentElement.lang = language;
  document.title =
    language === 'en'
      ? 'Models Monitor · LLM Connectivity Check'
      : 'Models Monitor · 大模型连通性检测';
})();
