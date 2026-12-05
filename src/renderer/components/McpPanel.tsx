import { useEffect } from 'react';
import type { McpCallRecord, McpServerConfig } from '../types';
import { formatRelative, formatTime } from '../utils';
import { useI18n } from '../i18n';

interface McpPanelProps {
  server: McpServerConfig | null;
  method: string;
  paramsText: string;
  timeoutMs: number;
  testing: boolean;
  result: McpCallRecord | null;
  onMethodChange: (value: string) => void;
  onParamsChange: (value: string) => void;
  onTimeoutChange: (value: number) => void;
  onTest: () => void;
  onEdit: () => void;
  onNew: () => void;
}

const TRANSPORT_LABEL: Record<McpServerConfig['transport'], string> = {
  stdio: 'stdio',
  sse: 'SSE',
  http: 'HTTP',
};

const METHOD_PRESETS = ['initialize', 'tools/list', 'tools/call', 'resources/list', 'ping'];

function jsonText(value: unknown): string {
  if (value === undefined) return '';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function McpResultCard({ record }: { record: McpCallRecord }) {
  const { t } = useI18n();
  const handshake = record.handshake;
  const resultText = jsonText(record.result);

  return (
    <div className={`mcp-result ${record.ok ? 'ok' : 'fail'}`} id="mcp-test-result" aria-live="polite">
      <div className="result-head">
        <span className="result-icon">{record.ok ? '✓' : '✕'}</span>
        <div className="result-title">
          <strong>{record.ok ? t('mcpPanel.resultOk') : t('mcpPanel.resultFail')}</strong>
          <span>
            {record.method} · {formatTime(record.testedAt)}
          </span>
        </div>
        <span className="latency-chip">{Number(record.latencyMs) || 0} ms</span>
      </div>

      <div className="result-meta">
        {record.status ? (
          <span>HTTP {record.status}</span>
        ) : (
          <span>{record.request?.transport ?? 'stdio'}</span>
        )}
        {handshake ? (
          <span>
            initialize {handshake.ok ? t('mcpPanel.handshakeOk') : t('mcpPanel.handshakeFail')}
            {handshake.protocolVersion ? ` · ${handshake.protocolVersion}` : ''}
          </span>
        ) : null}
        {handshake?.sessionId ? (
          <span>{t('mcpPanel.session', { id: handshake.sessionId.slice(0, 12) })}</span>
        ) : null}
      </div>

      {record.error ? <p className="error-text">{record.error}</p> : null}

      {resultText ? (
        <pre className="reply mcp-result-json">{resultText}</pre>
      ) : record.ok ? (
        <p className="detail-note">{t('mcpPanel.noResult')}</p>
      ) : null}

      {record.responseBody ? (
        <details className="mcp-raw-response">
          <summary>
            {t('mcpPanel.rawResponse')}
            {record.responseTruncated ? t('mcpPanel.truncated') : ''}
          </summary>
          <pre>{record.responseBody}</pre>
        </details>
      ) : null}
    </div>
  );
}

export function McpPanel(props: McpPanelProps) {
  const { t } = useI18n();
  const { server } = props;

  useEffect(() => {
    if (!props.testing && !props.result) return;
    document
      .getElementById('mcp-test-result')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [props.testing, props.result]);

  if (!server) {
    return (
      <section className="panel mcp-panel">
        <div className="panel-head">
          <h2>{t('mcpPanel.title')}</h2>
        </div>
        <div id="mcp-panel-empty" className="empty-state">
          <p>{t('mcpPanel.emptyTitle')}</p>
          <p className="muted">{t('mcpPanel.emptyHint')}</p>
          <button className="btn btn-sm" type="button" onClick={props.onNew}>
            {t('mcpPanel.new')}
          </button>
        </div>
      </section>
    );
  }

  const commandText =
    server.transport === 'stdio'
      ? [server.command, ...server.args].filter(Boolean).join(' ')
      : server.url;
  const envKeys = Object.keys(server.env);
  const headerKeys = Object.keys(server.headers);

  return (
    <section className="panel mcp-panel">
      <div className="panel-head">
        <h2>{t('mcpPanel.title')}</h2>
        <span className={`mcp-transport ${server.transport}`}>
          {TRANSPORT_LABEL[server.transport]}
        </span>
        <button id="btn-edit-mcp-panel" className="btn btn-sm" type="button" onClick={props.onEdit}>
          {t('mcpPanel.edit')}
        </button>
      </div>
      <p id="mcp-panel-sub" className="panel-sub">
        {server.name}
        {server.description ? ` · ${server.description}` : ''}
      </p>

      <div className="mcp-panel-body">
        <section className="mcp-info-card">
          <div className="mcp-info-head">
            <strong>
              {server.transport === 'stdio' ? t('mcpPanel.localProcess') : t('mcpPanel.remoteService')}
            </strong>
            <span className="detail-note">
              {t('mcpPanel.updated', { time: formatRelative(server.updatedAt) })}
            </span>
          </div>

          <dl className="detail-grid mcp-info-grid">
            <dt>{server.transport === 'stdio' ? t('mcpPanel.command') : t('mcpPanel.url')}</dt>
            <dd>
              <code className="mcp-inline-code">
                {commandText || t('mcpPanel.notConfigured')}
              </code>
            </dd>

            {server.transport === 'stdio' ? (
              <>
                <dt>{t('mcpPanel.env')}</dt>
                <dd>
                  {envKeys.length > 0 ? (
                    <span className="mcp-key-list">
                      {envKeys.map((key) => (
                        <span className="tag" key={key}>
                          {key}
                        </span>
                      ))}
                      <span className="detail-note">{t('mcpPanel.valuesHidden')}</span>
                    </span>
                  ) : (
                    t('mcpPanel.none')
                  )}
                </dd>
              </>
            ) : (
              <>
                <dt>{t('mcpPanel.headers')}</dt>
                <dd>
                  {headerKeys.length > 0 ? (
                    <span className="mcp-key-list">
                      {headerKeys.map((key) => (
                        <span className="tag" key={key}>
                          {key}
                        </span>
                      ))}
                      <span className="detail-note">{t('mcpPanel.valuesHidden')}</span>
                    </span>
                  ) : (
                    t('mcpPanel.none')
                  )}
                </dd>
              </>
            )}

            <dt>{t('mcpPanel.callMethod')}</dt>
            <dd>
              {server.transport === 'stdio'
                ? t('mcpPanel.stdioCall')
                : server.transport === 'http'
                  ? t('mcpPanel.httpCall')
                  : t('mcpPanel.sseCall')}
            </dd>
          </dl>

          <p className="mcp-call-note">
            {server.transport === 'stdio'
              ? t('mcpPanel.noteStdio')
              : server.transport === 'http'
                ? t('mcpPanel.noteHttp')
                : t('mcpPanel.noteSse')}
          </p>
        </section>

        <form
          className="mcp-test-card"
          onSubmit={(event) => {
            event.preventDefault();
            if (!props.testing) props.onTest();
          }}
        >
          <div className="mcp-section-head">
            <h3>{t('mcpPanel.callTest')}</h3>
            <span className="detail-note">JSON-RPC 2.0</span>
          </div>

          <div className="mcp-test-row">
            <label className="field">
              <span className="label">
                {t('mcpPanel.method')} <small>{t('mcpPanel.methodHint')}</small>
              </span>
              <input
                id="mcp-method"
                className="mono-input"
                type="text"
                list="mcp-method-options"
                value={props.method}
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => props.onMethodChange(event.target.value)}
              />
              <datalist id="mcp-method-options">
                {METHOD_PRESETS.map((method) => (
                  <option key={method} value={method} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span className="label">
                {t('mcpPanel.timeout')} <small>{t('mcpPanel.ms')}</small>
              </span>
              <input
                id="mcp-timeout"
                type="number"
                min={1000}
                max={120000}
                step={1000}
                value={props.timeoutMs}
                onChange={(event) => props.onTimeoutChange(Number(event.target.value))}
              />
            </label>
          </div>

          <div className="mcp-method-presets">
            {METHOD_PRESETS.map((method) => (
              <button
                className="link-btn"
                type="button"
                key={method}
                onClick={() => props.onMethodChange(method)}
              >
                {method}
              </button>
            ))}
          </div>

          <label className="field">
            <span className="label">
              {t('mcpPanel.params')} <small>{t('mcpPanel.paramsHint')}</small>
            </span>
            <textarea
              id="mcp-params"
              className="mono-input mcp-params-input"
              rows={7}
              value={props.paramsText}
              spellCheck={false}
              placeholder={'{\n  "name": "tool-name",\n  "arguments": {}\n}'}
              onChange={(event) => props.onParamsChange(event.target.value)}
            />
          </label>

          <div className="mcp-test-actions">
            <button
              id="btn-test-mcp"
              className="btn btn-accent"
              type="submit"
              disabled={props.testing}
            >
              {props.testing ? t('mcpPanel.calling') : t('mcpPanel.send')}
            </button>
            <span className="detail-note">
              {server.transport === 'sse'
                ? t('mcpPanel.sseActionNote')
                : t('mcpPanel.actionNote')}
            </span>
          </div>
        </form>

        {props.testing ? (
          <div className="mcp-result" id="mcp-test-result" aria-live="polite">
            <div className="result-head">
              <span className="spinner" />
              <div className="result-title">
                <strong>{t('mcpPanel.callingTitle')}</strong>
                <span>
                  {server.transport === 'stdio'
                    ? t('mcpPanel.callingStdio')
                    : server.transport === 'sse'
                      ? t('mcpPanel.callingSse')
                      : t('mcpPanel.callingHttp')}
                </span>
              </div>
            </div>
          </div>
        ) : props.result ? (
          <McpResultCard record={props.result} />
        ) : null}
      </div>
    </section>
  );
}
