import { AsyncLocalStorage } from 'node:async_hooks';

export type AppLanguage = 'zh-CN' | 'en';

const languageStore = new AsyncLocalStorage<AppLanguage>();

/** Runs one request inside its negotiated language context. */
export function runWithLanguage<T>(language: AppLanguage, callback: () => T): T {
  return languageStore.run(language, callback);
}

/** Accept-Language is intentionally coarse: any Chinese tag resolves to zh-CN. */
export function parseAcceptLanguage(header: string | string[] | undefined): AppLanguage {
  const value = Array.isArray(header) ? header.join(',') : (header ?? '');
  return /(^|,|;)\s*zh(-[a-z]+)?\b/i.test(value) ? 'zh-CN' : value ? 'en' : 'zh-CN';
}

export function currentServerLanguage(): AppLanguage {
  return languageStore.getStore() ?? 'zh-CN';
}

const messages = {
  'common.unknownError': { zh: '未知错误', en: 'Unknown error' },
  'error.invalidBody': { zh: '参数不合法：{detail}', en: 'Invalid request: {detail}' },
  'error.fieldType': {
    zh: '字段 {field} 的类型应为 {type}',
    en: 'Field {field} must be of type {type}',
  },
  'error.fieldEnum': {
    zh: '字段 {field} 必须是以下值之一：{values}',
    en: 'Field {field} must be one of: {values}',
  },
  'error.unexpectedField': {
    zh: '不支持字段 {field}',
    en: 'Unexpected field {field}',
  },
  'error.internal': { zh: '服务内部错误', en: 'Internal server error' },
  'error.notFound': { zh: '接口不存在', en: 'Route not found' },
  'error.baseUrlInvalid': {
    zh: 'Base URL 不是合法的地址：{value}',
    en: 'Base URL is not a valid address: {value}',
  },
  'error.baseUrlProtocol': {
    zh: 'Base URL 只支持 http/https，收到：{protocol}',
    en: 'Base URL must use http or https, received: {protocol}',
  },
  'error.baseUrlHost': { zh: 'Base URL 缺少主机名', en: 'Base URL is missing a host name' },
  'error.required': { zh: '缺少必填字段：{field}', en: 'Missing required field: {field}' },
  'error.tooLong': {
    zh: '{field} 过长（上限 {max} 字符）',
    en: '{field} is too long (limit: {max} characters)',
  },
  'error.providerNotFound': { zh: 'Provider 不存在', en: 'Provider not found' },
  'error.historyNotFound': { zh: '请求记录不存在', en: 'Request record not found' },
  'error.requestInfoNotFound': {
    zh: '该记录没有保存请求信息',
    en: 'This record has no saved request information',
  },
  'error.modelNotFound': { zh: '模型记录不存在', en: 'Model record not found' },
  'error.mcpNotFound': { zh: 'MCP 服务不存在', en: 'MCP server not found' },
  'error.mcpDeleted': { zh: 'MCP 服务已删除', en: 'MCP server was deleted' },
  'error.piAgentProvider': {
    zh: 'pi agent 选择的 Provider 不存在',
    en: 'The provider selected for pi agent no longer exists',
  },
  'error.piAgentModel': {
    zh: 'pi agent 选择的模型不在该 Provider 的模型列表中',
    en: 'The model selected for pi agent is not in that provider\'s model list',
  },
  'error.piAgentMcp': {
    zh: 'pi agent 配置包含不存在的 MCP 服务',
    en: 'The pi agent configuration includes an MCP server that no longer exists',
  },
  'error.piAgentMacroLimit': {
    zh: '快捷提示词最多 {max} 条',
    en: 'At most {max} quick prompts are allowed',
  },
  'error.missingKind': { zh: '缺少 kind', en: 'Missing kind' },
  'error.temporaryConfig': { zh: '临时配置', en: 'Temporary configuration' },
  'error.invalidTransport': {
    zh: 'transport 必须是 "stdio"、"sse" 或 "http"',
    en: 'transport must be "stdio", "sse", or "http"',
  },
  'error.stringMap': { zh: '{field} 必须是键值对象', en: '{field} must be a key-value object' },
  'error.emptyKey': { zh: '{field} 的键不能为空', en: '{field} keys cannot be empty' },
  'error.keyTooLong': {
    zh: '{field} 的键过长（上限 100 字符）',
    en: '{field} key is too long (limit: 100 characters)',
  },
  'error.valueString': { zh: '{field}.{key} 必须是字符串', en: '{field}.{key} must be a string' },
  'error.valueTooLong': {
    zh: '{field}.{key} 过长（上限 4000 字符）',
    en: '{field}.{key} is too long (limit: 4000 characters)',
  },
  'error.descriptionTooLong': {
    zh: 'description 过长（上限 300 字符）',
    en: 'description is too long (limit: 300 characters)',
  },
  'error.invalidUrl': { zh: 'url 不是合法的 URL', en: 'url is not a valid URL' },
  'error.urlProtocol': {
    zh: 'url 必须以 http:// 或 https:// 开头',
    en: 'url must start with http:// or https://',
  },
  'error.invalidKind': {
    zh: 'kind 必须是 "openai"、"openai-responses" 或 "anthropic"',
    en: 'kind must be "openai", "openai-responses", or "anthropic"',
  },
  'error.importEntry': {
    zh: '第 {index} 个配置无效：{message}',
    en: 'Configuration {index} is invalid: {message}',
  },
  'error.testUnsupportedType': {
    zh: '模型识别为「{label}」，当前仅支持对话、向量、重排模型的可用性测试',
    en: 'Model identified as "{label}"; only chat, embedding, and rerank models support availability tests',
  },
  'error.deepUnsupportedType': {
    zh: '「{label}」暂不支持深度能力探测',
    en: '"{label}" does not support deep capability probes',
  },
  'error.listModelsFailed': { zh: '获取模型列表失败', en: 'Failed to get the model list' },
  'error.requestFailed': { zh: '请求失败', en: 'Request failed' },
  'error.http200': { zh: 'HTTP 200', en: 'HTTP 200' },

  'identify.category.chat': { zh: '对话模型', en: 'Chat model' },
  'identify.category.reasoning': { zh: '推理模型', en: 'Reasoning model' },
  'identify.category.embedding': { zh: '向量模型', en: 'Embedding model' },
  'identify.category.rerank': { zh: '重排模型', en: 'Rerank model' },
  'identify.category.image': { zh: '图像生成', en: 'Image generation' },
  'identify.category.audio': { zh: '语音模型', en: 'Audio model' },
  'identify.category.unknown': { zh: '未知类型', en: 'Unknown type' },

  'identify.content.text': { zh: '文本', en: 'Text' },
  'identify.content.image': { zh: '图像', en: 'Image' },
  'identify.content.audio': { zh: '音频', en: 'Audio' },
  'identify.content.video': { zh: '视频', en: 'Video' },
  'identify.content.unknown': { zh: '未知', en: 'Unknown' },

  'identify.metadataRead': {
    zh: '已读取上游 /models 返回的模型元数据，并在下方原样展示。',
    en: 'Upstream model metadata from /models was read and is shown verbatim below.',
  },
  'identify.metadataMissing': {
    zh: '未能在上游 /models 响应中匹配到该模型，以下信息仅由模型名称推断。',
    en: 'The model was not found in the upstream /models response; the information below is inferred from its name.',
  },
  'identify.typeInferred': {
    zh: '模型类型由名称与协议规则推断；能力与 Token 限制按「上游元数据 > 内置能力目录 > 名称规则」取值。',
    en: 'The model type is inferred from its name and protocol rules; capabilities and token limits use upstream metadata > built-in catalog > name rules.',
  },
  'identify.match.canonical': { zh: '标准名称', en: 'Canonical name' },
  'identify.match.alias': { zh: '别名', en: 'Alias' },
  'identify.match.pattern': { zh: '名称模式', en: 'Name pattern' },
  'identify.catalogHit': {
    zh: '命中内置能力目录「{id}」（{vendor} · {family}，匹配方式：{match}）。',
    en: 'Matched built-in catalog entry "{id}" ({vendor} · {family}; match: {match}).',
  },
  'identify.capInferred': {
    zh: '文本 / 图片 / 音频 / 视频支持情况根据模型名称推断，可能不完全准确。',
    en: 'Text / image / audio / video support is inferred from the model name and may not be fully accurate.',
  },
  'identify.capCatalog': {
    zh: '文本 / 图片 / 音频 / 视频能力来自内置能力目录的参考值。',
    en: 'Text / image / audio / video capabilities come from the built-in catalog reference values.',
  },
  'identify.limitsInferred': {
    zh: '最大输入 / 输出与上下文窗口包含按常见规格推断的参考值，实际限制以服务商为准。',
    en: 'Max input/output and context window include reference values inferred from common specs; actual limits depend on the provider.',
  },
  'identify.limitsCatalog': {
    zh: '部分 Token 限制来自内置能力目录，网关或服务商可能提供不同的上下文长度。',
    en: 'Some token limits come from the built-in catalog; gateways or providers may offer different context lengths.',
  },
  'identify.limitsUnknown': {
    zh: '未能确定 Token 限制：上游元数据未提供，且模型名称未匹配到常见规格。',
    en: 'Token limits could not be determined: upstream metadata is unavailable and the model name did not match common specs.',
  },
  'identify.reasoningLevels': {
    zh: '思考级别：{levels}（参数 {parameter}）{source}。',
    en: 'Reasoning levels: {levels} (parameter {parameter}){source}.',
  },
  'identify.reasoningSource.metadata': { zh: '，来自上游元数据', en: ', from upstream metadata' },
  'identify.reasoningSource.catalog': { zh: '，来自内置能力目录', en: ', from the built-in catalog' },
  'identify.reasoningSource.inferred': { zh: '，按模型名称推断', en: ', inferred from the model name' },
  'identify.reasoningToggle': {
    zh: '支持思考开关{parameter}，不是离散级别。',
    en: 'Supports a reasoning toggle{parameter}, not discrete levels.',
  },
  'identify.reasoningParam': { zh: '（{parameter}）', en: ' ({parameter})' },
  'identify.reasoningBudget': {
    zh: '通过思考预算（tokens）控制推理长度，而不是离散级别。',
    en: 'Reasoning length is controlled by a thinking budget in tokens, not discrete levels.',
  },
  'identify.reasoningAlways': {
    zh: '该模型固定进行推理，没有可调思考级别。',
    en: 'This model always reasons and has no adjustable reasoning level.',
  },
  'identify.reasoningUnspecified': {
    zh: '上游声明支持推理，但未提供可选思考级别。',
    en: 'Upstream metadata reports reasoning support but does not expose selectable levels.',
  },
  'identify.imageModel': {
    zh: '图像生成模型：能力中的“图像”表示可以生成 / 输出图像。',
    en: 'Image generation model: the "image" capability means it can generate or output images.',
  },
  'identify.embeddingTest': {
    zh: '测试模型会自动使用 /embeddings 接口验证向量输出。',
    en: 'Testing this model automatically uses the /embeddings endpoint to verify vector output.',
  },
  'identify.rerankTest': {
    zh: '测试模型会自动使用 /rerank 接口（不同网关路径可能不同）。',
    en: 'Testing this model automatically uses the /rerank endpoint (gateway paths may differ).',
  },
  'identify.unsupportedTest': {
    zh: '当前仅支持对话、向量、重排模型的可用性测试，「{label}」暂不支持。',
    en: 'Only chat, embedding, and rerank models support availability tests; "{label}" is not supported yet.',
  },
  'identify.reasoningSampling': {
    zh: '部分推理模型不接受 temperature / top_p 等采样参数。',
    en: 'Some reasoning models do not accept sampling parameters such as temperature / top_p.',
  },
  'identify.jsonNative': {
    zh: '支持原生 JSON 模式（response_format / json_object）。',
    en: 'Supports native JSON mode (response_format / json_object).',
  },
  'identify.jsonMissing': {
    zh: '未标记原生 JSON 模式；如需 JSON 输出，请用提示词或工具调用约束。',
    en: 'Native JSON mode is not marked; constrain JSON output with prompts or tool calls.',
  },
  'identify.visionCatalog': {
    zh: '内置能力目录标记该模型支持图片输入。',
    en: 'The built-in catalog marks this model as supporting image input.',
  },
  'identify.visionInferred': {
    zh: '模型名称命中多模态规则，推断支持图像输入。',
    en: 'The model name matches multimodal rules, so image input is inferred.',
  },

  'probe.label.baseline': { zh: '文本对话', en: 'Text chat' },
  'probe.label.json': { zh: 'JSON 模式', en: 'JSON mode' },
  'probe.label.tools': { zh: '工具调用', en: 'Tool calling' },
  'probe.label.image': { zh: '图片输入', en: 'Image input' },
  'probe.label.stream': { zh: '流式输出', en: 'Streaming' },
  'probe.label.reasoning': { zh: '推理参数', en: 'Reasoning parameter' },
  'probe.prompt.ok': { zh: '只回复 OK', en: 'Reply with OK only' },
  'probe.prompt.json': { zh: '只输出 JSON：{"ok":true}', en: 'Output JSON only: {"ok":true}' },
  'probe.prompt.tools': { zh: '请调用 ping 工具', en: 'Call the ping tool' },
  'probe.prompt.image': { zh: '这张图的主色是什么？只回答颜色。', en: 'What is the main color of this image? Answer with the color only.' },
  'probe.toolDescription': { zh: '连通性探测工具', en: 'Connectivity probe tool' },
  'probe.note.jsonInvalid': { zh: '响应不是合法 JSON', en: 'Response is not valid JSON' },
  'probe.note.imageRejected': { zh: '模型或网关拒绝了图片输入', en: 'The model or gateway rejected image input' },
  'probe.note.reasoningAccepted': { zh: '参数被接受，但不保证实际生效', en: 'Parameter accepted, but effect is not guaranteed' },
  'probe.note.anthropicJson': {
    zh: 'Anthropic Messages API 没有 response_format 参数',
    en: 'The Anthropic Messages API has no response_format parameter',
  },
  'probe.note.anthropicReasoning': {
    zh: 'Anthropic 通过 thinking 预算控制推理，未做探测',
    en: 'Anthropic controls reasoning through a thinking budget; not probed',
  },
  'probe.note.waitEndpoint': { zh: '等待 endpoint 事件', en: 'waiting for endpoint event' },

  'llm.defaultPrompt': { zh: '连通性测试：请只回复 OK。', en: 'Connectivity test: reply with OK only.' },
  'llm.httpError': { zh: 'HTTP {status}：{message}', en: 'HTTP {status}: {message}' },
  'llm.httpSnippet': { zh: 'HTTP {status}：{snippet}', en: 'HTTP {status}: {snippet}' },
  'llm.requestFailedDetail': { zh: '请求失败：{detail}', en: 'Request failed: {detail}' },
  'llm.timeout': {
    zh: '请求超时（> {ms}ms），服务未在限定时间内响应',
    en: 'Request timed out (> {ms}ms); the service did not respond in time',
  },
  'llm.connectionRefused': {
    zh: '连接被拒绝（ECONNREFUSED），请检查地址和端口是否可达',
    en: 'Connection refused (ECONNREFUSED); check that the address and port are reachable',
  },
  'llm.dns': {
    zh: '域名解析失败（ENOTFOUND），请检查 Base URL',
    en: 'DNS resolution failed (ENOTFOUND); check the Base URL',
  },
  'llm.tls': { zh: 'TLS 证书校验失败（{code}）', en: 'TLS certificate verification failed ({code})' },
  'llm.tcpTimeout': { zh: '建立 TCP 连接超时', en: 'TCP connection timed out' },
  'llm.noText': {
    zh: 'HTTP {status} 但响应中没有可解析的文本，原始响应：{raw}',
    en: 'HTTP {status} but the response contains no parseable text; raw response: {raw}',
  },
  'llm.noVector': {
    zh: 'HTTP {status} 但响应中没有可解析的向量，原始响应：{raw}',
    en: 'HTTP {status} but the response contains no parseable vector; raw response: {raw}',
  },
  'llm.noRerank': {
    zh: 'HTTP {status} 但响应中没有可解析的重排结果，原始响应：{raw}',
    en: 'HTTP {status} but the response contains no parseable rerank result; raw response: {raw}',
  },
  'llm.emptyResponse': { zh: '(空)', en: '(empty)' },
  'llm.embeddingInput': { zh: '连通性测试', en: 'connectivity test' },
  'llm.vectorDimension': { zh: '向量维度 {count}', en: 'Vector dimension {count}' },
  'llm.rerankQuery': { zh: '连通性测试', en: 'connectivity test' },
  'llm.rerankDoc1': { zh: '连通性测试文档一', en: 'Connectivity test document one' },
  'llm.rerankDoc2': { zh: '连通性测试文档二', en: 'Connectivity test document two' },
  'llm.rerankReply': { zh: '重排返回 {count} 条结果', en: 'Rerank returned {count} results' },
  'llm.rerankScore': { zh: '，最高相关度 {score}', en: '; top relevance {score}' },

  'mcp.noRpcResponse': { zh: '未收到 JSON-RPC 响应', en: 'No JSON-RPC response received' },
  'mcp.action.initialize': { zh: 'initialize ', en: 'initialize' },
  'mcp.action.call': { zh: '调用', en: 'Call' },
  'mcp.requestTimeout': { zh: '请求超时（{ms} ms）', en: 'Request timed out ({ms} ms)' },
  'mcp.http405': {
    zh: '{action}失败（HTTP 405{allow}）：该地址不接受 POST，可能是 SSE 端点；请将传输方式改为 SSE。',
    en: '{action} failed (HTTP 405{allow}): the endpoint does not accept POST and may be an SSE endpoint; switch the transport to SSE.',
  },
  'mcp.httpFailure': {
    zh: '{action}失败（HTTP {status}）：{detail}',
    en: '{action} failed (HTTP {status}): {detail}',
  },
  'mcp.allow': { zh: '，Allow: {allow}', en: ', Allow: {allow}' },
  'mcp.emptyResponse': { zh: '空响应', en: 'empty response' },
  'mcp.sseClosed': { zh: 'SSE 连接已关闭（{description}）', en: 'SSE connection closed ({description})' },
  'mcp.sseNoResponse': {
    zh: '未收到 {description} 的 JSON-RPC 响应',
    en: 'No JSON-RPC response received for {description}',
  },
  'mcp.sseConnectFailed': {
    zh: 'SSE 连接失败（HTTP {status}）：{detail}',
    en: 'SSE connection failed (HTTP {status}): {detail}',
  },
  'mcp.endpointMissing': {
    zh: 'SSE endpoint 事件未提供消息端点',
    en: 'The SSE endpoint event did not provide a message endpoint',
  },
  'mcp.initializeFailed': {
    zh: 'initialize 失败（HTTP {status}）：{detail}',
    en: 'initialize failed (HTTP {status}): {detail}',
  },
  'mcp.callFailed': {
    zh: '调用失败（HTTP {status}）：{detail}',
    en: 'Call failed (HTTP {status}): {detail}',
  },
  'mcp.callTimeout': { zh: '调用超时（{ms} ms）', en: 'Call timed out ({ms} ms)' },
  'mcp.callEnded': { zh: '调用已结束', en: 'Call ended' },
  'mcp.spawnFailed': { zh: '无法启动命令：{message}', en: 'Failed to start command: {message}' },
  'mcp.processExited': {
    zh: 'MCP 进程已退出（{status}）{detail}',
    en: 'MCP process exited ({status}){detail}',
  },
  'mcp.detailSuffix': { zh: '：{detail}', en: ': {detail}' },

  'piAgent.notConfigured': {
    zh: 'pi agent 还没有完成配置，请先在全局设置中选择 LLM 和模型',
    en: 'pi agent is not fully configured; select an LLM and model in Global settings first',
  },
  'piAgent.emptyPrompt': { zh: '消息不能为空', en: 'The message cannot be empty' },
  'piAgent.toolsFailed': {
    zh: '无法读取 MCP 服务「{name}」的工具：{error}',
    en: 'Could not read tools from MCP server "{name}": {error}',
  },
  'piAgent.toolLabel': { zh: '{server} · {tool}', en: '{server} · {tool}' },
  'piAgent.toolCallFailed': {
    zh: '工具调用失败：{error}',
    en: 'Tool call failed: {error}',
  },
  'piAgent.toolEmpty': { zh: '（工具没有返回内容）', en: '(the tool returned no content)' },
  'piAgent.turnLimit': {
    zh: 'pi agent 已达到单次对话的最大工具轮次，已停止继续调用',
    en: 'pi agent reached the maximum tool turns for one request and stopped',
  },
  'piAgent.timeout': {
    zh: 'pi agent 运行超时，已停止',
    en: 'pi agent timed out and stopped',
  },
  'piAgent.runFailed': {
    zh: 'pi agent 运行失败：{error}',
    en: 'pi agent failed: {error}',
  },
} as const;

