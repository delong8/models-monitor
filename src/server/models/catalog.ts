import type { ModelCategory, ReasoningKind } from './identify.js';

/**
 * Built-in capability catalog.
 *
 * The catalog maps a canonical model name (and a few well-known aliases) to the
 * capability range and configuration knobs of that model family. It is used as
 * the middle layer between upstream `/models` metadata and the purely
 * name-based heuristics in `identify.ts`:
 *
 *   upstream metadata  >  built-in catalog  >  model-name rules
 *
 * Values are curated reference specs. Providers and gateways may override them
 * (context limits, reasoning knobs, JSON mode); the UI labels catalog-derived
 * values as 「内置目录」 and metadata-derived values as 「上游元数据」.
 */

export interface CatalogThinking {
  supported: boolean;
  kind: ReasoningKind;
  levels: string[];
  parameter: string | null;
}

export interface CatalogLimits {
  maxInputTokens: number | null;
  maxOutputTokens: number | null;
  contextWindow: number | null;
}

export interface ModelCatalogEntry {
  /** Canonical model name, e.g. `gpt-4o`. */
  id: string;
  vendor: string;
  /** Model family used for grouping in the UI. */
  family: string;
  category: ModelCategory;
  /** Provider-specific IDs that resolve to this entry. */
  aliases: string[];
  /** Extra regex sources matched against the normalized ID (case-insensitive). */
  patterns: string[];
  chat: boolean;
  /** Native JSON mode / structured output (`response_format`). null = unknown. */
  json: boolean | null;
  tools: boolean;
  vision: boolean;
  audio: boolean;
  video: boolean;
  stream: boolean;
  thinking: CatalogThinking;
  limits: CatalogLimits;
  /** Configuration notes shown in the identification panel. */
  config: string[];
}

export type CatalogMatchKind = 'canonical' | 'alias' | 'pattern';

export interface CatalogMatch {
  entry: ModelCatalogEntry;
  /** Normalized ID that was used for the lookup. */
  matchedName: string;
  matchKind: CatalogMatchKind;
}

const NO_THINKING: CatalogThinking = {
  supported: false,
  kind: 'none',
  levels: [],
  parameter: null,
};

const ALWAYS_THINKING: CatalogThinking = {
  supported: true,
  kind: 'always',
  levels: [],
  parameter: null,
};

function levels(list: string[], parameter = 'reasoning_effort'): CatalogThinking {
  return { supported: true, kind: 'levels', levels: list, parameter };
}

function toggle(parameter = 'enable_thinking'): CatalogThinking {
  return { supported: true, kind: 'toggle', levels: [], parameter };
}

function budget(parameter = 'thinking'): CatalogThinking {
  return { supported: true, kind: 'budget', levels: [], parameter };
}

function limits(
  maxInputTokens: number | null,
  maxOutputTokens: number | null,
  contextWindow: number | null = maxInputTokens,
): CatalogLimits {
  return { maxInputTokens, maxOutputTokens, contextWindow };
}

interface ModelSeed {
  id: string;
  vendor: string;
  family?: string;
  category?: ModelCategory;
  aliases?: string[];
  patterns?: string[];
  json?: boolean | null;
  tools?: boolean;
  vision?: boolean;
  audio?: boolean;
  video?: boolean;
  stream?: boolean;
  thinking?: CatalogThinking;
  limits: CatalogLimits;
  config?: string[];
}

function model(seed: ModelSeed): ModelCatalogEntry {
  const category = seed.category ?? 'chat';
  const chat = category === 'chat' || category === 'reasoning';
  return {
    id: seed.id,
    vendor: seed.vendor,
    family: seed.family ?? seed.id,
    category,
    aliases: seed.aliases ?? [],
    patterns: seed.patterns ?? [],
    chat,
    json: seed.json ?? (chat ? true : false),
    tools: seed.tools ?? chat,
    vision: seed.vision ?? false,
    audio: seed.audio ?? category === 'audio',
    video: seed.video ?? false,
    stream: seed.stream ?? chat,
    thinking: seed.thinking ?? NO_THINKING,
    limits: seed.limits,
    config: seed.config ?? [],
  };
}

