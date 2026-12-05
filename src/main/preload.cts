import { contextBridge, ipcRenderer } from 'electron';

type ThemePreference = 'light' | 'dark' | 'system';
type LanguagePreference = 'zh-CN' | 'en' | 'system';

const THEME_VALUES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const THEME_ARG = '--mm-theme=';
const LANGUAGE_ARG = '--mm-language=';

const argument = process.argv.find((entry) => entry.startsWith(THEME_ARG));
const initial = argument?.slice(THEME_ARG.length) ?? 'dark';

const LANGUAGE_VALUES: readonly LanguagePreference[] = ['zh-CN', 'en', 'system'];
const languageArgument = process.argv.find((entry) => entry.startsWith(LANGUAGE_ARG));
const initialLanguage = languageArgument?.slice(LANGUAGE_ARG.length) ?? 'zh-CN';

contextBridge.exposeInMainWorld('desktopTheme', {
  initial: (THEME_VALUES as readonly string[]).includes(initial) ? initial : 'dark',
  set: (value: ThemePreference) => ipcRenderer.invoke('theme:set', value),
});

contextBridge.exposeInMainWorld('desktopLanguage', {
  initial: (LANGUAGE_VALUES as readonly string[]).includes(initialLanguage)
    ? initialLanguage
    : 'zh-CN',
  set: (value: LanguagePreference) => ipcRenderer.invoke('language:set', value),
});