type MessageKey = keyof typeof messages;

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

export function t(
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const entry = messages[key];
  return interpolate(entry[currentServerLanguage() === 'en' ? 'en' : 'zh'], params);
}

/**
 * Static catalog/parameter notes are curated as Chinese literals. This map
 * translates them without forcing every catalog entry to carry a message key.
 */
const staticEnglish: Record<string, string> = {
  '推理模型通常不接受 temperature / top_p 等采样参数':
    'Reasoning models usually do not accept sampling parameters such as temperature / top_p',
  'reasoning_effort 控制思考强度': 'reasoning_effort controls reasoning effort',
  '支持 response_format / json_schema': 'Supports response_format / json_schema',
  '支持并行工具调用': 'Supports parallel tool calls',
  '支持 response_format / JSON': 'Supports response_format / JSON',
  '支持 response_format（json_object / json_schema）':
    'Supports response_format (json_object / json_schema)',
  '支持 response_format: json_object': 'Supports response_format: json_object',
  '思考强度通过 reasoning_effort 控制': 'Reasoning effort is controlled by reasoning_effort',
  '固定推理，不提供 reasoning_effort': 'Always reasons; no reasoning_effort',
  '思考通过 thinking.budget_tokens 控制': 'Reasoning is controlled by thinking.budget_tokens',
  '思考通过 thinking.budget_tokens 控制，需设置 max_tokens 大于预算':
    'Reasoning is controlled by thinking.budget_tokens; set max_tokens above the budget',
  'thinking_budget 控制思考预算': 'thinking_budget controls the reasoning budget',
  'thinking_level 控制思考等级': 'thinking_level controls the reasoning level',
  'enable_thinking 控制是否思考': 'enable_thinking toggles reasoning',
  '无原生 JSON 模式': 'No native JSON mode',
  '支持 JSON 输出': 'Supports JSON output',
  '支持 JSON 输出但推荐通过提示词约束':
    'Supports JSON output, but prompt constraints are recommended',
  '输出 1024 维向量': 'Outputs a 1024-dimension vector',
  'dimensions 可选，默认 3072': 'dimensions is optional; default 3072',
  'dimensions 可选，默认 1536': 'dimensions is optional; default 1536',
  'Messages API 无 response_format，JSON 需用工具调用或提示词约束':
    'The Messages API has no response_format; use tool calls or prompts to constrain JSON',
  阿里云: 'Alibaba Cloud',
  智谱: 'Zhipu AI',
  '对话输入（字符串或消息数组）': 'Conversation input (string or message array)',
  '最大输出 token 数（含推理 token）': 'Maximum output tokens (including reasoning tokens)',
  '流式返回（SSE 事件）': 'Streaming response (SSE events)',
  'JSON 模式 / 结构化输出': 'JSON mode / structured output',
  '推理强度（部分模型支持）': 'Reasoning effort (supported by some models)',
  '函数工具调用': 'Function tool calls',
  '是否在服务端保存响应，默认 true': 'Whether to store responses server-side; defaults to true',
  '待向量化的文本或文本数组': 'Text or text array to embed',
  '输出向量维度（部分模型支持）': 'Output vector dimensions (supported by some models)',
  '检索问题': 'Search query',
  '候选文档列表': 'Candidate documents',
  '返回数量': 'Number of results',
  '是否返回原文': 'Whether to return source documents',
  '图像描述': 'Image description',
  '输出尺寸': 'Output size',
  '生成数量': 'Number of images',
  '质量档位': 'Quality level',
  '音频文件': 'Audio file',
  '语言提示': 'Language hint',
  '采样温度': 'Sampling temperature',
  '最大输出 token 数': 'Maximum output tokens',
  '流式返回': 'Streaming response',
  '停止序列': 'Stop sequences',
  'JSON 模式 / 结构化输出（部分模型支持）':
    'JSON mode / structured output (supported by some models)',
  '采样随机性，通常 0–2': 'Sampling randomness, usually 0–2',
  '核采样阈值': 'Nucleus sampling threshold',
  '话题重复惩罚': 'Topic repetition penalty',
  '词频重复惩罚': 'Frequency repetition penalty',
  '采样随机性': 'Sampling randomness',
};

export function localize(text: string): string {
  if (currentServerLanguage() !== 'en') return text;
  return staticEnglish[text] ?? text;
}

