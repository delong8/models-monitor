import type { ProviderKind } from '../types.js';
import { localize, t } from '../i18n.js';
import { lookupModelCatalog, type ModelCatalogEntry } from './catalog.js';

export type ModelCategory =
  | 'chat'
  | 'reasoning'
  | 'embedding'
  | 'rerank'
  | 'image'
  | 'audio'
  | 'unknown';

export type LimitSource = 'metadata' | 'catalog' | 'inferred' | 'unknown';

export interface ModelParam {
  name: string;
  note: string;
}

export interface ModelCapabilities {
  /** Whether the model can be used for chat completions. */
  chat: boolean;
  text: boolean;
  image: boolean;
  audio: boolean;
  video: boolean;
  /** Native JSON mode / structured output (`response_format`). null = unknown. */
  json: boolean | null;
  source: 'metadata' | 'catalog' | 'inferred';
}

export interface ModelLimits {
  maxInputTokens: number | null;
  maxOutputTokens: number | null;
  contextWindow: number | null;
  sources: {
    maxInput: LimitSource;
    maxOutput: LimitSource;
    context: LimitSource;
  };
}

export type ReasoningKind = 'levels' | 'toggle' | 'budget' | 'always' | 'none' | 'unknown';

export interface ModelReasoning {
  supported: boolean;
  kind: ReasoningKind;
  levels: string[];
  parameter: string | null;
  source: LimitSource;
}

/** The built-in catalog entry a model ID resolved to, if any. */
export interface ModelCatalogRef {
  id: string;
  vendor: string;
  family: string;
  matchedName: string;
  matchKind: 'canonical' | 'alias' | 'pattern';
}

export interface ModelProfile {
  category: ModelCategory;
  categoryLabel: string;
  interfacePath: string;
  contentTypes: string[];
  optionalParams: ModelParam[];
  capabilities: ModelCapabilities;
  limits: ModelLimits;
  reasoning: ModelReasoning;
  responseFields: string[];
  metadataProvided: boolean;
  catalog: ModelCatalogRef | null;
  /** Configuration suggestions from the built-in catalog entry. */
  configNotes: string[];
  notes: string[];
}

export interface ModelInfo {
  providerName: string;
  model: string;
  kind: ProviderKind;
  baseUrl: string;
  metadata: Record<string, unknown> | null;
  modelsCount: number;
  listOk: boolean;
  listError: string | null;
  profile: ModelProfile;
}

const CATEGORY_KEYS = {
  chat: 'identify.category.chat',
  reasoning: 'identify.category.reasoning',
  embedding: 'identify.category.embedding',
  rerank: 'identify.category.rerank',
  image: 'identify.category.image',
  audio: 'identify.category.audio',
  unknown: 'identify.category.unknown',
} as const satisfies Record<ModelCategory, string>;

function categoryLabel(category: ModelCategory): string {
  return t(CATEGORY_KEYS[category]);
}

const INPUT_KEYS = [
  'max_input_tokens',
  'input_token_limit',
  'context_length',
  'context_window',
  'max_context_length',
];

const CONTEXT_KEYS = [
  'context_length',
  'context_window',
  'max_context_length',
  'context',
  'max_tokens',
];

const OUTPUT_KEYS = ['max_output_tokens', 'max_completion_tokens', 'output_token_limit'];

/**
 * Approximate specs for common model families. Used only when the provider's
 * /models metadata does not expose token limits; the UI labels these as inferred.
 */
const MODEL_KNOWLEDGE: Array<{ test: RegExp; input: number; output?: number }> = [
  { test: /gpt-5/i, input: 400_000, output: 128_000 },
  { test: /gpt-4\.1/i, input: 1_047_576, output: 32_768 },
  { test: /gpt-4o/i, input: 128_000, output: 16_384 },
  { test: /gpt-4-turbo/i, input: 128_000, output: 4_096 },
  { test: /gpt-3\.5/i, input: 16_385, output: 4_096 },
  { test: /gpt-4/i, input: 8_192, output: 8_192 },
  { test: /(^|[/_.-])(o1|o3|o4)/i, input: 200_000, output: 100_000 },
  { test: /claude/i, input: 200_000, output: 8_192 },
  { test: /gemini/i, input: 1_048_576, output: 8_192 },
  { test: /deepseek.*(r1|reasoner)/i, input: 128_000, output: 32_768 },
  { test: /deepseek/i, input: 128_000, output: 8_192 },
  { test: /qwen/i, input: 128_000, output: 8_192 },
  { test: /glm/i, input: 128_000, output: 16_384 },
  { test: /(moonshot|kimi)/i, input: 128_000, output: 8_192 },
  { test: /(yi-|ernie|doubao|hunyuan|spark)/i, input: 128_000, output: 4_096 },
  { test: /llama/i, input: 128_000, output: 4_096 },
  { test: /(mistral|mixtral)/i, input: 128_000, output: 8_192 },
];

