import type { ProviderKind, TestResult } from '../types.js';
import { t } from '../i18n.js';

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

function imagePrompt(): string {
  return t('probe.prompt.image');
}

function openaiProbes(model: string): ProbeDefinition[] {
  return [
    {
      id: 'baseline',
      label: t('probe.label.baseline'),
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: 'user', content: t('probe.prompt.ok') }],
      },
    },
    {
      id: 'json',
      label: t('probe.label.json'),
      body: {
        model,
        max_tokens: 16,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: t('probe.prompt.json') }],
      },
    },
    {
      id: 'tools',
      label: t('probe.label.tools'),
      body: {
        model,
        max_tokens: 16,
        temperature: 0,
        tools: [
          {
            type: 'function',
            function: {
              name: 'ping',
              description: t('probe.toolDescription'),
              parameters: { type: 'object', properties: {}, additionalProperties: false },
            },
          },
        ],
        messages: [{ role: 'user', content: t('probe.prompt.tools') }],
      },
    },
    {
      id: 'image',
      label: t('probe.label.image'),
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: imagePrompt() },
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
      label: t('probe.label.stream'),
      body: {
        model,
        max_tokens: 4,
        stream: true,
        messages: [{ role: 'user', content: t('probe.prompt.ok') }],
      },
    },
    {
      id: 'reasoning',
      label: t('probe.label.reasoning'),
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        reasoning_effort: 'low',
        messages: [{ role: 'user', content: t('probe.prompt.ok') }],
      },
    },
  ];
}

function anthropicProbes(model: string): ProbeDefinition[] {
  return [
    {
      id: 'baseline',
      label: t('probe.label.baseline'),
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: 'user', content: t('probe.prompt.ok') }],
      },
    },
    {
      id: 'json',
      label: t('probe.label.json'),
      skipped: true,
      note: t('probe.note.anthropicJson'),
    },
    {
      id: 'tools',
      label: t('probe.label.tools'),
      body: {
        model,
        max_tokens: 16,
        temperature: 0,
        tools: [
          {
            name: 'ping',
            description: t('probe.toolDescription'),
            input_schema: { type: 'object', properties: {} },
          },
        ],
        messages: [{ role: 'user', content: t('probe.prompt.tools') }],
      },
    },
    {
      id: 'image',
      label: t('probe.label.image'),
      body: {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: imagePrompt() },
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
      label: t('probe.label.stream'),
      body: {
        model,
        max_tokens: 4,
        stream: true,
        messages: [{ role: 'user', content: t('probe.prompt.ok') }],
      },
    },
    {
      id: 'reasoning',
      label: t('probe.label.reasoning'),
      skipped: true,
      note: t('probe.note.anthropicReasoning'),
    },
  ];
}

function responsesProbes(model: string): ProbeDefinition[] {
  return [
    {
      id: 'baseline',
      label: t('probe.label.baseline'),
      body: {
        model,
        input: t('probe.prompt.ok'),
        max_output_tokens: 32,
      },
    },
    {
      id: 'json',
      label: t('probe.label.json'),
      body: {
        model,
        input: t('probe.prompt.json'),
        max_output_tokens: 64,
        text: { format: { type: 'json_object' } },
      },
    },
    {
      id: 'tools',
      label: t('probe.label.tools'),
      body: {
        model,
        input: t('probe.prompt.tools'),
        max_output_tokens: 64,
        tools: [
          {
            type: 'function',
            name: 'ping',
            description: t('probe.toolDescription'),
            parameters: { type: 'object', properties: {}, additionalProperties: false },
          },
        ],
      },
    },
    {
      id: 'image',
      label: t('probe.label.image'),
      body: {
        model,
        max_output_tokens: 32,
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: imagePrompt() },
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
      label: t('probe.label.stream'),
      body: {
        model,
        input: t('probe.prompt.ok'),
        max_output_tokens: 32,
        stream: true,
      },
    },
    {
      id: 'reasoning',
      label: t('probe.label.reasoning'),
      body: {
        model,
        input: t('probe.prompt.ok'),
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
        return { supported: false, note: t('probe.note.jsonInvalid') };
      }
    }
    case 'tools':
      return { supported: result.ok };
    case 'image':
      return {
        supported: result.ok,
        ...(result.ok ? {} : { note: t('probe.note.imageRejected') }),
      };
    case 'stream': {
      const body = result.responseBody ?? '';
      return { supported: result.ok && /(^|\n)data:/.test(body) };
    }
    case 'reasoning': {
      if (result.ok) return { supported: true, note: t('probe.note.reasoningAccepted') };
      if (result.status !== undefined && result.status >= 400 && result.status < 500) {
        return { supported: false };
      }
      return { supported: null };
    }
    default:
      return { supported: null };
  }
}
