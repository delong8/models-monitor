import { HttpError } from './errors.js';
import { t } from './i18n.js';

/** Keeps enough of the key to recognise it, never enough to use it. */
export function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

/** Validates and normalises a base URL: http(s) only, no trailing slash. */
export function normalizeBaseUrl(raw: string): string {
  const value = raw.trim();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(
      400,
      t('error.baseUrlInvalid', { value: value || t('llm.emptyResponse') }),
    );
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, t('error.baseUrlProtocol', { protocol: url.protocol }));
  }
  if (!url.hostname) {
    throw new HttpError(400, t('error.baseUrlHost'));
  }
  return url.toString().replace(/\/+$/, '');
}

export function requireText(value: unknown, field: string, maxLength = 500): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, t('error.required', { field }));
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpError(400, t('error.tooLong', { field, max: maxLength }));
  }
  return trimmed;
}