interface ReasoningKnowledge {
  test: RegExp;
  supported: boolean;
  kind: ReasoningKind;
  levels?: string[];
  parameter?: string;
}

const REASONING_KNOWLEDGE: ReasoningKnowledge[] = [
  {
    test: /gpt-(5|6)/i,
    supported: true,
    kind: 'levels',
    levels: ['minimal', 'low', 'medium', 'high'],
    parameter: 'reasoning_effort',
  },
  {
    test: /(^|[/_.-])(o1|o3|o4)/i,
    supported: true,
    kind: 'levels',
    levels: ['low', 'medium', 'high'],
    parameter: 'reasoning_effort',
  },
  { test: /claude/i, supported: true, kind: 'budget', parameter: 'thinking' },
  {
    test: /gemini-3/i,
    supported: true,
    kind: 'levels',
    levels: ['low', 'high'],
    parameter: 'thinking_level',
  },
  { test: /gemini/i, supported: true, kind: 'budget', parameter: 'thinking_budget' },
  { test: /deepseek.*(r1|reasoner)/i, supported: true, kind: 'always' },
  { test: /qwen3/i, supported: true, kind: 'toggle', parameter: 'enable_thinking' },
  { test: /glm-(4\.5|5)/i, supported: true, kind: 'toggle', parameter: 'enable_thinking' },
  {
    test: /grok-3-mini/i,
    supported: true,
    kind: 'levels',
    levels: ['low', 'high'],
    parameter: 'reasoning_effort',
  },
  { test: /gpt-(4o|4\.1|4-turbo|3\.5)/i, supported: false, kind: 'none' },
];

function inferReasoning(
  model: string,
  category: ModelCategory,
  catalog: ModelCatalogEntry | null,
): ModelReasoning {
  if (!CHAT_CATEGORIES.includes(category)) {
    return {
      supported: false,
      kind: category === 'unknown' ? 'unknown' : 'none',
      levels: [],
      parameter: null,
      source: category === 'unknown' ? 'unknown' : 'inferred',
    };
  }

  if (catalog) {
    return { ...catalog.thinking, source: 'catalog' };
  }

  const knowledge = REASONING_KNOWLEDGE.find((entry) => entry.test.test(model));
  if (!knowledge) {
    return {
      supported: false,
      kind: 'unknown',
      levels: [],
      parameter: null,
      source: 'unknown',
    };
  }

  return {
    supported: knowledge.supported,
    kind: knowledge.kind,
    levels: knowledge.levels ?? [],
    parameter: knowledge.parameter ?? null,
    source: 'inferred',
  };
}

interface MetadataReasoning {
  found: boolean;
  supported?: boolean;
  kind?: ReasoningKind;
  levels: string[];
  parameter?: string;
}

