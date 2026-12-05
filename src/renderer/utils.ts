import type {
  DeepProbeResult,
  LimitSource,
  ModelCapabilities,
  ModelCatalogRef,
  ModelReasoning,
  ProviderKind,
  TestRecord,
} from './types';
import { currentLocale, translateCurrent } from './i18n';
import type { MessageKey } from './messages';

export const HISTORY_PAGE_SIZE = 20;

export function defaultTestPrompt(): string {
  return translateCurrent('models.defaultPrompt');
}

export const PRESETS: Array<{ labelKey: MessageKey; kind: ProviderKind; baseUrl: string }> = [
  {
    labelKey: 'preset.openaiChat',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
  },
  {
    labelKey: 'preset.openaiResponses',
    kind: 'openai-responses',
    baseUrl: 'https://api.openai.com/v1',
  },
  { labelKey: 'preset.anthropic', kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1' },
  { labelKey: 'preset.deepseek', kind: 'openai', baseUrl: 'https://api.deepseek.com/v1' },
  {
    labelKey: 'preset.alibaba',
    kind: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  },
  { labelKey: 'preset.zhipu', kind: 'openai', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { labelKey: 'preset.moonshot', kind: 'openai', baseUrl: 'https://api.moonshot.cn/v1' },
  { labelKey: 'preset.siliconflow', kind: 'openai', baseUrl: 'https://api.siliconflow.cn/v1' },
  { labelKey: 'preset.ollama', kind: 'openai', baseUrl: 'http://localhost:11434/v1' },
];

export function formatTime(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(currentLocale(), { hour12: false });
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  const today = new Date().toDateString() === date.toDateString();
  return today
    ? date.toLocaleTimeString(currentLocale(), {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      })
    : date.toLocaleDateString(currentLocale(), { month: '2-digit', day: '2-digit' });
}

export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return translateCurrent('utils.justNow');
  if (diff < 3_600_000) {
    return translateCurrent('utils.minutesAgo', { count: Math.floor(diff / 60_000) });
  }
  if (diff < 86_400_000) {
    return translateCurrent('utils.hoursAgo', { count: Math.floor(diff / 3_600_000) });
  }
  return new Date(iso).toLocaleDateString(currentLocale());
}

export function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function shellQuote(value: string): string {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

export function buildCurl(record: TestRecord): string | null {
  const request = record.request;
  if (!request) return null;

  const lines = [`curl -X ${request.method} ${shellQuote(request.url)}`];
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    lines.push(`  -H ${shellQuote(`${name}: ${value}`)}`);
  }

  const body =
    request.rawBody ?? (request.body !== undefined ? JSON.stringify(request.body) : undefined);
  if (body !== undefined) lines.push(`  --data-raw ${shellQuote(body)}`);

  return lines.join(' \\\n');
}

export function requestTypeLabel(record: TestRecord): string {
  switch (record.type) {
    case 'model-list':
      return translateCurrent('requestType.modelList');
    case 'embedding':
      return translateCurrent('requestType.embedding');
    case 'rerank':
      return translateCurrent('requestType.rerank');
    case 'probe':
      return translateCurrent('requestType.probe');
    default:
      return translateCurrent('requestType.chat');
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    area.remove();
    return copied;
  }
}

export function formatTokens(value: number | null): string {
  if (value === null) return translateCurrent('utils.tokens.unknown');
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return translateCurrent('utils.tokens.millions', {
      value: Number.isInteger(millions) ? millions : millions.toFixed(1),
    });
  }
  if (value >= 1_000) {
    return translateCurrent('utils.tokens.thousands', { value: Math.round(value / 1_000) });
  }
  return translateCurrent('utils.tokens.plain', { value });
}

export function providerKindLabel(kind: ProviderKind): string {
  if (kind === 'anthropic') return translateCurrent('utils.providerKind.anthropic');
  if (kind === 'openai-responses') return translateCurrent('utils.providerKind.responses');
  return translateCurrent('utils.providerKind.openai');
}

export function limitSourceLabel(source: LimitSource): string {
  if (source === 'metadata') return translateCurrent('utils.limitSource.metadata');
  if (source === 'catalog') return translateCurrent('utils.limitSource.catalog');
  if (source === 'inferred') return translateCurrent('utils.limitSource.inferred');
  return translateCurrent('utils.limitSource.unknown');
}

export function capabilitySourceLabel(source: ModelCapabilities['source']): string {
  if (source === 'metadata') return translateCurrent('utils.capabilitySource.metadata');
  if (source === 'catalog') return translateCurrent('utils.capabilitySource.catalog');
  return translateCurrent('utils.capabilitySource.inferred');
}

export function catalogMatchLabel(matchKind: ModelCatalogRef['matchKind']): string {
  if (matchKind === 'canonical') return translateCurrent('utils.catalogMatch.canonical');
  if (matchKind === 'alias') return translateCurrent('utils.catalogMatch.alias');
  return translateCurrent('utils.catalogMatch.pattern');
}

export function probeStatus(probe: DeepProbeResult): { label: string; className: string } {
  if (probe.skipped) return { label: translateCurrent('utils.probe.skipped'), className: 'muted' };
  if (probe.supported === true) {
    return { label: translateCurrent('utils.probe.supported'), className: 'ok' };
  }
  if (probe.supported === false) {
    return { label: translateCurrent('utils.probe.unsupported'), className: 'fail' };
  }
  return { label: translateCurrent('utils.probe.undetermined'), className: 'warn' };
}

export function reasoningLabel(reasoning: ModelReasoning): string {
  if (reasoning.kind === 'toggle') return translateCurrent('utils.reasoning.toggle');
  if (reasoning.kind === 'budget') return translateCurrent('utils.reasoning.budget');
  if (reasoning.kind === 'always') return translateCurrent('utils.reasoning.always');
  if (reasoning.kind === 'none') return translateCurrent('utils.reasoning.none');
  if (reasoning.kind === 'unknown') return translateCurrent('utils.reasoning.unknown');
  if (reasoning.levels.length === 0) return translateCurrent('utils.reasoning.levelsMissing');
  return '';
}
