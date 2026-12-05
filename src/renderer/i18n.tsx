import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  translate,
  type AppLanguage,
  type LanguagePreference,
  type MessageKey,
  type TFunction,
} from './messages';

export const LANGUAGE_STORAGE_KEY = 'models-monitor-language';

const LANGUAGE_VALUES: readonly LanguagePreference[] = ['zh-CN', 'en', 'system'];

declare global {
  interface Window {
    desktopLanguage?: {
      initial?: string;
      set?: (value: LanguagePreference) => Promise<unknown>;
    };
  }
}

export const LANGUAGE_OPTIONS: Array<{
  value: LanguagePreference;
  labelKey: MessageKey;
}> = [
  { value: 'zh-CN', labelKey: 'settings.languageZh' },
  { value: 'en', labelKey: 'settings.languageEn' },
  { value: 'system', labelKey: 'settings.languageSystem' },
];

function isLanguagePreference(value: unknown): value is LanguagePreference {
  return typeof value === 'string' && (LANGUAGE_VALUES as readonly string[]).includes(value);
}

export function systemLanguage(): AppLanguage {
  const candidates = [navigator.language, ...(navigator.languages ?? [])];
  const first = candidates.find((value) => typeof value === 'string' && value.trim().length > 0);
  return first?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export function resolveLanguage(preference: LanguagePreference): AppLanguage {
  return preference === 'system' ? systemLanguage() : preference;
}

export function readLanguagePreference(): LanguagePreference {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguagePreference(stored)) return stored;
  } catch {
    // localStorage may be unavailable; fall back to the desktop setting.
  }
  const initial = window.desktopLanguage?.initial;
  return isLanguagePreference(initial) ? initial : 'zh-CN';
}

let currentLanguage: AppLanguage = resolveLanguage(readLanguagePreference());

export function getCurrentLanguage(): AppLanguage {
  return currentLanguage;
}

export function translateCurrent(
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  return translate(currentLanguage, key, params);
}

export function currentLocale(): string {
  return currentLanguage === 'en' ? 'en-US' : 'zh-CN';
}

interface I18nValue {
  preference: LanguagePreference;
  language: AppLanguage;
  setPreference: (value: LanguagePreference) => void;
  t: TFunction;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<LanguagePreference>(readLanguagePreference);
  const language = resolveLanguage(preference);

  // Keep the module-level language in sync before child effects issue API calls.
  currentLanguage = language;
  const languageRef = useRef(language);
  languageRef.current = language;

  // Stable identity: changing t would re-run effects that fetch data, clearing
  // the current model and reloading providers on every language switch.
  const t = useCallback<TFunction>((key, params) => {
    return translate(languageRef.current, key, params);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = translate(language, 'app.title');
  }, [language]);

  const setPreference = useCallback((value: LanguagePreference) => {
    if (!isLanguagePreference(value)) return;
    setPreferenceState(value);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, value);
    } catch {
      // Persisting through the desktop bridge still works when storage is blocked.
    }
    void window.desktopLanguage?.set?.(value).catch(() => undefined);
  }, []);

  const value = useMemo<I18nValue>(
    () => ({ preference, language, setPreference, t }),
    [preference, language, setPreference, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}