function readMetadataReasoning(metadata: Record<string, unknown> | null): MetadataReasoning {
  const result: MetadataReasoning = { found: false, levels: [] };
  if (!metadata) return result;

  const addLevels = (value: unknown) => {
    if (!Array.isArray(value)) return;
    const levels = value
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (levels.length === 0) return;
    result.levels = [...new Set([...result.levels, ...levels])];
    result.found = true;
    result.kind = result.kind ?? 'levels';
  };

  for (const key of [
    'reasoning_efforts',
    'reasoning_levels',
    'supported_reasoning_efforts',
    'thinking_levels',
    'supported_efforts',
    'efforts',
  ]) {
    addLevels(metadata[key]);
  }

  const reasoningObject = asRecord(metadata.reasoning);
  if (reasoningObject) {
    result.found = true;
    if (typeof reasoningObject.supported === 'boolean') result.supported = reasoningObject.supported;
    if (typeof reasoningObject.parameter === 'string') result.parameter = reasoningObject.parameter;
    addLevels(
      reasoningObject.efforts ?? reasoningObject.supported_efforts ?? reasoningObject.levels,
    );
    if (reasoningObject.budget === true || reasoningObject.budget_tokens !== undefined) {
      result.kind = 'budget';
    }
  }

  const supportedParameters = metadata.supported_parameters;
  if (Array.isArray(supportedParameters)) {
    const params = supportedParameters
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.toLowerCase());
    const match = params.find((param) =>
      ['reasoning', 'reasoning_effort', 'thinking', 'thinking_budget', 'enable_thinking'].includes(
        param,
      ),
    );
    if (match) {
      result.found = true;
      result.supported = true;
      result.parameter = result.parameter ?? match;
    }
  }

  for (const key of ['supports_reasoning', 'supports_thinking']) {
    const value = metadata[key];
    if (typeof value === 'boolean') {
      result.found = true;
      result.supported = result.supported ?? value;
    }
  }
  if (typeof metadata.reasoning === 'boolean') {
    result.found = true;
    result.supported = metadata.reasoning;
  }
  if (typeof metadata.thinking === 'boolean') {
    result.found = true;
    result.supported = metadata.thinking;
  }

  const thinkingObject = asRecord(metadata.thinking);
  if (thinkingObject) {
    result.found = true;
    if (typeof thinkingObject.supported === 'boolean') {
      result.supported = thinkingObject.supported;
    }
    if (thinkingObject.budget === true || thinkingObject.budget_tokens !== undefined) {
      result.kind = 'budget';
    }
  }

  const effort = metadata.reasoning_effort;
  if (typeof effort === 'string' && effort.trim()) {
    result.found = true;
    result.supported = result.supported ?? true;
    result.parameter = result.parameter ?? 'reasoning_effort';
    if (result.levels.length === 0) result.levels = [effort.trim()];
  }
  if (Array.isArray(effort)) addLevels(effort);

  if (result.supported === undefined && result.found) result.supported = true;
  if (result.supported && result.kind === undefined) result.kind = 'levels';
  return result;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}

function inferCategory(model: string, catalog: ModelCatalogEntry | null): ModelCategory {
  if (catalog) return catalog.category;

  const name = model.toLowerCase();

  // Order matters: bge-reranker must not fall through to the embedding rule.
  if (/rerank/.test(name)) return 'rerank';
  if (/embed|bge|gte|m3e|voyage|jina-embed|text-embedding/.test(name)) return 'embedding';
  if (/dall-?e|stable-diffusion|sdxl|flux|midjourney|imagen|seedream/.test(name)) return 'image';
  if (/whisper|tts|speech|audio|voice|paraformer|sensevoice/.test(name)) return 'audio';
  if (/(^|[/_.-])(o1|o3|o4|r1|qwq|reasoner|reasoning|thinking)([/_.-]|$)/.test(name)) {
    return 'reasoning';
  }
  if (
    /chat|instruct|gpt|claude|gemini|qwen|llama|mistral|glm|deepseek|moonshot|kimi|yi-|ernie|doubao|hunyuan|spark|internlm|phi-|gemma|command|nova|sonar|jamba|mock/.test(
      name,
    )
  ) {
    return 'chat';
  }
  return 'unknown';
}

function supportsVision(model: string): boolean {
  return /(^|[/_.-])(vl|vision)([/_.-]|$)|gpt-5|gpt-4o|gpt-4\.1|claude|gemini|pixtral|llava|omni|qwen.*vl|glm-4v/i.test(
    model.toLowerCase(),
  );
}

interface MetadataCapabilities {
  text?: boolean;
  image?: boolean;
  audio?: boolean;
  video?: boolean;
  found: boolean;
}

