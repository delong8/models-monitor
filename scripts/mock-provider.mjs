#!/usr/bin/env node
// Minimal OpenAI/Anthropic-compatible endpoint for trying the UI without a real API key.
// Usage: pnpm mock   (or: node scripts/mock-provider.mjs)
// Env: MOCK_PORT=4010, MOCK_DELAY_MS=0

import { createServer } from 'node:http';

const port = Number(process.env.MOCK_PORT ?? 4010);
const delayMs = Number(process.env.MOCK_DELAY_MS ?? 0);

const MODELS = ['mock-model', 'mock-chat-large', 'mock-reasoner', 'mock-embed', 'mock-reranker'];

function replyText(prompt) {
  const preview = String(prompt).slice(0, 40);
  return `OK（mock provider 已响应：${preview}）`;
}

function responsesPayload(model, text) {
  return {
    id: 'resp_mock',
    object: 'response',
    created_at: 1_700_000_000,
    status: 'completed',
    model,
    output: [
      {
        id: 'msg_mock',
        type: 'message',
        role: 'assistant',
        status: 'completed',
        content: [{ type: 'output_text', text, annotations: [] }],
      },
    ],
    usage: { input_tokens: 9, output_tokens: 12, total_tokens: 21 },
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  const send = (status, payload) => {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(JSON.stringify(payload));
  };

  const sendStream = (chunks) => {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    });
    for (const chunk of chunks) {
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    }
    res.end('data: [DONE]\n\n');
  };

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(200, { ok: true, service: 'mock-provider' });
  }

  const isChat = req.method === 'POST' && url.pathname.endsWith('/chat/completions');
  const isResponses = req.method === 'POST' && url.pathname.endsWith('/responses');
  const isMessages = req.method === 'POST' && url.pathname.endsWith('/messages');
  const isEmbeddings = req.method === 'POST' && url.pathname.endsWith('/embeddings');
  const isRerank = req.method === 'POST' && url.pathname.endsWith('/rerank');
  const isModels = req.method === 'GET' && url.pathname.endsWith('/models');
  if (!isChat && !isResponses && !isMessages && !isEmbeddings && !isRerank && !isModels) {
    return send(404, { error: { message: `mock 未实现：${req.method} ${url.pathname}` } });
  }

  if (!req.headers.authorization && !req.headers['x-api-key']) {
    return send(401, { error: { message: '缺少认证信息（mock 要求随便填一个 API Key）' } });
  }

  if (isModels) {
    return send(200, {
      object: 'list',
      data: MODELS.map((id) => ({ id, object: 'model', created: 1_700_000_000, owned_by: 'mock' })),
    });
  }

  let raw = '';
  for await (const chunk of req) raw += chunk;

  let body = {};
  try {
    body = JSON.parse(raw);
  } catch {
    return send(400, { error: { message: '请求体不是合法 JSON' } });
  }

  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const firstContent = messages[0]?.content;

  const responseInput = body?.input;
  const responseParts = Array.isArray(responseInput)
    ? responseInput.flatMap((item) => (Array.isArray(item?.content) ? item.content : []))
    : [];
  const responsePrompt =
    typeof responseInput === 'string'
      ? responseInput
      : responseParts
          .filter((part) => typeof part?.text === 'string')
          .map((part) => part.text)
          .join(' ');
  const responseImage = responseParts.some((part) => part?.type === 'input_image');

  const isImageInput =
    responseImage ||
    (Array.isArray(firstContent) &&
      firstContent.some((part) => part?.type === 'image_url' || part?.type === 'image'));
  const wantsJson =
    body?.response_format?.type === 'json_object' ||
    body?.text?.format?.type === 'json_object' ||
    body?.text?.format?.type === 'json_schema';
  const prompt = typeof firstContent === 'string' ? firstContent : isResponses ? responsePrompt : '';
  const contentText = isImageInput
    ? '红色'
    : wantsJson
      ? '{"ok":true}'
      : replyText(prompt);
  const model = body?.model ?? 'mock-model';

  if (body?.stream === true) {
    if (isMessages) {
      return sendStream([
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'text_delta', text: contentText },
        },
      ]);
    }
    if (isResponses) {
      return sendStream([
        {
          type: 'response.output_text.delta',
          item_id: 'msg_mock',
          output_index: 0,
          content_index: 0,
          delta: contentText,
        },
        { type: 'response.completed', response: responsesPayload(model, contentText) },
      ]);
    }
    return sendStream([
      {
        id: 'chatcmpl_mock',
        object: 'chat.completion.chunk',
        model,
        choices: [{ index: 0, delta: { content: contentText }, finish_reason: 'stop' }],
      },
    ]);
  }

  if (isEmbeddings) {
    return send(200, {
      object: 'list',
      model,
      data: [{ object: 'embedding', index: 0, embedding: [0.0123, -0.0456, 0.0789, 0.0321, -0.0654, 0.0987, 0.0219, -0.0432] }],
      usage: { prompt_tokens: 5, total_tokens: 5 },
    });
  }

  if (isRerank) {
    return send(200, {
      model,
      results: [
        { index: 0, relevance_score: 0.9312, document: { text: body?.documents?.[0] ?? '' } },
        { index: 1, relevance_score: 0.4876, document: { text: body?.documents?.[1] ?? '' } },
      ],
      usage: { total_tokens: 12 },
    });
  }

  if (isMessages) {
    return send(200, {
      id: 'msg_mock',
      type: 'message',
      role: 'assistant',
      model,
      content: [{ type: 'text', text: contentText }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 9, output_tokens: 12 },
    });
  }

  if (isResponses) {
    return send(200, responsesPayload(model, contentText));
  }

  return send(200, {
    id: 'chatcmpl_mock',
    object: 'chat.completion',
    model,
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content: contentText },
        finish_reason: 'stop',
      },
    ],
    usage: { prompt_tokens: 9, completion_tokens: 12, total_tokens: 21 },
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`mock provider listening on http://127.0.0.1:${port}/v1`);
});