const NO_SAMPLING = '推理模型通常不接受 temperature / top_p 等采样参数';

const ENTRIES: ModelCatalogEntry[] = [
  // ---------- OpenAI ----------
  model({
    id: 'gpt-5',
    vendor: 'OpenAI',
    family: 'gpt-5',
    vision: true,
    thinking: levels(['minimal', 'low', 'medium', 'high']),
    limits: limits(400_000, 128_000),
    config: [NO_SAMPLING, 'reasoning_effort 控制思考强度', '支持 response_format / json_schema'],
  }),
  model({
    id: 'gpt-5-mini',
    vendor: 'OpenAI',
    family: 'gpt-5',
    vision: true,
    thinking: levels(['minimal', 'low', 'medium', 'high']),
    limits: limits(400_000, 128_000),
    config: [NO_SAMPLING, 'reasoning_effort 控制思考强度'],
  }),
  model({
    id: 'gpt-5-nano',
    vendor: 'OpenAI',
    family: 'gpt-5',
    vision: true,
    thinking: levels(['minimal', 'low', 'medium', 'high']),
    limits: limits(400_000, 128_000),
  }),
  model({
    id: 'gpt-4.1',
    vendor: 'OpenAI',
    family: 'gpt-4.1',
    vision: true,
    limits: limits(1_047_576, 32_768),
    config: ['支持 response_format / json_schema', '支持并行工具调用'],
  }),
  model({
    id: 'gpt-4.1-mini',
    vendor: 'OpenAI',
    family: 'gpt-4.1',
    vision: true,
    limits: limits(1_047_576, 32_768),
  }),
  model({
    id: 'gpt-4.1-nano',
    vendor: 'OpenAI',
    family: 'gpt-4.1',
    vision: true,
    limits: limits(1_047_576, 32_768),
  }),
  model({
    id: 'gpt-4o',
    vendor: 'OpenAI',
    family: 'gpt-4o',
    vision: true,
    thinking: { supported: false, kind: 'none', levels: [], parameter: null },
    patterns: ['^gpt-4o(?!-mini)'],
    limits: limits(128_000, 16_384),
    config: ['支持 response_format（json_object / json_schema）'],
  }),
  model({
    id: 'gpt-4o-mini',
    vendor: 'OpenAI',
    family: 'gpt-4o',
    vision: true,
    limits: limits(128_000, 16_384),
  }),
  model({
    id: 'gpt-4-turbo',
    vendor: 'OpenAI',
    family: 'gpt-4',
    aliases: ['gpt-4-turbo-preview'],
    vision: true,
    limits: limits(128_000, 4_096),
  }),
  model({
    id: 'gpt-3.5-turbo',
    vendor: 'OpenAI',
    family: 'gpt-3.5',
    vision: false,
    limits: limits(16_385, 4_096),
  }),
  model({
    id: 'o1',
    category: 'reasoning',
    vendor: 'OpenAI',
    family: 'o-series',
    vision: true,
    thinking: levels(['low', 'medium', 'high']),
    limits: limits(200_000, 100_000),
    config: [NO_SAMPLING, '思考强度通过 reasoning_effort 控制'],
  }),
  model({
    id: 'o1-mini',
    category: 'reasoning',
    vendor: 'OpenAI',
    family: 'o-series',
    thinking: ALWAYS_THINKING,
    limits: limits(128_000, 65_536),
    config: [NO_SAMPLING, '固定推理，不提供 reasoning_effort'],
  }),
  model({
    id: 'o3',
    category: 'reasoning',
    vendor: 'OpenAI',
    family: 'o-series',
    vision: true,
    thinking: levels(['low', 'medium', 'high']),
    limits: limits(200_000, 100_000),
    config: [NO_SAMPLING],
  }),
  model({
    id: 'o3-mini',
    category: 'reasoning',
    vendor: 'OpenAI',
    family: 'o-series',
    thinking: levels(['low', 'medium', 'high']),
    limits: limits(200_000, 100_000),
    config: [NO_SAMPLING],
  }),
  model({
    id: 'o4-mini',
    category: 'reasoning',
    vendor: 'OpenAI',
    family: 'o-series',
    vision: true,
    thinking: levels(['low', 'medium', 'high']),
    limits: limits(200_000, 100_000),
    config: [NO_SAMPLING],
  }),

  // ---------- Anthropic ----------
  model({
    id: 'claude-opus-4-5',
    vendor: 'Anthropic',
    family: 'claude-4',
    aliases: ['claude-opus-4.5'],
    vision: true,
    json: false,
    thinking: budget('thinking'),
    limits: limits(200_000, 64_000),
    config: [
      '思考通过 thinking.budget_tokens 控制，需设置 max_tokens 大于预算',
      'Messages API 无 response_format，JSON 需用工具调用或提示词约束',
    ],
  }),
  model({
    id: 'claude-sonnet-4-5',
    vendor: 'Anthropic',
    family: 'claude-4',
    vision: true,
    json: false,
    thinking: budget('thinking'),
    limits: limits(200_000, 64_000),
    config: ['思考通过 thinking.budget_tokens 控制', '无原生 JSON 模式'],
  }),
  model({
    id: 'claude-haiku-4-5',
    vendor: 'Anthropic',
    family: 'claude-4',
    vision: true,
    json: false,
    thinking: budget('thinking'),
    limits: limits(200_000, 64_000),
    config: ['思考通过 thinking.budget_tokens 控制', '无原生 JSON 模式'],
  }),
  model({
    id: 'claude-opus-4-1',
    vendor: 'Anthropic',
    family: 'claude-4',
    vision: true,
    json: false,
    thinking: budget('thinking'),
    limits: limits(200_000, 32_000),
    config: ['无原生 JSON 模式'],
  }),
  model({
    id: 'claude-sonnet-4',
    vendor: 'Anthropic',
    family: 'claude-4',
    vision: true,
    json: false,
    thinking: budget('thinking'),
    limits: limits(200_000, 64_000),
    config: ['无原生 JSON 模式'],
  }),
  model({
    id: 'claude-3-7-sonnet',
    vendor: 'Anthropic',
    family: 'claude-3',
    vision: true,
    json: false,
    thinking: budget('thinking'),
    limits: limits(200_000, 64_000),
    config: ['无原生 JSON 模式'],
  }),
  model({
    id: 'claude-3-5-sonnet',
    vendor: 'Anthropic',
    family: 'claude-3',
    vision: true,
    json: false,
    limits: limits(200_000, 8_192),
  }),
  model({
    id: 'claude-3-5-haiku',
    vendor: 'Anthropic',
    family: 'claude-3',
    vision: true,
    json: false,
    limits: limits(200_000, 8_192),
  }),
  model({
    id: 'claude-3-opus',
    vendor: 'Anthropic',
    family: 'claude-3',
    vision: true,
    json: false,
    limits: limits(200_000, 4_096),
  }),
  model({
    id: 'claude-3-haiku',
    vendor: 'Anthropic',
    family: 'claude-3',
    vision: true,
    json: false,
    limits: limits(200_000, 4_096),
  }),

  // ---------- Google Gemini ----------
  model({
    id: 'gemini-3-pro',
    vendor: 'Google',
    family: 'gemini-3',
    vision: true,
    thinking: levels(['low', 'high'], 'thinking_level'),
    limits: limits(1_048_576, 65_536),
    config: ['thinking_level 控制思考等级', '支持 response_format / JSON'],
  }),
  model({
    id: 'gemini-2.5-pro',
    vendor: 'Google',
    family: 'gemini-2.5',
    vision: true,
    thinking: budget('thinking_budget'),
    limits: limits(1_048_576, 65_536),
    config: ['thinking_budget 控制思考预算'],
  }),
  model({
    id: 'gemini-2.5-flash',
    vendor: 'Google',
    family: 'gemini-2.5',
    vision: true,
    thinking: budget('thinking_budget'),
    limits: limits(1_048_576, 65_536),
  }),
  model({
    id: 'gemini-2.5-flash-lite',
    vendor: 'Google',
    family: 'gemini-2.5',
    vision: true,
    thinking: budget('thinking_budget'),
    limits: limits(1_048_576, 65_536),
  }),
  model({
    id: 'gemini-2.0-flash',
    vendor: 'Google',
    family: 'gemini-2.0',
    vision: true,
    limits: limits(1_048_576, 8_192),
  }),
  model({
    id: 'gemini-2.0-flash-lite',
    vendor: 'Google',
    family: 'gemini-2.0',
    vision: true,
    limits: limits(1_048_576, 8_192),
  }),

  // ---------- DeepSeek ----------
  model({
    id: 'deepseek-chat',
    vendor: 'DeepSeek',
    family: 'deepseek-v3',
    aliases: ['deepseek-v3', 'deepseek-v3.1', 'deepseek-v3.2'],
    patterns: ['^deepseek-(chat|v3(\\.[0-9]+)?)$'],
    limits: limits(131_072, 8_192),
    config: ['支持 response_format: json_object'],
  }),
  model({
    id: 'deepseek-reasoner',
    category: 'reasoning',
    vendor: 'DeepSeek',
    family: 'deepseek-r1',
    aliases: ['deepseek-r1'],
    patterns: ['^deepseek-(reasoner|r1)$'],
    thinking: ALWAYS_THINKING,
    limits: limits(131_072, 65_536),
    config: ['固定推理，不提供 reasoning_effort', '支持 JSON 输出但推荐通过提示词约束'],
  }),

  // ---------- Alibaba Qwen ----------
  model({
    id: 'qwen3-max',
    vendor: '阿里云',
    family: 'qwen3',
    thinking: toggle(),
    limits: limits(262_144, 32_768),
    config: ['enable_thinking 控制是否思考'],
  }),
  model({
    id: 'qwen3-235b-a22b',
    vendor: '阿里云',
    family: 'qwen3',
    patterns: ['^qwen3-235b'],
    thinking: toggle(),
    limits: limits(131_072, 16_384),
  }),
  model({
    id: 'qwen-plus',
    vendor: '阿里云',
    family: 'qwen',
    thinking: toggle(),
    limits: limits(131_072, 8_192),
  }),
  model({
    id: 'qwen-max',
    vendor: '阿里云',
    family: 'qwen',
    limits: limits(32_768, 8_192),
  }),
  model({
    id: 'qwen2.5-72b-instruct',
    vendor: '阿里云',
    family: 'qwen2.5',
    patterns: ['^qwen2\\.5-72b'],
    limits: limits(131_072, 8_192),
  }),
  model({
    id: 'qwen-vl-max',
    vendor: '阿里云',
    family: 'qwen-vl',
    vision: true,
    limits: limits(131_072, 8_192),
  }),
  model({
    id: 'qwen2.5-vl-72b-instruct',
    vendor: '阿里云',
    family: 'qwen-vl',
    vision: true,
    limits: limits(131_072, 8_192),
  }),

  // ---------- Moonshot Kimi ----------
  model({
    id: 'kimi-k2-instruct',
    vendor: 'Moonshot',
    family: 'kimi-k2',
    aliases: ['kimi-k2'],
    limits: limits(262_144, 16_384),
    config: ['支持 JSON 输出'],
  }),
  model({
    id: 'kimi-k2-thinking',
    category: 'reasoning',
    vendor: 'Moonshot',
    family: 'kimi-k2',
    aliases: ['kimi-k2-thinking-preview'],
    thinking: ALWAYS_THINKING,
    limits: limits(262_144, 32_768),
  }),
  model({
    id: 'moonshot-v1-128k',
    vendor: 'Moonshot',
    family: 'moonshot-v1',
    limits: limits(131_072, 4_096),
  }),
  model({
    id: 'moonshot-v1-32k',
    vendor: 'Moonshot',
    family: 'moonshot-v1',
    limits: limits(32_768, 4_096),
  }),

  // ---------- Zhipu GLM ----------
  model({
    id: 'glm-4.6',
    vendor: '智谱',
    family: 'glm-4',
    thinking: toggle(),
    limits: limits(204_800, 131_072),
    config: ['enable_thinking 控制是否思考'],
  }),
  model({
    id: 'glm-4.5',
    vendor: '智谱',
    family: 'glm-4',
    thinking: toggle(),
    limits: limits(131_072, 98_304),
  }),
  model({
    id: 'glm-4.5-air',
    vendor: '智谱',
    family: 'glm-4',
    thinking: toggle(),
    limits: limits(131_072, 98_304),
  }),
  model({
    id: 'glm-4v-plus',
    vendor: '智谱',
    family: 'glm-4v',
    vision: true,
    limits: limits(8_192, 1_024),
  }),

  // ---------- xAI ----------
  model({
    id: 'grok-4',
    vendor: 'xAI',
    family: 'grok-4',
    vision: true,
    thinking: levels(['low', 'high']),
    limits: limits(256_000, 64_000),
    config: ['reasoning_effort 控制思考强度'],
  }),
  model({
    id: 'grok-3',
    vendor: 'xAI',
    family: 'grok-3',
    thinking: levels(['low', 'high']),
    limits: limits(131_072, 131_072),
  }),
  model({
    id: 'grok-3-mini',
    vendor: 'xAI',
    family: 'grok-3',
    thinking: levels(['low', 'high']),
    limits: limits(131_072, 131_072),
  }),
  model({
    id: 'grok-2-vision',
    vendor: 'xAI',
    family: 'grok-2',
    vision: true,
    limits: limits(32_768, 32_768),
  }),

  // ---------- Meta Llama ----------
  model({
    id: 'llama-4-maverick',
    vendor: 'Meta',
    family: 'llama-4',
    aliases: ['llama-4-maverick-17b-128e-instruct', 'llama-4-maverick-instruct'],
    patterns: ['^llama-?4-maverick'],
    vision: true,
    limits: limits(1_048_576, 32_768),
  }),
  model({
    id: 'llama-4-scout',
    vendor: 'Meta',
    family: 'llama-4',
    aliases: ['llama-4-scout-17b-16e-instruct', 'llama-4-scout-instruct'],
    patterns: ['^llama-?4-scout'],
    vision: true,
    limits: limits(10_485_760, 32_768),
  }),
  model({
    id: 'llama-3.3-70b-instruct',
    vendor: 'Meta',
    family: 'llama-3.3',
    patterns: ['^llama-?3\\.3-70b'],
    limits: limits(131_072, 8_192),
  }),

  // ---------- Mistral ----------
  model({
    id: 'mistral-large-latest',
    vendor: 'Mistral AI',
    family: 'mistral-large',
    aliases: ['mistral-large-2411', 'mistral-large-2'],
    limits: limits(131_072, 8_192),
  }),
  model({
    id: 'pixtral-large-latest',
    vendor: 'Mistral AI',
    family: 'pixtral',
    aliases: ['pixtral-large-2411'],
    vision: true,
    limits: limits(131_072, 8_192),
  }),
  model({
    id: 'codestral-latest',
    vendor: 'Mistral AI',
    family: 'codestral',
    aliases: ['codestral-2501'],
    limits: limits(262_144, 32_768),
  }),
  model({
    id: 'ministral-8b-latest',
    vendor: 'Mistral AI',
    family: 'ministral',
    aliases: ['ministral-8b-2410'],
    limits: limits(131_072, 8_192),
  }),

  // ---------- Embedding / rerank ----------
  model({
    id: 'text-embedding-3-large',
    vendor: 'OpenAI',
    category: 'embedding',
    limits: limits(8_191, null, 8_191),
    config: ['dimensions 可选，默认 3072'],
  }),
  model({
    id: 'text-embedding-3-small',
    vendor: 'OpenAI',
    category: 'embedding',
    limits: limits(8_191, null, 8_191),
    config: ['dimensions 可选，默认 1536'],
  }),
  model({
    id: 'text-embedding-ada-002',
    vendor: 'OpenAI',
    category: 'embedding',
    limits: limits(8_191, null, 8_191),
  }),
  model({
    id: 'bge-m3',
    vendor: 'BAAI',
    category: 'embedding',
    patterns: ['^bge-m3'],
    limits: limits(8_192, null, 8_192),
    config: ['输出 1024 维向量'],
  }),
  model({
    id: 'bge-reranker-v2-m3',
    vendor: 'BAAI',
    category: 'rerank',
    patterns: ['^bge-reranker-v2'],
    limits: limits(8_192, null, 8_192),
  }),
  model({
    id: 'jina-reranker-v2-base-multilingual',
    vendor: 'Jina AI',
    category: 'rerank',
    limits: limits(8_192, null, 8_192),
  }),
  model({
    id: 'voyage-3',
    vendor: 'Voyage AI',
    category: 'embedding',
    limits: limits(32_000, null, 32_000),
    config: ['输出 1024 维向量'],
  }),

  // ---------- Image / audio ----------
  model({
    id: 'dall-e-3',
    vendor: 'OpenAI',
    category: 'image',
    limits: limits(null, null, null),
  }),
  model({
    id: 'gpt-image-1',
    vendor: 'OpenAI',
    category: 'image',
    limits: limits(null, null, null),
  }),
  model({
    id: 'flux-1.1-pro',
    vendor: 'Black Forest Labs',
    category: 'image',
    limits: limits(null, null, null),
  }),
  model({
    id: 'whisper-1',
    vendor: 'OpenAI',
    category: 'audio',
    limits: limits(null, null, null),
  }),
  model({
    id: 'tts-1',
    vendor: 'OpenAI',
    category: 'audio',
    limits: limits(null, null, null),
  }),
];

