import type { ProviderKind, TestResult } from '../types.js';

export type ProbeId = 'baseline' | 'json' | 'tools' | 'image' | 'stream' | 'reasoning';

export interface ProbeDefinition {
  id: ProbeId;
  label: string;
  body?: Record<string, unknown>;
  skipped?: boolean;
  note?: string;
}

export interface DeepProbeResult {
  id: ProbeId;
  label: string;
  ok: boolean;
  supported: boolean | null;
  latencyMs: number;
  status?: number;
  detail?: string;
  skipped?: boolean;
  note?: string;
}

// 1x1 PNG used for the image-input probe.
const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const IMAGE_PROMPT = '这张图的主色是什么？只回答颜色。';

function openaiProbes(model: string): ProbeDefinition[] {
  return [
    {
      id: 'baseline',
      label: '文本对话',
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: 'user', content: '只回复 OK' }],
      },
    },
    {
      id: 'json',
      label: 'JSON 模式',
      body: {
        model,
        max_tokens: 16,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: '只输出 JSON：{"ok":true}' }],
      },
    },
    {
      id: 'tools',
      label: '工具调用',
      body: {
        model,
        max_tokens: 16,
        temperature: 0,
        tools: [
          {
            type: 'function',
            function: {
              name: 'ping',
              description: '连通性探测工具',
              parameters: { type: 'object', properties: {}, additionalProperties: false },
            },
          },
        ],
        messages: [{ role: 'user', content: '请调用 ping 工具' }],
      },
    },
    {
      id: 'image',
      label: '图片输入',
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: IMAGE_PROMPT },
              {
                type: 'image_url',
                image_url: { url: `data:image/png;base64,${TINY_PNG}` },
              },
            ],
          },
        ],
      },
    },
    {
      id: 'stream',
      label: '流式输出',
      body: {
        model,
        max_tokens: 4,
        stream: true,
        messages: [{ role: 'user', content: '只回复 OK' }],
      },
    },
    {
      id: 'reasoning',
      label: '推理参数',
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        reasoning_effort: 'low',
        messages: [{ role: 'user', content: '只回复 OK' }],
      },
    },
  ];
}

function anthropicProbes(model: string): ProbeDefinition[] {
  return [
    {
      id: 'baseline',
      label: '文本对话',
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: 'user', content: '只回复 OK' }],
      },
    },
    {
      id: 'json',
      label: 'JSON 模式',
      skipped: true,
      note: 'Anthropic Messages API 没有 response_format 参数',
    },
    {
      id: 'tools',
      label: '工具调用',
      body: {
        model,
        max_tokens: 16,
        temperature: 0,
        tools: [
          {
            name: 'ping',
            description: '连通性探测工具',
            input_schema: { type: 'object', properties: {} },
          },
        ],
        messages: [{ role: 'user', content: '请调用 ping 工具' }],
      },
    },
    {
      id: 'image',
      label: '图片输入',
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: IMAGE_PROMPT },
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/png', data: TINY_PNG },
              },
            ],
          },
        ],
      },
    },
    {
      id: 'stream',
      label: '流式输出',
      body: {
        model,
        max_tokens: 4,
        stream: true,
        messages: [{ role: 'user', content: '只回复 OK' }],
      },
    },
    {
      id: 'reasoning',
      label: '推理参数',
      skipped: true,
      note: 'Anthropic 通过 thinking 预算控制推理，未做探测',
    },
  ];
}

function responsesProbes(model: string): ProbeDefinition[] {
  return [
    {
      id: 'baseline',
      label: '文本对话',
      body: {
        model,
        input: '只回复 OK',
        max_output_tokens: 32,
      },
    },
    {
      id: 'json',
      label: 'JSON 模式',
      body: {
        model,
        input: '只输出 JSON：{"ok":true}',
        max_output_tokens: 64,
        text: { format: { type: 'json_object' } },
      },
    },
    {
      id: 'tools',
      label: '工具调用',
      body: {
        model,
        input: '请调用 ping 工具',
        max_output_tokens: 64,
        tools: [
          {
            type: 'function',
            name: 'ping',
            description: '连通性探测工具',
            parameters: { type: 'object', properties: {}, additionalProperties: false },
          },
        ],
      },
    },
    {
      id: 'image',
      label: '图片输入',
      body: {
        model,
        max_output_tokens: 32,
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: IMAGE_PROMPT },
              {
                type: 'input_image',
                image_url: `data:image/png;base64,${TINY_PNG}`,
              },
            ],
          },
        ],
      },
    },
    {
      id: 'stream',
      label: '流式输出',
      body: {
        model,
        input: '只回复 OK',
        max_output_tokens: 32,
        stream: true,
      },
    },
    {
      id: 'reasoning',
      label: '推理参数',
      body: {
        model,
        input: '只回复 OK',
        max_output_tokens: 64,
        reasoning: { effort: 'low' },
      },
    },
  ];
}

export function buildProbes(kind: ProviderKind, model: string): ProbeDefinition[] {
  if (kind === 'anthropic') return anthropicProbes(model);
  if (kind === 'openai-responses') return responsesProbes(model);
  return openaiProbes(model);
}

export function interpretProbe(
  id: ProbeId,
  result: TestResult,
): { supported: boolean | null; note?: string } {
  switch (id) {
    case 'baseline':
      return { supported: result.ok && Boolean(result.reply) };
    case 'json': {
      if (!result.ok) return { supported: false };
      try {
        JSON.parse(result.reply ?? '');
        return { supported: true };
      } catch {
        return { supported: false, note: '响应不是合法 JSON' };
      }
    }
    case 'tools':
      return { supported: result.ok };
    case 'image':
      return {
        supported: result.ok,
        ...(result.ok ? {} : { note: '模型或网关拒绝了图片输入' }),
      };
    case 'stream': {
      const body = result.responseBody ?? '';
      return { supported: result.ok && /(^|\n)data:/.test(body) };
    }
    case 'reasoning': {
      if (result.ok) return { supported: true, note: '参数被接受，但不保证实际生效' };
      if (result.status !== undefined && result.status >= 400 && result.status < 500) {
        return { supported: false };
      }
      return { supported: null };
    }
    default:
      return { supported: null };
  }
}