function readMetadataCapabilities(
  metadata: Record<string, unknown> | null,
): MetadataCapabilities {
  const result: MetadataCapabilities = { found: false };
  if (!metadata) return result;

  const applyString = (raw: string) => {
    const value = raw.toLowerCase();
    let matched = false;
    if (value.includes('text')) {
      result.text = true;
      matched = true;
    }
    if (value.includes('image') || value.includes('vision') || value.includes('visual')) {
      result.image = true;
      matched = true;
    }
    if (value.includes('audio') || value.includes('speech') || value.includes('voice')) {
      result.audio = true;
      matched = true;
    }
    if (value.includes('video')) {
      result.video = true;
      matched = true;
    }
    if (matched) result.found = true;
  };

  const applyValue = (value: unknown) => {
    if (typeof value === 'string') {
      applyString(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) applyValue(entry);
      return;
    }

    const record = asRecord(value);
    if (!record) return;

    for (const [key, entry] of Object.entries(record)) {
      const name = key.toLowerCase();
      if (typeof entry === 'boolean') {
        if (name.includes('vision') || name.includes('image')) {
          result.found = true;
          result.image = entry;
        } else if (name.includes('audio') || name.includes('speech')) {
          result.found = true;
          result.audio = entry;
        } else if (name.includes('video')) {
          result.found = true;
          result.video = entry;
        } else if (name === 'text') {
          result.found = true;
          result.text = entry;
        }
      } else {
        applyValue(entry);
      }
    }
  };

  applyValue(metadata.architecture);
  applyValue(metadata.input_modalities);
  applyValue(metadata.output_modalities);
  applyValue(metadata.modalities);
  applyValue(metadata.capabilities);
  applyValue(metadata.features);

  for (const [key, value] of Object.entries(metadata)) {
    if (typeof value !== 'boolean') continue;
    const name = key.toLowerCase();
    if (name.includes('vision') || name.includes('image')) {
      result.found = true;
      result.image = value;
    } else if (name.includes('audio') || name.includes('speech')) {
      result.found = true;
      result.audio = value;
    } else if (name.includes('video')) {
      result.found = true;
      result.video = value;
    }
  }

  return result;
}

interface MetadataJson {
  found: boolean;
  value?: boolean;
}

function readMetadataJson(metadata: Record<string, unknown> | null): MetadataJson {
  if (!metadata) return { found: false };

  for (const key of [
    'supports_json',
    'supports_json_mode',
    'json_mode',
    'supports_structured_outputs',
    'structured_outputs',
  ]) {
    const value = metadata[key];
    if (typeof value === 'boolean') return { found: true, value };
  }

  const supportedParameters = metadata.supported_parameters;
  if (Array.isArray(supportedParameters)) {
    const params = supportedParameters
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.toLowerCase());
    if (
      params.some(
        (param) =>
          param === 'response_format' || param === 'json_mode' || param === 'json_schema',
      )
    ) {
      return { found: true, value: true };
    }
  }

  return { found: false };
}

function readNumber(
  metadata: Record<string, unknown> | null,
  keys: string[],
): { value: number | null; present: boolean } {
  if (!metadata) return { value: null, present: false };

  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return { value, present: true };
    }
    if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
      return { value: Number(value), present: true };
    }
  }
  return { value: null, present: false };
}

type CapabilityFlags = Pick<
  ModelCapabilities,
  'chat' | 'text' | 'image' | 'audio' | 'video' | 'json'
>;

function inferCapabilities(
  model: string,
  category: ModelCategory,
  catalog: ModelCatalogEntry | null,
): CapabilityFlags {
  if (catalog) {
    return {
      chat: catalog.chat,
      text: catalog.chat || category === 'embedding' || category === 'rerank',
      image: catalog.vision,
      audio: catalog.audio || category === 'audio',
      video: catalog.video,
      json: catalog.json,
    };
  }

  const name = model.toLowerCase();
  const video = /video|sora|veo|kling|runway|pika|wan2|hunyuan-video/i.test(name);
  const chat = CHAT_CATEGORIES.includes(category);

  if (category === 'embedding' || category === 'rerank') {
    return { chat: false, text: true, image: false, audio: false, video: false, json: false };
  }

  return {
    chat,
    text: true,
    image: category === 'image' || supportsVision(model),
    audio: category === 'audio',
    video,
    json: chat ? null : false,
  };
}

function contentTypesFromCapabilities(
  capabilities: Pick<ModelCapabilities, 'text' | 'image' | 'audio' | 'video'>,
): string[] {
  const labels: string[] = [];
  if (capabilities.text) labels.push(t('identify.content.text'));
  if (capabilities.image) labels.push(t('identify.content.image'));
  if (capabilities.audio) labels.push(t('identify.content.audio'));
  if (capabilities.video) labels.push(t('identify.content.video'));
  return labels.length > 0 ? labels : [t('identify.content.unknown')];
}

function interfacePath(category: ModelCategory, kind: ProviderKind): string {
  switch (category) {
    case 'embedding':
      return '/embeddings';
    case 'rerank':
      return '/rerank';
    case 'image':
      return '/images/generations';
    case 'audio':
      return '/audio/transcriptions';
    default:
      return kind === 'anthropic'
        ? '/messages'
        : kind === 'openai-responses'
          ? '/responses'
          : '/chat/completions';
  }
}