const VERSION_SUFFIX = /-(20\d{2})-?(0[1-9]|1[0-2])-?(0[1-9]|[12]\d|3[01])$/;

/**
 * Normalize a provider model ID for catalog lookup:
 * strip vendor/namespace prefixes, Ollama-style tags, `:free` suffixes,
 * `-latest` and date snapshots such as `-2025-08-07` or `-20250807`.
 */
export function normalizeModelName(raw: string): string {
  let name = String(raw ?? '').trim().toLowerCase();
  if (!name) return '';
  if (name.includes('/')) name = name.slice(name.lastIndexOf('/') + 1);
  name = name.split(':')[0] ?? name;
  name = name.split('@')[0] ?? name;
  name = name.replace(/-latest$/, '');
  name = name.replace(VERSION_SUFFIX, '');
  return name;
}

const BY_NAME = new Map<string, { entry: ModelCatalogEntry; kind: CatalogMatchKind }>();
const PATTERNS: Array<{ entry: ModelCatalogEntry; regex: RegExp }> = [];

for (const entry of ENTRIES) {
  BY_NAME.set(entry.id, { entry, kind: 'canonical' });
  for (const alias of entry.aliases) {
    if (!BY_NAME.has(alias)) BY_NAME.set(alias, { entry, kind: 'alias' });
  }
  for (const source of entry.patterns) {
    PATTERNS.push({ entry, regex: new RegExp(source, 'i') });
  }
}

/** Resolve a model ID to its canonical catalog entry, if one exists. */
export function lookupModelCatalog(raw: string): CatalogMatch | null {
  const matchedName = normalizeModelName(raw);
  if (!matchedName) return null;

  const exact = BY_NAME.get(matchedName);
  if (exact) return { entry: exact.entry, matchedName, matchKind: exact.kind };

  for (const { entry, regex } of PATTERNS) {
    if (regex.test(matchedName)) return { entry, matchedName, matchKind: 'pattern' };
  }
  return null;
}

/** Every built-in catalog entry, in display order. */
export function listModelCatalog(): ModelCatalogEntry[] {
  return ENTRIES;
}
