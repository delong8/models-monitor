import { getCurrentLanguage, translateCurrent } from './i18n';

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept-Language', getCurrentLanguage());
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, { ...options, headers });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response.
  }

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error?: unknown }).error)
        : translateCurrent('api.requestFailed', { status: response.status });
    throw new Error(message);
  }

  return (data ?? {}) as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
