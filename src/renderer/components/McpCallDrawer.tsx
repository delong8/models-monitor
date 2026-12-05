import { useState } from 'react';
import type { McpCallRecord } from '../types';
import { copyText, formatTime } from '../utils';
import { useI18n } from '../i18n';

interface McpCallDrawerProps {
  record: McpCallRecord;
  onClose: () => void;
  notify: (message: string, type?: 'info' | 'ok' | 'error' | 'warn') => void;
}

function buildMcpCurl(record: McpCallRecord): string | null {
  const request = record.request;
  if (!request.url || !request.httpMethod) return null;

  const lines = [`curl -X ${request.httpMethod} '${request.url}'`];
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    lines.push(`-H '${name}: ${String(value).replace(/'/g, `'\\''`)}'`);
  }
  const body = request.rawBody ?? (request.body !== undefined ? JSON.stringify(request.body) : '');
  if (body) lines.push(`--data-raw '${body.replace(/'/g, `'\\''`)}'`);
  return lines.join(' \\\n  ');
}

function jsonText(value: unknown): string {
  if (value === undefined) return '';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function McpCallDrawer(props: McpCallDrawerProps) {
  const { t } = useI18n();
  const { record } = props;
  const [copied, setCopied] = useState(false);
  const request = record.request;
  const curl = buildMcpCurl(record);

  const copyCurl = async () => {
    if (!curl) return;
    const ok = await copyText(curl);
    if (!ok) {
      props.notify(t('mcpCall.copyFailed'), 'error');
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
    props.notify(t('mcpCall.copied'), 'ok');
  };

  return (
    <div
      id="mcp-call-drawer"
      className="drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcp-call-title"
    >
      <div className="drawer-backdrop" onClick={props.onClose} />
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div>
            <h2 id="mcp-call-title">{t('mcpCall.title')}</h2>
            <p className="drawer-sub">
              {record.mcpServerName} · {record.method} · {formatTime(record.testedAt)}
            </p>
          </div>
          <div className="drawer-actions">
            {curl ? (
              <button
                id="btn-copy-mcp-curl"
                className="btn btn-sm"
                type="button"
                onClick={copyCurl}
              >
                {copied ? t('detail.copied') : t('detail.copyCurl')}
              </button>
            ) : null}
            <button
              id="btn-close-mcp-call"
              className="btn btn-sm"
              type="button"
              onClick={props.onClose}
            >
              {t('common.close')}
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <section className="detail-section">
            <h3>{t('mcpCall.result')}</h3>
            <div className="detail-status">
              <span className={record.ok ? 'ok-badge' : 'fail-badge'}>
                {record.ok ? t('mcpCall.ok') : t('mcpCall.fail')}
              </span>
              <span>{record.method}</span>
              <span>{Number(record.latencyMs) || 0} ms</span>
              {record.status ? (
                <span>HTTP {record.status}</span>
              ) : (
                <span>{request.transport}</span>
              )}
            </div>
            {record.error ? <p className="error-text">{record.error}</p> : null}
            {record.handshake ? (
              <dl className="detail-grid">
                <dt>{t('mcpCall.initialize')}</dt>
                <dd>
                  {record.handshake.ok
                    ? t('mcpCall.success')
                    : record.handshake.error ?? t('mcpCall.failure')}
                </dd>
                {record.handshake.protocolVersion ? (
                  <>
                    <dt>{t('mcpCall.protocolVersion')}</dt>
                    <dd>{record.handshake.protocolVersion}</dd>
                  </>
                ) : null}
                {record.handshake.sessionId ? (
                  <>
                    <dt>{t('mcpCall.sessionId')}</dt>
                    <dd>{record.handshake.sessionId}</dd>
                  </>
                ) : null}
              </dl>
            ) : null}
            {record.result !== undefined ? (
              <pre className="detail-block">{jsonText(record.result)}</pre>
            ) : null}
          </section>

          <section className="detail-section">
            <h3>{t('mcpCall.request')}</h3>
            <dl className="detail-grid">
              <dt>{t('mcpCall.transport')}</dt>
              <dd>{request.transport}</dd>
              {request.httpMethod ? (
                <>
                  <dt>{t('mcpCall.method')}</dt>
                  <dd>{request.httpMethod}</dd>
                </>
              ) : null}
              {request.url ? (
                <>
                  <dt>{t('detail.url')}</dt>
                  <dd>{request.url}</dd>
                </>
              ) : null}
              {request.command ? (
                <>
                  <dt>{t('mcpCall.command')}</dt>
                  <dd>
                    {request.command} {(request.args ?? []).join(' ')}
                  </dd>
                </>
              ) : null}
            </dl>

            {request.headers && Object.keys(request.headers).length > 0 ? (
              <>
                <h4 className="mcp-drawer-label">{t('mcpCall.requestHeaders')}</h4>
                <div className="detail-headers">
                  {Object.entries(request.headers).map(([name, value]) => (
                    <div className="detail-header-row" key={name}>
                      <span>{name}</span>
                      <span>{value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            <h4 className="mcp-drawer-label">{t('mcpCall.jsonRpcRequest')}</h4>
            <pre className="detail-block">
              {request.rawBody ?? jsonText(request.body) ?? ''}
            </pre>
          </section>

          <section className="detail-section">
            <h3>{t('mcpCall.response')}</h3>
            {record.responseHeaders && Object.keys(record.responseHeaders).length > 0 ? (
              <>
                <h4 className="mcp-drawer-label">{t('mcpCall.responseHeaders')}</h4>
                <div className="detail-headers">
                  {Object.entries(record.responseHeaders).map(([name, value]) => (
                    <div className="detail-header-row" key={name}>
                      <span>{name}</span>
                      <span>{value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
            <h4 className="mcp-drawer-label">
              {t('mcpCall.responseBody')}
              {record.responseTruncated ? t('mcpCall.truncated') : ''}
            </h4>
            <pre className="detail-block">
              {record.responseBody || t('mcpCall.noResponse')}
            </pre>
          </section>
        </div>
      </aside>
    </div>
  );
}
