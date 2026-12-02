import { HttpError } from './errors.js';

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
    throw new HttpError(400, `Base URL 不是合法的地址：${value || '(空)'}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, `Base URL 只支持 http/https，收到：${url.protocol}`);
  }
  if (!url.hostname) {
    throw new HttpError(400, 'Base URL 缺少主机名');
  }
  return url.toString().replace(/\/+$/, '');
}

export function requireText(value: unknown, field: string, maxLength = 500): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `缺少必填字段：${field}`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpError(400, `${field} 过长（上限 ${maxLength} 字符）`);
  }
  return trimmed;
}