function optionalParams(category: ModelCategory, kind: ProviderKind): ModelParam[] {
  const param = (name: string, note: string): ModelParam => ({ name, note: localize(note) });
  if (kind === 'openai-responses' && (category === 'chat' || category === 'reasoning')) {
    return [
      param('input', '对话输入（字符串或消息数组）'),
      param('max_output_tokens', '最大输出 token 数（含推理 token）'),
      param('stream', '流式返回（SSE 事件）'),
      param('text.format', 'JSON 模式 / 结构化输出'),
      param('reasoning.effort', '推理强度（部分模型支持）'),
      param('tools', '函数工具调用'),
      param('store', '是否在服务端保存响应，默认 true'),
    ];
  }

  switch (category) {
    case 'embedding':
      return [
        param('input', '待向量化的文本或文本数组'),
        param('encoding_format', 'float / base64'),
        param('dimensions', '输出向量维度（部分模型支持）'),
      ];
    case 'rerank':
      return [
        param('query', '检索问题'),
        param('documents', '候选文档列表'),
        param('top_n', '返回数量'),
        param('return_documents', '是否返回原文'),
      ];
    case 'image':
      return [
        param('prompt', '图像描述'),
        param('size', '输出尺寸'),
        param('n', '生成数量'),
        param('quality', '质量档位'),
        param('response_format', 'url / b64_json'),
      ];
    case 'audio':
      return [
        param('file', '音频文件'),
        param('language', '语言提示'),
        param('response_format', 'json / text / srt / vtt'),
        param('temperature', '采样温度'),
      ];
    case 'reasoning':
      return [
        param('max_tokens', '最大输出 token 数'),
        param('stream', '流式返回'),
        param('stop', '停止序列'),
        param('reasoning_effort', '推理强度（部分模型支持）'),
        param('response_format', 'JSON 模式 / 结构化输出（部分模型支持）'),
      ];
    case 'chat':
      return [
        param('temperature', '采样随机性，通常 0–2'),
        param('top_p', '核采样阈值'),
        param('max_tokens', '最大输出 token 数'),
        param('stream', '流式返回'),
        param('stop', '停止序列'),
        param('presence_penalty', '话题重复惩罚'),
        param('frequency_penalty', '词频重复惩罚'),
        param('response_format', 'JSON 模式 / 结构化输出（部分模型支持）'),
      ];
    default:
      return [
        param('temperature', '采样随机性'),
        param('max_tokens', '最大输出 token 数'),
        param('stream', '流式返回'),
      ];
  }
}

function responseFields(category: ModelCategory, kind: ProviderKind): string[] {
  switch (category) {
    case 'embedding':
      return ['data[].embedding', 'usage.prompt_tokens'];
    case 'rerank':
      return ['results[].index', 'results[].relevance_score'];
    case 'image':
      return ['data[].url', 'data[].b64_json'];
    case 'audio':
      return ['text'];
    case 'chat':
    case 'reasoning':
      if (kind === 'anthropic') {
        return ['content[].text', 'usage.input_tokens', 'usage.output_tokens'];
      }
      if (kind === 'openai-responses') {
        return ['output[].content[].text', 'usage.input_tokens', 'usage.output_tokens'];
      }
      return [
        'choices[].message.content',
        'choices[].text',
        'usage.prompt_tokens',
        'usage.completion_tokens',
      ];
    default:
      return ['choices[].message.content', 'content[].text'];
  }
}

const CHAT_CATEGORIES: ModelCategory[] = ['chat', 'reasoning'];

export interface ModelTypeSummary {
  category: ModelCategory;
  label: string;
}

/** Lightweight category lookup used to decorate model lists. */
export function describeModelType(model: string): ModelTypeSummary {
  const catalog = lookupModelCatalog(model)?.entry ?? null;
  const category = inferCategory(model, catalog);
  return { category, label: categoryLabel(category) };
}

