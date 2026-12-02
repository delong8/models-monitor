import { contextBridge, ipcRenderer } from 'electron';

type ThemePreference = 'light' | 'dark' | 'system';

const THEME_VALUES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const THEME_ARG = '--mm-theme=';

const argument = process.argv.find((entry) => entry.startsWith(THEME_ARG));
const initial = argument?.slice(THEME_ARG.length) ?? 'dark';

contextBridge.exposeInMainWorld('desktopTheme', {
  initial: (THEME_VALUES as readonly string[]).includes(initial) ? initial : 'dark',
  set: (value: ThemePreference) => ipcRenderer.invoke('theme:set', value),
});
