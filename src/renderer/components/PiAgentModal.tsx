import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n';
import type {
  McpServerConfig,
  PiAgentConfig,
  PiAgentHistoryMessage,
  PiAgentHttpEvent,
  PiAgentHttpRecord,
  PiAgentHttpSummary,
  PiAgentStreamEvent,
  PublicProvider,
} from '../types';
import { formatShortTime } from '../utils';
import { PiAgentHttpDetail } from './PiAgentHttpDetail';

interface PiAgentModalProps {
  config: PiAgentConfig;
  providers: PublicProvider[];
  mcpServers: McpServerConfig[];
  onClose: () => void;
  onOpenSettings: () => void;
  onConfigChange: (config: PiAgentConfig) => Promise<void>;
}

interface ChatTool {
  id: string;
  label: string;
  serverName: string;
  status: 'running' | 'ok' | 'error';
  durationMs?: number;
  message?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tools: ChatTool[];
  warnings: string[];
  error?: string;
  stopped?: boolean;
  streaming?: boolean;
  usage?: { input: number; output: number; total: number };
}

interface ModelChoice {
  value: string;
  providerId: string;
  model: string;
  label: string;
}

const TRANSPORT_LABEL: Record<McpServerConfig['transport'], string> = {
  stdio: 'stdio',
  sse: 'SSE',
  http: 'HTTP',
};

function mcpServerLocation(server: McpServerConfig): string {
  return server.transport === 'stdio'
    ? [server.command, ...server.args].filter(Boolean).join(' ')
    : server.url;
}

function modelChoiceValue(providerId: string, model: string): string {
  return JSON.stringify([providerId, model]);
}

let messageSeq = 0;
const MAX_HISTORY_MESSAGES = 60;
const MAX_HISTORY_CHARS = 300_000;
const MAX_HISTORY_ITEM_CHARS = 50_000;
const MAX_INPUT_CHARS = 100_000;
const MAX_HTTP_RECORDS = 50;

function nextId(prefix: string): string {
  messageSeq += 1;
  return prefix + '-' + Date.now() + '-' + messageSeq;
}

function httpRequestPath(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    return url.pathname + (url.search || '');
  } catch {
    return rawUrl;
  }
}

function parseSseBlock(block: string): string | null {
  const lines = block.split(/\r?\n/);
  const data: string[] = [];
  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    data.push(line.slice(5).replace(/^\s/, ''));
  }
  return data.length > 0 ? data.join('\n') : null;
}