function mergeReasoning(metadata: MetadataReasoning, inferred: ModelReasoning): ModelReasoning {
  if (!metadata.found) return inferred;

  const supported = metadata.supported ?? inferred.supported;
  if (!supported) {
    return {
      supported: false,
      kind: 'none',
      levels: [],
      parameter: metadata.parameter ?? inferred.parameter,
      source: 'metadata',
    };
  }

  const levels = metadata.levels.length > 0 ? metadata.levels : inferred.levels;
  const kind: ReasoningKind =
    metadata.kind ??
    (levels.length > 0 ? 'levels' : inferred.kind === 'unknown' ? 'levels' : inferred.kind);

  return {
    supported: true,
    kind,
    levels,
    parameter: metadata.parameter ?? inferred.parameter,
    source:
      metadata.levels.length > 0
        ? 'metadata'
        : inferred.levels.length > 0
          ? inferred.source
          : 'metadata',
  };
}

export function identifyModel(input: {
  model: string;
  kind: ProviderKind;
  metadata?: Record<string, unknown> | null;
}): ModelProfile {
  const { model, kind } = input;
  const metadata = input.metadata ?? null;
  const catalogMatch = lookupModelCatalog(model);
  const catalog = catalogMatch?.entry ?? null;
  const category = inferCategory(model, catalog);
  const path = interfacePath(category, kind);

  const metadataCaps = readMetadataCapabilities(metadata);
  const metadataJson = readMetadataJson(metadata);
  const inferredCaps = inferCapabilities(model, category, catalog);
  const capabilities: ModelCapabilities = {
    chat: inferredCaps.chat,
    text: metadataCaps.text ?? inferredCaps.text,
    image: metadataCaps.image ?? inferredCaps.image,
    audio: metadataCaps.audio ?? inferredCaps.audio,
    video: metadataCaps.video ?? inferredCaps.video,
    json: metadataJson.found ? (metadataJson.value ?? null) : inferredCaps.json,
    source: metadataCaps.found || metadataJson.found ? 'metadata' : catalog ? 'catalog' : 'inferred',
  };

  const limitsObject = asRecord(metadata?.limits);
  const topProvider = asRecord(metadata?.top_provider);
  const inputMeta = readNumber(metadata, INPUT_KEYS);
  const contextMeta = readNumber(metadata, CONTEXT_KEYS);
  const outputMeta = readNumber(metadata, OUTPUT_KEYS);
  const outputTop = readNumber(topProvider ?? null, ['max_completion_tokens', 'max_output_tokens']);
  const outputLimits = readNumber(limitsObject ?? null, [
    'max_output_tokens',
    'max_completion_tokens',
  ]);
  const inputLimits = readNumber(limitsObject ?? null, ['max_input_tokens', 'context_window']);

  const knowledge = MODEL_KNOWLEDGE.find((entry) => entry.test.test(model));
  const catalogInput = catalog?.limits.maxInputTokens ?? null;
  const catalogOutput = catalog?.limits.maxOutputTokens ?? null;
  const catalogContext = catalog?.limits.contextWindow ?? null;

  const maxInputTokens =
    inputMeta.value ?? inputLimits.value ?? contextMeta.value ?? catalogInput ?? knowledge?.input ?? null;
  const maxOutputTokens =
    outputMeta.value ?? outputTop.value ?? outputLimits.value ?? catalogOutput ?? knowledge?.output ?? null;
  const contextWindow =
    contextMeta.value ??
    inputMeta.value ??
    inputLimits.value ??
    catalogContext ??
    knowledge?.input ??
    null;

  const limits: ModelLimits = {
    maxInputTokens,
    maxOutputTokens,
    contextWindow,
    sources: {
      maxInput:
        inputMeta.present || inputLimits.present || contextMeta.present
          ? 'metadata'
          : catalogInput !== null
            ? 'catalog'
            : knowledge?.input
              ? 'inferred'
              : 'unknown',
      maxOutput:
        outputMeta.present || outputTop.present || outputLimits.present
          ? 'metadata'
          : catalogOutput !== null
            ? 'catalog'
            : knowledge?.output
              ? 'inferred'
              : 'unknown',
      context:
        contextMeta.present || inputMeta.present || inputLimits.present
          ? 'metadata'
          : catalogContext !== null
            ? 'catalog'
            : knowledge?.input
              ? 'inferred'
              : 'unknown',
    },
  };

  const reasoning = mergeReasoning(
    readMetadataReasoning(metadata),
    inferReasoning(model, category, catalog),
  );
  // The Responses API nests reasoning controls under `reasoning.effort`.
  if (kind === 'openai-responses' && reasoning.parameter === 'reasoning_effort') {
    reasoning.parameter = 'reasoning.effort';
  }

  const notes: string[] = [];
  if (metadata) {
    notes.push(t('identify.metadataRead'));
  } else {
    notes.push(t('identify.metadataMissing'));
  }
  notes.push(t('identify.typeInferred'));
  if (catalogMatch) {
    const matchLabel =
      catalogMatch.matchKind === 'canonical'
        ? t('identify.match.canonical')
        : catalogMatch.matchKind === 'alias'
          ? t('identify.match.alias')
          : t('identify.match.pattern');
    notes.push(
      t('identify.catalogHit', {
        id: catalogMatch.entry.id,
        vendor: localize(catalogMatch.entry.vendor),
        family: catalogMatch.entry.family,
        match: matchLabel,
      }),
    );
  }
  if (capabilities.source === 'inferred') {
    notes.push(t('identify.capInferred'));
  } else if (capabilities.source === 'catalog') {
    notes.push(t('identify.capCatalog'));
  }
  if (
    limits.sources.maxInput === 'inferred' ||
    limits.sources.maxOutput === 'inferred' ||
    limits.sources.context === 'inferred'
  ) {
    notes.push(t('identify.limitsInferred'));
  }
  if (
    limits.sources.maxInput === 'catalog' ||
    limits.sources.maxOutput === 'catalog' ||
    limits.sources.context === 'catalog'
  ) {
    notes.push(t('identify.limitsCatalog'));
  }
  if (
    limits.sources.maxInput === 'unknown' &&
    limits.sources.maxOutput === 'unknown' &&
    limits.sources.context === 'unknown'
  ) {
    notes.push(t('identify.limitsUnknown'));
  }
  if (reasoning.kind === 'levels' && reasoning.levels.length > 0) {
    const sourceLabel =
      reasoning.source === 'metadata'
        ? t('identify.reasoningSource.metadata')
        : reasoning.source === 'catalog'
          ? t('identify.reasoningSource.catalog')
          : t('identify.reasoningSource.inferred');
    notes.push(
      t('identify.reasoningLevels', {
        levels: reasoning.levels.join(' / '),
        parameter: reasoning.parameter ?? 'reasoning_effort',
        source: sourceLabel,
      }),
    );
  } else if (reasoning.kind === 'toggle') {
    notes.push(
      t('identify.reasoningToggle', {
        parameter: reasoning.parameter
          ? t('identify.reasoningParam', { parameter: reasoning.parameter })
          : '',
      }),
    );
  } else if (reasoning.kind === 'budget') {
    notes.push(t('identify.reasoningBudget'));
  } else if (reasoning.kind === 'always') {
    notes.push(t('identify.reasoningAlways'));
  } else if (reasoning.supported && reasoning.levels.length === 0) {
    notes.push(t('identify.reasoningUnspecified'));
  }
  if (category === 'image') {
    notes.push(t('identify.imageModel'));
  }
  if (category === 'embedding') {
    notes.push(t('identify.embeddingTest'));
  } else if (category === 'rerank') {
    notes.push(t('identify.rerankTest'));
  } else if (category === 'image' || category === 'audio') {
    notes.push(t('identify.unsupportedTest', { label: categoryLabel(category) }));
  }
  if (category === 'reasoning') {
    notes.push(t('identify.reasoningSampling'));
  }
  if (capabilities.json === true && CHAT_CATEGORIES.includes(category)) {
    notes.push(t('identify.jsonNative'));
  } else if (capabilities.json === false && CHAT_CATEGORIES.includes(category)) {
    notes.push(t('identify.jsonMissing'));
  }
  if (capabilities.image && CHAT_CATEGORIES.includes(category)) {
    notes.push(catalog?.vision ? t('identify.visionCatalog') : t('identify.visionInferred'));
  }

  return {
    category,
    categoryLabel: categoryLabel(category),
    interfacePath: path,
    contentTypes: contentTypesFromCapabilities(capabilities),
    optionalParams: optionalParams(category, kind),
    capabilities,
    limits,
    reasoning,
    responseFields: responseFields(category, kind),
    metadataProvided: Boolean(metadata),
    catalog: catalogMatch
      ? {
          id: catalogMatch.entry.id,
          vendor: catalogMatch.entry.vendor,
          family: catalogMatch.entry.family,
          matchedName: catalogMatch.matchedName,
          matchKind: catalogMatch.matchKind,
        }
      : null,
    configNotes: (catalog?.config ?? []).map(localize),
    notes,
  };
}
