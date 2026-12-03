import type {
  DeepProbeResult,
  LimitSource,
  ModelCapabilities,
  ModelCatalogRef,
  ModelReasoning,
  ProviderKind,
  TestRecord,
} from './types';

export const DEFAULT_PROMPT = '连通性测试：请只回复 OK。';
export const HISTORY_PAGE_SIZE = 20;

export const PRESETS: Array<{ label: string; kind: ProviderKind; baseUrl: string }> = [
  {
    label: 'OpenAI · Chat Completions',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
  },
  { label: 'OpenAI · Responses', kind: 'openai-responses', baseUrl: 'https://api.openai.com/v1' },
  { label: 'Anthropic', kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1' },
  { label: 'DeepSeek', kind: 'openai', baseUrl: 'https://api.deepseek.com/v1' },
  {
    label: '阿里云百炼',
    kind: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  },
  { label: '智谱 GLM', kind: 'openai', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { label: 'Moonshot', kind: 'openai', baseUrl: 'https://api.moonshot.cn/v1' },
  { label: 'SiliconFlow', kind: 'openai', baseUrl: 'https://api.siliconflow.cn/v1' },
  { label: 'Ollama 本地', kind: 'openai', baseUrl: 'http://localhost:11434/v1' },
];

export function formatTime(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  const today = new Date().toDateString() === date.toDateString();
  return today
    ? date.toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return new Date(iso).toLocaleDateString('zh-CN');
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
      return '模型发现';
    case 'embedding':
      return '向量测试';
    case 'rerank':
      return '重排测试';
    case 'probe':
      return '能力探测';
    default:
      return '对话';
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
  if (value === null) return '未知';
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M tokens`;
  }
  if (value >= 1_000) return `${Math.round(value / 1_000)}K tokens`;
  return `${value} tokens`;
}

export function providerKindLabel(kind: ProviderKind): string {
  if (kind === 'anthropic') return 'Anthropic';
  if (kind === 'openai-responses') return 'OpenAI Responses';
  return 'OpenAI 兼容';
}

export function limitSourceLabel(source: LimitSource): string {
  if (source === 'metadata') return '上游元数据';
  if (source === 'catalog') return '内置目录';
  if (source === 'inferred') return '推断参考值';
  return '未知';
}

export function capabilitySourceLabel(source: ModelCapabilities['source']): string {
  if (source === 'metadata') return '上游元数据';
  if (source === 'catalog') return '内置能力目录';
  return '模型名称推断';
}

export function catalogMatchLabel(matchKind: ModelCatalogRef['matchKind']): string {
  if (matchKind === 'canonical') return '标准名称';
  if (matchKind === 'alias') return '别名';
  return '名称模式';
}

export function probeStatus(probe: DeepProbeResult): { label: string; className: string } {
  if (probe.skipped) return { label: '跳过', className: 'muted' };
  if (probe.supported === true) return { label: '支持', className: 'ok' };
  if (probe.supported === false) return { label: '不支持', className: 'fail' };
  return { label: '未确定', className: 'warn' };
}

export function reasoningLabel(reasoning: ModelReasoning): string {
  if (reasoning.kind === 'toggle') return '支持（开关）';
  if (reasoning.kind === 'budget') return '支持（思考预算）';
  if (reasoning.kind === 'always') return '固定推理（不可调）';
  if (reasoning.kind === 'none') return '不支持 / 不适用';
  if (reasoning.kind === 'unknown') return '未知';
  if (reasoning.levels.length === 0) return '支持（级别未提供）';
  return '';
}