async function readEventStream(
  response: Response,
  onEvent: (event: PiAgentStreamEvent) => void,
  emptyError: string,
): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error(emptyError);
  const decoder = new TextDecoder();
  let buffer = '';

  const consume = (text: string) => {
    buffer += text;
    while (true) {
      const match = /\r?\n\r?\n/.exec(buffer);
      if (!match) break;
      const block = buffer.slice(0, match.index);
      buffer = buffer.slice(match.index + match[0].length);
      const data = parseSseBlock(block);
      if (!data) continue;
      try {
        onEvent(JSON.parse(data) as PiAgentStreamEvent);
      } catch {
        // Ignore malformed keep-alive or partial data.
      }
    }
  };

  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      consume(decoder.decode(chunk.value, { stream: true }));
    }
    consume(decoder.decode());
    const rest = parseSseBlock(buffer);
    if (rest) {
      try {
        onEvent(JSON.parse(rest) as PiAgentStreamEvent);
      } catch {
        // Ignore an incomplete trailing event.
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function PiAgentModal(props: PiAgentModalProps) {
  const { t, language } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [savingModel, setSavingModel] = useState(false);
  const [stage, setStage] = useState<'mcp' | null>(null);
  const [httpRecords, setHttpRecords] = useState<PiAgentHttpSummary[]>([]);
  const [httpDetail, setHttpDetail] = useState<PiAgentHttpRecord | null>(null);
  const [httpError, setHttpError] = useState('');
  const [httpClearing, setHttpClearing] = useState(false);
  const httpDetailRef = useRef<PiAgentHttpRecord | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  const provider = useMemo(
    () => props.providers.find((entry) => entry.id === props.config.providerId) ?? null,
    [props.providers, props.config.providerId],
  );
  const configured = Boolean(provider && props.config.model);
  const selectedMcp = useMemo(
    () => {
      const byId = new Map(props.mcpServers.map((server) => [server.id, server]));
      return props.config.mcpServerIds
        .map((id) => byId.get(id))
        .filter((server): server is McpServerConfig => Boolean(server));
    },
    [props.mcpServers, props.config.mcpServerIds],
  );
  const modelChoices = useMemo(() => {
    const choices: ModelChoice[] = [];
    for (const entry of props.providers) {
      for (const model of entry.models) {
        choices.push({
          value: modelChoiceValue(entry.id, model.name),
          providerId: entry.id,
          model: model.name,
          label: t('piAgent.config', { provider: entry.name, model: model.name }),
        });
      }
    }
    // Keep a configured model selectable when it is no longer in the provider list.
    if (
      provider &&
      props.config.model &&
      !choices.some(
        (choice) =>
          choice.providerId === provider.id && choice.model === props.config.model,
      )
    ) {
      choices.unshift({
        value: modelChoiceValue(provider.id, props.config.model),
        providerId: provider.id,
        model: props.config.model,
        label: t('piAgent.config', { provider: provider.name, model: props.config.model }),
      });
    }
    return choices;
  }, [props.providers, props.config.model, provider, t]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const loadHttpDetail = useCallback(
    async (id: string) => {
      try {
        const response = await api<{ record: PiAgentHttpRecord }>(
          '/api/pi-agent/http-history/' + encodeURIComponent(id),
        );
        if (!mountedRef.current) return;
        httpDetailRef.current = response.record;
        setHttpDetail(response.record);
        setHttpError('');
      } catch (error) {
        if (!mountedRef.current) return;
        setHttpError(t('piAgent.http.loadFailed', { error: errorMessage(error) }));
      }
    },
    [t],
  );

  const applyHttpEvent = useCallback(
    (event: PiAgentHttpEvent) => {
      if (event.type === 'snapshot') {
        setHttpRecords(event.records);
        return;
      }
      if (event.type === 'record_start') {
        setHttpRecords((prev) =>
          [event.record, ...prev.filter((entry) => entry.id !== event.record.id)].slice(
            0,
            MAX_HTTP_RECORDS,
          ),
        );
        return;
      }
      if (event.type === 'record_status' || event.type === 'record_end') {
        const summary = event.record;
        setHttpRecords((prev) =>
          prev.map((entry) => (entry.id === summary.id ? summary : entry)),
        );
        const detail = httpDetailRef.current;
        if (!detail || detail.id !== summary.id) return;
        const next: PiAgentHttpRecord = { ...detail, ...summary };
        httpDetailRef.current = next;
        setHttpDetail(next);
        return;
      }
      if (event.type === 'record_delta') {
        setHttpRecords((prev) =>
          prev.map((entry) =>
            entry.id === event.id
              ? { ...entry, responseChars: event.responseChars, state: 'streaming' }
              : entry,
          ),
        );
        const detail = httpDetailRef.current;
        if (!detail || detail.id !== event.id) return;
        if (event.offset === detail.responseBody.length) {
          const next: PiAgentHttpRecord = {
            ...detail,
            responseBody: detail.responseBody + event.delta,
            responseChars: event.responseChars,
            responseBodyTruncated:
              detail.responseBodyTruncated ||
              (event.delta.length === 0 && event.responseChars > detail.responseChars),
          };
          httpDetailRef.current = next;
          setHttpDetail(next);
        } else {
          void loadHttpDetail(event.id);
        }
        return;
      }
      if (event.type === 'cleared') {
        setHttpRecords([]);
        httpDetailRef.current = null;
        setHttpDetail(null);
      }
    },
    [loadHttpDetail],
  );

  useEffect(() => {
    const source = new EventSource('/api/pi-agent/http-history/events');
    source.onmessage = (event) => {
      if (!mountedRef.current) return;
      let data: PiAgentHttpEvent;
      try {
        data = JSON.parse(event.data) as PiAgentHttpEvent;
      } catch {
        return;
      }
      applyHttpEvent(data);
    };
    return () => source.close();
  }, [applyHttpEvent]);

  const clearHttp = async () => {
    if (httpClearing || httpRecords.length === 0) return;
    setHttpClearing(true);
    try {
      await api('/api/pi-agent/http-history', { method: 'DELETE' });
      if (!mountedRef.current) return;
      setHttpRecords([]);
      httpDetailRef.current = null;
      setHttpDetail(null);
      setHttpError('');
    } catch (error) {
      if (mountedRef.current) {
        setHttpError(t('piAgent.http.clearFailed', { error: errorMessage(error) }));
      }
    } finally {
      if (mountedRef.current) setHttpClearing(false);
    }
  };

  const closeHttpDetail = () => {
    httpDetailRef.current = null;
    setHttpDetail(null);
  };

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, stage]);

  const updateAssistant = (id: string, patch: Partial<ChatMessage>) => {
    if (!mountedRef.current) return;
    setMessages((prev) =>
      prev.map((message) => (message.id === id ? { ...message, ...patch } : message)),
    );
  };

  const updateTool = (messageId: string, toolId: string, patch: Partial<ChatTool>) => {
    if (!mountedRef.current) return;
    setMessages((prev) =>
      prev.map((message) => {
        if (message.id !== messageId) return message;
        return {
          ...message,
          tools: message.tools.map((tool) =>
            tool.id === toolId ? { ...tool, ...patch } : tool,
          ),
        };
      }),
    );
  };

  const addTool = (messageId: string, tool: ChatTool) => {
    if (!mountedRef.current) return;
    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId
          ? { ...message, tools: [...message.tools, tool] }
          : message,
      ),
    );
  };

  const send = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming || savingModel) return;
    if (!configured || !provider) return;

    const history: PiAgentHistoryMessage[] = [];
    let historyBudget = MAX_HISTORY_CHARS;
    // Keep the newest messages first while trimming to the server's body limit.
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (history.length >= MAX_HISTORY_MESSAGES || historyBudget <= 0) break;
      const message = messages[index];
      const content = message.content.trim();
      if (!content) continue;
      const slice = content.slice(0, Math.min(MAX_HISTORY_ITEM_CHARS, historyBudget));
      if (!slice) continue;
      history.push({ role: message.role, content: slice });
      historyBudget -= slice.length;
    }
    history.reverse();

    const assistantId = nextId('assistant');
    setMessages((prev) => [
      ...prev,
      {
        id: nextId('user'),
        role: 'user',
        content: text,
        tools: [],
        warnings: [],
      },
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        tools: [],
        warnings: [],
        streaming: true,
      },
    ]);
    // A macro click sends its own text; keep any draft the user was typing.
    if (textOverride === undefined) setInput('');
    setStreaming(true);
    setStage('mcp');

    const controller = new AbortController();
    abortRef.current = controller;
    let content = '';
    let failed = false;

    try {
      const response = await fetch('/api/pi-agent/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          'Accept-Language': language,
        },
        body: JSON.stringify({ message: text, history }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const raw = await response.text();
        let detail = '';
        try {
          const parsed = JSON.parse(raw) as { error?: unknown };
          detail = typeof parsed.error === 'string' ? parsed.error : '';
        } catch {
          detail = raw;
        }
        throw new Error(detail || t('piAgent.httpError', { status: response.status }));
      }

      await readEventStream(response, (event) => {
        if (!mountedRef.current) return;
        if (event.type === 'status') {
          setStage(event.stage);
          return;
        }
        if (event.type === 'warning') {
          setMessages((prev) =>
            prev.map((message) => {
              if (message.id !== assistantId) return message;
              return { ...message, warnings: [...message.warnings, event.message] };
            }),
          );
          return;
        }
        if (event.type === 'text_delta') {
          content += event.delta;
          setStage(null);
          updateAssistant(assistantId, { content });
          return;
        }
        if (event.type === 'tool_start') {
          setStage(null);
          addTool(assistantId, {
            id: event.callId,
            label: event.label,
            serverName: event.serverName,
            status: 'running',
          });
          return;
        }
        if (event.type === 'tool_end') {
          const patch: Partial<ChatTool> = {
            status: event.ok ? 'ok' : 'error',
          };
          if (event.durationMs !== undefined) patch.durationMs = event.durationMs;
          if (event.message) patch.message = event.message;
          updateTool(assistantId, event.callId, patch);
          return;
        }
        if (event.type === 'done') {
          content = event.text || content;
          updateAssistant(assistantId, {
            content: content.trim() ? content : t('piAgent.emptyReply'),
            streaming: false,
            ...(event.usage ? { usage: event.usage } : {}),
          });
          setStage(null);
          return;
        }
        if (event.type === 'error') {
          failed = true;
          updateAssistant(assistantId, {
            error: event.message,
            streaming: false,
          });
          setStage(null);
        }
      }, t('piAgent.emptyStream'));

      if (!failed) {
        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantId ? { ...message, streaming: false } : message,
          ),
        );
      }
    } catch (error) {
      if (controller.signal.aborted) {
        updateAssistant(assistantId, { streaming: false, stopped: true });
      } else {
        updateAssistant(assistantId, {
          streaming: false,
          error: t('piAgent.streamFailed', { error: errorMessage(error) }),
        });
      }
    } finally {
      if (mountedRef.current) {
        setStreaming(false);
        setStage(null);
        abortRef.current = null;
      }
    }
  };

  const stop = () => {
    abortRef.current?.abort();
  };

  const changeModel = async (value: string) => {
    if (!value || value === modelChoiceValue(props.config.providerId ?? '', props.config.model)) {
      return;
    }
    const choice = modelChoices.find((entry) => entry.value === value);
    if (!choice) return;
    setSavingModel(true);
    try {
      await props.onConfigChange({
        ...props.config,
        providerId: choice.providerId,
        model: choice.model,
      });
    } finally {
      if (mountedRef.current) setSavingModel(false);
    }
  };

  const clear = () => {
    if (streaming) return;
    setMessages([]);
    setStage(null);
  };

  const modelLabel = configured
    ? t('piAgent.config', { provider: provider?.name ?? '', model: props.config.model })
    : t('piAgent.sidebarUnconfigured');
  const currentModelValue = configured
    ? modelChoiceValue(props.config.providerId ?? '', props.config.model)
    : '';

  return (
    <div
      id="pi-agent-modal"
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pi-agent-title"
    >
      <div className="modal-backdrop" onClick={props.onClose} />
      <div className="modal-card pi-agent-card">
        <div className="modal-head pi-agent-head">
          <div className="pi-agent-heading">
            <h2 id="pi-agent-title">
              <span className="pi-agent-mark" aria-hidden="true">
                π
              </span>
              {t('piAgent.title')}
            </h2>
            <p className="modal-sub">{t('piAgent.sub')}</p>
            <div className="pi-agent-meta">
              {modelChoices.length > 0 ? (
                <label
                  className={
                    'pi-agent-meta-item pi-agent-meta-model' +
                    (configured ? '' : ' muted') +
                    (streaming || savingModel ? ' busy' : '')
                  }
                  title={
                    streaming || savingModel
                      ? t('piAgent.switchModelBusy')
                      : t('piAgent.switchModelHint')
                  }
                >
                  <span className="pi-agent-meta-label">{t('piAgent.modelLabel')}</span>
                  <select
                    id="pi-agent-quick-model"
                    className="pi-agent-model-select"
                    value={currentModelValue}
                    disabled={streaming || savingModel}
                    onChange={(event) => {
                      void changeModel(event.target.value);
                    }}
                  >
                    {configured ? null : (
                      <option value="">{t('settings.piAgentModelPlaceholder')}</option>
                    )}
                    {modelChoices.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                  <span className="pi-agent-model-caret" aria-hidden="true">
                    ▾
                  </span>
                </label>
              ) : (
                <span
                  className={'pi-agent-meta-item' + (configured ? '' : ' muted')}
                  title={modelLabel}
                >
                  <span className="pi-agent-meta-label">{t('piAgent.modelLabel')}</span>
                  <span className="pi-agent-meta-value">{modelLabel}</span>
                </span>
              )}
            </div>
          </div>
          <div className="pi-agent-head-actions">
            <button
              id="btn-clear-pi-agent"
              className="btn btn-sm"
              type="button"
              disabled={messages.length === 0 || streaming}
              onClick={clear}
            >
              {t('piAgent.clear')}
            </button>
            <button
              id="btn-close-pi-agent"
              className="btn btn-sm"
              type="button"
              onClick={props.onClose}
            >
              {t('common.close')}
            </button>
          </div>
        </div>

        <div className="pi-agent-body">
          <div className="pi-agent-main">
            <section className="pi-agent-mcp-bar" aria-label={t('piAgent.mcpLabel')}>
              <div className="pi-agent-mcp-bar-head">
                <span className="pi-agent-meta-label">{t('piAgent.mcpLabel')}</span>
                {selectedMcp.length > 0 ? (
                  <span className="pi-agent-mcp-count">
                    {t('piAgent.mcpActive', { count: selectedMcp.length })}
                  </span>
                ) : null}
              </div>
              {selectedMcp.length > 0 ? (
                <div className="pi-agent-mcp-grid">
                  {selectedMcp.map((server) => {
                    const location = mcpServerLocation(server);
                    const detail = server.description || location;
                    const title = [server.description, location].filter(Boolean).join('\n');
                    return (
                      <div
                        className="pi-agent-mcp-card"
                        key={server.id}
                        title={title || server.name}
                      >
                        <div className="pi-agent-mcp-card-top">
                          <span className={`mcp-transport ${server.transport}`}>
                            {TRANSPORT_LABEL[server.transport]}
                          </span>
                          <span className="pi-agent-mcp-card-name">{server.name}</span>
                        </div>
                        {detail ? (
                          <span
                            className={
                              'pi-agent-mcp-card-sub' + (server.description ? '' : ' code')
                            }
                          >
                            {detail}
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <span className="pi-agent-mcp-empty">{t('piAgent.mcpNoneEnabled')}</span>
              )}
            </section>

            {!configured ? (
              <div className="pi-agent-config-banner">
                <div>
                  <strong>{t('piAgent.notConfiguredTitle')}</strong>
                  <p>{t('piAgent.notConfiguredBody')}</p>
                </div>
                <button
                  id="btn-pi-agent-settings"
                  className="btn btn-primary"
                  type="button"
                  onClick={props.onOpenSettings}
                >
                  {t('piAgent.openSettings')}
                </button>
              </div>
            ) : null}

            <div className="pi-agent-messages" ref={scrollRef} aria-live="polite">
              {configured && messages.length === 0 ? (
                <div className="pi-agent-empty">
                  <span className="pi-agent-empty-mark" aria-hidden="true">
                    π
                  </span>
                  <h3>{t('piAgent.emptyTitle')}</h3>
                  <p>{t('piAgent.emptyBody')}</p>
                  {selectedMcp.length === 0 ? <p>{t('piAgent.noMcp')}</p> : null}
                </div>
              ) : null}

              {messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    'pi-agent-message ' +
                    message.role +
                    (message.streaming ? ' streaming' : '')
                  }
                >
                  <div className="pi-agent-message-role">
                    {message.role === 'user' ? t('piAgent.you') : t('piAgent.assistant')}
                  </div>
                  <div className="pi-agent-bubble">
                    {message.content ? (
                      <div className="pi-agent-text">{message.content}</div>
                    ) : null}

                    {message.streaming && !message.content ? (
                      <div className="pi-agent-pending">
                        {stage === 'mcp' ? (
                          <span>{t('piAgent.mcpStage')}</span>
                        ) : (
                          <span className="pi-agent-typing" aria-label={t('piAgent.thinking')}>
                            <i />
                            <i />
                            <i />
                          </span>
                        )}
                      </div>
                    ) : null}

                    {message.tools.length > 0 ? (
                      <div className="pi-agent-tools">
                        {message.tools.map((tool) => (
                          <div
                            key={tool.id}
                            className={'pi-agent-tool ' + tool.status}
                            title={tool.message ?? tool.label}
                          >
                            <span className="pi-agent-tool-dot" />
                            <span className="pi-agent-tool-label">{tool.label}</span>
                            <span className="pi-agent-tool-status">
                              {tool.status === 'running'
                                ? t('piAgent.toolRunning')
                                : tool.status === 'ok'
                                  ? t('piAgent.toolOk')
                                  : t('piAgent.toolFailed')}
                            </span>
                            {tool.durationMs !== undefined ? (
                              <span className="pi-agent-tool-time">{tool.durationMs} ms</span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {message.warnings.map((warning, index) => (
                      <p className="pi-agent-warning" key={message.id + '-warn-' + index}>
                        <strong>{t('piAgent.warning')}:</strong> {warning}
                      </p>
                    ))}

                    {message.error ? <p className="pi-agent-error">{message.error}</p> : null}

                    {message.stopped ? (
                      <p className="pi-agent-stopped">{t('piAgent.stopped')}</p>
                    ) : null}

                    {message.role === 'assistant' && message.usage ? (
                      <p className="pi-agent-usage">
                        {t('piAgent.usage', {
                          input: message.usage.input,
                          output: message.usage.output,
                        })}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
              <div className="pi-agent-scroll-anchor" />
            </div>

            <div className="pi-agent-compose">
              {props.config.macroPrompts.length > 0 ? (
                <div
                  className="pi-agent-macros"
                  role="group"
                  aria-label={t('piAgent.macroLabel')}
                >
                  {props.config.macroPrompts.map((macro) => (
                    <button
                      key={macro.id}
                      className="pi-agent-macro"
                      type="button"
                      title={macro.prompt}
                      disabled={!configured || streaming || savingModel}
                      onClick={() => void send(macro.prompt)}
                    >
                      {macro.title}
                    </button>
                  ))}
                </div>
              ) : null}
              <textarea
                id="pi-agent-input"
                value={input}
                rows={3}
                maxLength={MAX_INPUT_CHARS}
                disabled={!configured}
                placeholder={t('piAgent.placeholder')}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.shiftKey) return;
                  if (event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  void send();
                }}
              />
              <div className="pi-agent-compose-foot">
                <span className="pi-agent-hint">{t('piAgent.enterHint')}</span>
                {streaming ? (
                  <button
                    id="btn-stop-pi-agent"
                    className="btn btn-sm"
                    type="button"
                    onClick={stop}
                  >
                    {t('piAgent.stop')}
                  </button>
                ) : (
                  <button
                    id="btn-send-pi-agent"
                    className="btn btn-primary"
                    type="button"
                    disabled={!configured || !input.trim() || savingModel}
                    onClick={() => void send()}
                  >
                    {t('piAgent.send')}
                  </button>
                )}
              </div>
            </div>
          </div>

          <aside className="pi-agent-http" aria-label={t('piAgent.http.title')}>
            <div className="pi-agent-http-head">
              <div className="pi-agent-http-title">
                <h3>{t('piAgent.http.title')}</h3>
                <span className="pi-agent-http-count">
                  {t('piAgent.http.count', { count: httpRecords.length })}
                </span>
              </div>
              <button
                id="btn-clear-pi-agent-http"
                className="btn btn-sm btn-danger"
                type="button"
                title={t('piAgent.http.clearTitle')}
                disabled={httpRecords.length === 0 || httpClearing}
                onClick={() => void clearHttp()}
              >
                {t('piAgent.http.clear')}
              </button>
            </div>

            <div className="pi-agent-http-list">
              {httpRecords.length === 0 ? (
                <p className="pi-agent-http-empty">{t('piAgent.http.empty')}</p>
              ) : (
                httpRecords.map((record) => (
                  <button
                    key={record.id}
                    className={'pi-agent-http-item ' + record.state}
                    type="button"
                    title={t('piAgent.http.viewDetail')}
                    onClick={() => void loadHttpDetail(record.id)}
                  >
                    <span className="pi-agent-http-item-top">
                      <span className="pi-agent-http-method">{record.method}</span>
                      <span className="pi-agent-http-path" title={record.url}>
                        {httpRequestPath(record.url)}
                      </span>
                    </span>
                    <span className="pi-agent-http-item-meta">
                      <span className={'pi-agent-http-state ' + record.state}>
                        {record.state === 'streaming'
                          ? t('piAgent.http.streaming')
                          : record.state === 'done'
                            ? t('piAgent.http.done')
                            : t('piAgent.http.error')}
                      </span>
                      <time>{formatShortTime(record.startedAt)}</time>
                      {record.status !== undefined ? <span>HTTP {record.status}</span> : null}
                      {record.durationMs !== undefined ? (
                        <span>{record.durationMs} ms</span>
                      ) : null}
                    </span>
                  </button>
                ))
              )}
            </div>

            {httpError ? <p className="pi-agent-http-error">{httpError}</p> : null}
          </aside>
        </div>
      </div>
      {httpDetail ? (
        <PiAgentHttpDetail record={httpDetail} onClose={closeHttpDetail} />
      ) : null}
    </div>
  );
}

