import { useEffect } from 'react';
import type { McpCallRecord, McpServerConfig } from '../types';
import { formatRelative, formatTime } from '../utils';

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
  const handshake = record.handshake;
  const resultText = jsonText(record.result);

  return (
    <div className={`mcp-result ${record.ok ? 'ok' : 'fail'}`} id="mcp-test-result" aria-live="polite">
      <div className="result-head">
        <span className="result-icon">{record.ok ? '✓' : '✕'}</span>
        <div className="result-title">
          <strong>{record.ok ? '调用成功' : '调用失败'}</strong>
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
            initialize {handshake.ok ? '成功' : '失败'}
            {handshake.protocolVersion ? ` · ${handshake.protocolVersion}` : ''}
          </span>
        ) : null}
        {handshake?.sessionId ? <span>会话 {handshake.sessionId.slice(0, 12)}…</span> : null}
      </div>

      {record.error ? <p className="error-text">{record.error}</p> : null}

      {resultText ? (
        <pre className="reply mcp-result-json">{resultText}</pre>
      ) : record.ok ? (
        <p className="detail-note">调用成功，响应没有 result 字段。</p>
      ) : null}

      {record.responseBody ? (
        <details className="mcp-raw-response">
          <summary>原始响应{record.responseTruncated ? '（已截断）' : ''}</summary>
          <pre>{record.responseBody}</pre>
        </details>
      ) : null}
    </div>
  );
}

export function McpPanel(props: McpPanelProps) {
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
          <h2>MCP 服务</h2>
        </div>
        <div id="mcp-panel-empty" className="empty-state">
          <p>从左侧选择一个 MCP 服务。</p>
          <p className="muted">选中后可查看配置、发送调用测试并查看调用记录。</p>
          <button className="btn btn-sm" type="button" onClick={props.onNew}>
            ＋ 新建 MCP 服务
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
        <h2>MCP 服务</h2>
        <span className={`mcp-transport ${server.transport}`}>
          {TRANSPORT_LABEL[server.transport]}
        </span>
        <button id="btn-edit-mcp-panel" className="btn btn-sm" type="button" onClick={props.onEdit}>
          编辑配置
        </button>
      </div>
      <p id="mcp-panel-sub" className="panel-sub">
        {server.name}
        {server.description ? ` · ${server.description}` : ''}
      </p>

      <div className="mcp-panel-body">
        <section className="mcp-info-card">
          <div className="mcp-info-head">
            <strong>{server.transport === 'stdio' ? '本地进程' : '远程服务'}</strong>
            <span className="detail-note">
              更新于 {formatRelative(server.updatedAt)}
            </span>
          </div>

          <dl className="detail-grid mcp-info-grid">
            <dt>{server.transport === 'stdio' ? '启动命令' : '服务 URL'}</dt>
            <dd>
              <code className="mcp-inline-code">{commandText || '未配置'}</code>
            </dd>

            {server.transport === 'stdio' ? (
              <>
                <dt>环境变量</dt>
                <dd>
                  {envKeys.length > 0 ? (
                    <span className="mcp-key-list">
                      {envKeys.map((key) => (
                        <span className="tag" key={key}>
                          {key}
                        </span>
                      ))}
                      <span className="detail-note">值已隐藏</span>
                    </span>
                  ) : (
                    '无'
                  )}
                </dd>
              </>
            ) : (
              <>
                <dt>请求头</dt>
                <dd>
                  {headerKeys.length > 0 ? (
                    <span className="mcp-key-list">
                      {headerKeys.map((key) => (
                        <span className="tag" key={key}>
                          {key}
                        </span>
                      ))}
                      <span className="detail-note">值已隐藏</span>
                    </span>
                  ) : (
                    '无'
                  )}
                </dd>
              </>
            )}

            <dt>调用方式</dt>
            <dd>
              {server.transport === 'stdio'
                ? 'stdio · 按行传输 JSON-RPC'
                : server.transport === 'http'
                  ? 'Streamable HTTP · POST JSON-RPC'
                  : 'SSE · GET 事件流 + POST messages'}
            </dd>
          </dl>

          <p className="mcp-call-note">
            {server.transport === 'stdio'
              ? '发送测试会启动上面的本地命令，并在结束后关闭进程。请确认命令安全。'
              : server.transport === 'http'
                ? '发送测试会先执行 initialize 握手，再通过 HTTP 调用所选方法。'
                : '发送测试会先建立 SSE 事件流并执行 initialize，再通过 messages 端点调用所选方法。'}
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
            <h3>调用测试</h3>
            <span className="detail-note">JSON-RPC 2.0</span>
          </div>

          <div className="mcp-test-row">
            <label className="field">
              <span className="label">
                方法 <small>MCP method</small>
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
                超时 <small>毫秒</small>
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
              参数 <small>JSON-RPC params</small>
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
              {props.testing ? '调用中…' : '发送测试'}
            </button>
            <span className="detail-note">
              {server.transport === 'sse'
                ? '会先建立 SSE 连接并 initialize，再调用上方方法；每次调用都会记录到右侧。'
                : '会先 initialize，再调用上方方法；每次调用都会记录到右侧。'}
            </span>
          </div>
        </form>

        {props.testing ? (
          <div className="mcp-result" id="mcp-test-result" aria-live="polite">
            <div className="result-head">
              <span className="spinner" />
              <div className="result-title">
                <strong>正在调用 MCP…</strong>
                <span>
                  {server.transport === 'stdio'
                    ? '正在启动本地命令并等待响应'
                    : server.transport === 'sse'
                      ? '正在建立 SSE 事件流并等待响应'
                      : '正在发送 initialize 与调用请求'}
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
