import type { RequestDetail } from './types.js';

const MASK = '••••';

/** Shell-quotes one argument for POSIX shells. */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

/** Replaces masked credentials with the provider's real key so the command is runnable. */
function resolveHeaders(
  headers: Record<string, string>,
  apiKey: string,
): { headers: Array<[string, string]>; includesSecret: boolean } {
  let includesSecret = false;
  const resolved = Object.entries(headers).map(([name, value]): [string, string] => {
    if (!apiKey || !value.includes(MASK)) return [name, value];

    switch (name.toLowerCase()) {
      case 'authorization':
        includesSecret = true;
        return [name, /^bearer\s+/i.test(value) ? `Bearer ${apiKey}` : apiKey];
      case 'x-api-key':
        includesSecret = true;
        return [name, apiKey];
      default:
        return [name, value];
    }
  });
  return { headers: resolved, includesSecret };
}

export interface CurlCommand {
  command: string;
  includesSecret: boolean;
}

/**
 * Builds a runnable cURL command for one recorded request. Stored headers keep
 * credentials masked, so the provider's current key is substituted back in here:
 * the copied command then sends the same headers and body as the original request.
 */
export function buildCurlCommand(request: RequestDetail, apiKey: string): CurlCommand {
  const { headers, includesSecret } = resolveHeaders(request.headers ?? {}, apiKey);
  const lines = [`curl -X ${request.method} ${shellQuote(request.url)}`];
  for (const [name, value] of headers) {
    lines.push(`  -H ${shellQuote(`${name}: ${value}`)}`);
  }

  const body =
    request.rawBody ?? (request.body !== undefined ? JSON.stringify(request.body) : undefined);
  if (body !== undefined) lines.push(`  --data-raw ${shellQuote(body)}`);

  return { command: lines.join(' \\\n'), includesSecret };
}
