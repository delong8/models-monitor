import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import type { PiAgentHttpRecord } from '../types';
import { formatTime, prettyJson } from '../utils';

interface PiAgentHttpDetailProps {
  record: PiAgentHttpRecord;
  onClose: () => void;
}

export function PiAgentHttpDetail(props: PiAgentHttpDetailProps) {
  const { t } = useI18n();
  const { record } = props;
  const responseRef = useRef<HTMLPreElement>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    const node = responseRef.current;
    if (!node) return;
    if (record.state === 'streaming' && stickToBottomRef.current) {
      node.scrollTop = node.scrollHeight;
    }
  }, [record.responseBody, record.state]);

  const stateText =
    record.state === 'streaming'
      ? t('piAgent.http.streaming')
      : record.state === 'done'
        ? t('piAgent.http.done')
        : t('piAgent.http.error');

  const statusText =
    record.status === undefined
      ? '—'
      : 'HTTP ' + record.status + (record.statusText ? ' ' + record.statusText : '');

  return (
    <div
      id="pi-agent-http-detail"
      className="drawer pi-agent-http-detail"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pi-agent-http-detail-title"
    >
      <div className="drawer-backdrop" onClick={props.onClose} />
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div className="pi-agent-http-detail-heading">
            <h2 id="pi-agent-http-detail-title">{t('piAgent.http.detailTitle')}</h2>
            <p className="drawer-sub">
              {record.method} · {record.url}
            </p>
          </div>
          <div className="drawer-actions">
            <span className={'pi-agent-http-state ' + record.state}>{stateText}</span>
            <button
              id="btn-close-pi-agent-http-detail"
              className="btn btn-sm"
              type="button"
              onClick={props.onClose}
            >
              {t('common.close')}
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {record.error ? <p className="error-text">{record.error}</p> : null}

          <section className="detail-section">
            <h3>{t('piAgent.http.request')}</h3>
            <dl className="detail-grid">
              <dt>{t('piAgent.http.method')}</dt>
              <dd>{record.method}</dd>
              <dt>{t('piAgent.http.url')}</dt>
              <dd>{record.url}</dd>
              <dt>{t('piAgent.http.startedAt')}</dt>
              <dd>{formatTime(record.startedAt)}</dd>
              {record.endedAt ? (
                <>
                  <dt>{t('piAgent.http.endedAt')}</dt>
                  <dd>{formatTime(record.endedAt)}</dd>
                </>
              ) : null}
              {record.durationMs !== undefined ? (
                <>
                  <dt>{t('piAgent.http.duration')}</dt>
                  <dd>{record.durationMs} ms</dd>
                </>
              ) : null}
            </dl>

            {Object.keys(record.requestHeaders).length > 0 ? (
              <>
                <h4 className="mcp-drawer-label">{t('piAgent.http.requestHeaders')}</h4>
                <div className="detail-headers">
                  {Object.entries(record.requestHeaders).map(([name, value]) => (
                    <div className="detail-header-row" key={name}>
                      <span>{name}</span>
                      <span>{value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            <h4 className="mcp-drawer-label">
              {t('piAgent.http.requestBody')}
              {record.requestBodyTruncated ? t('piAgent.http.truncated') : ''}
            </h4>
            <pre className="detail-block">
              {record.requestBody ? prettyJson(record.requestBody) : t('piAgent.http.noBody')}
            </pre>
          </section>

          <section className="detail-section">
            <h3>{t('piAgent.http.response')}</h3>
            <dl className="detail-grid">
              <dt>{t('piAgent.http.status')}</dt>
              <dd>{statusText}</dd>
              <dt>{t('piAgent.http.received')}</dt>
              <dd>{t('piAgent.http.chars', { count: record.responseChars })}</dd>
            </dl>

            {record.responseHeaders && Object.keys(record.responseHeaders).length > 0 ? (
              <>
                <h4 className="mcp-drawer-label">{t('piAgent.http.responseHeaders')}</h4>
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
              {t('piAgent.http.responseBody')}
              {record.responseBodyTruncated ? t('piAgent.http.truncated') : ''}
            </h4>
            <pre
              className="detail-block pi-agent-http-response"
              ref={responseRef}
              onScroll={(event) => {
                const node = event.currentTarget;
                stickToBottomRef.current =
                  node.scrollHeight - node.scrollTop - node.clientHeight < 40;
              }}
            >
              {record.responseBody ||
                (record.state === 'streaming'
                  ? t('piAgent.http.waiting')
                  : t('piAgent.http.noBody'))}
            </pre>
            {record.state === 'streaming' ? (
              <p className="pi-agent-http-stream-note">{t('piAgent.http.streamingNote')}</p>
            ) : null}
          </section>
        </div>
      </aside>
    </div>
  );
}
