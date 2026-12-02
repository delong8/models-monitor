import { useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'models-monitor-theme';

const THEME_VALUES: readonly ThemePreference[] = ['light', 'dark', 'system'];

declare global {
  interface Window {
    desktopTheme?: {
      initial?: string;
      set?: (value: ThemePreference) => Promise<unknown>;
    };
  }
}

export const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
}> = [
  { value: 'light', label: '亮色', description: '明亮、低对比的浅色界面' },
  { value: 'dark', label: '暗色', description: '黑金暗色主题' },
  { value: 'system', label: '跟随系统', description: '随系统外观自动切换' },
];

function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_VALUES as readonly string[]).includes(value);
}

export function systemPrefersDark(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
}

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemePreference(stored)) return stored;
  } catch {
    // localStorage may be unavailable; fall back to the desktop setting.
  }
  const initial = window.desktopTheme?.initial;
  return isThemePreference(initial) ? initial : 'dark';
}

export function resolveTheme(
  preference: ThemePreference,
  prefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') return prefersDark ? 'dark' : 'light';
  return preference;
}

export function themeLabel(preference: ThemePreference): string {
  return THEME_OPTIONS.find((option) => option.value === preference)?.label ?? '暗色';
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readThemePreference);
  const [prefersDark, setPrefersDark] = useState<boolean>(systemPrefersDark);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const handle = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    media.addEventListener('change', handle);
    return () => media.removeEventListener('change', handle);
  }, []);

  const resolved = resolveTheme(preference, prefersDark);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
  }, [resolved]);

  const setPreference = (value: ThemePreference) => {
    setPreferenceState(value);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, value);
    } catch {
      // Persisting through the desktop bridge still works when storage is blocked.
    }
    void window.desktopTheme?.set?.(value).catch(() => undefined);
  };

  return { preference, resolved, setPreference };
}
