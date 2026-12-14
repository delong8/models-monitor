import { useState } from 'react';
import type { TestRecord } from '../types';
import { api, errorMessage } from '../api';
import { copyText, formatTime, prettyJson, providerKindLabel } from '../utils';
import { useI18n } from '../i18n';

interface DetailDrawerProps {
  record: TestRecord;
  mode: 'structured' | 'raw';
  onModeChange: (mode: 'structured' | 'raw') => void;
  onClose: () => void;
  notify: (message: string, type?: 'info' | 'ok' | 'error' | 'warn') => void;
}

function buildRawRequest(record: TestRecord): string | null {
  const request = record.request;
  if (!request) return null;

  const lines = [`${request.method} ${request.url}`];
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    lines.push(`${name}: ${value}`);
  }
  const body =
    request.rawBody ?? (request.body !== undefined ? JSON.stringify(request.body) : undefined);
  if (body !== undefined) lines.push('', body);
  return lines.join('\n');
}

function buildRawResponse(record: TestRecord): string | null {
  const result = record.result ?? {};
  if (result.status === undefined) return null;

  const lines = [`HTTP ${Number(result.status)}`];
  for (const [name, value] of Object.entries(result.responseHeaders ?? {})) {
    lines.push(`${name}: ${value}`);
  }
  if (result.responseBody) lines.push('', result.responseBody);
  return lines.join('\n');
}

export function DetailDrawer(props: DetailDrawerProps) {
  const { t } = useI18n();
  const { record } = props;
  const [copied, setCopied] = useState(false);
  const raw = props.mode === 'raw';

  const copyCurl = async () => {
    const request = record.request;
    if (!request) {
      props.notify(t('detail.noRequestInfo'), 'warn');
      return;
    }

    let command: string;
    let includesSecret: boolean;
    try {
      const data = await api<{ command: string; includesSecret: boolean }>(
        `/api/history/${encodeURIComponent(record.id)}/curl`,
      );
      command = data.command;
      includesSecret = data.includesSecret;
    } catch (error) {
      props.notify(errorMessage(error), 'error');
      return;
    }

    const masked = Object.values(request.headers ?? {}).some((value) =>
      String(value).includes('••••'),
    );
    const ok = await copyText(command);
    if (!ok) {
      props.notify(t('detail.copyFailed'), 'error');
      return;
    }

    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
    props.notify(
      includesSecret
        ? t('detail.copiedSecret')
        : masked
          ? t('detail.copiedMasked')
          : t('detail.copiedCurl'),
      'ok',
    );
  };

  return (
    <div
      id="detail-drawer"
      className="drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <div className="drawer-backdrop" onClick={props.onClose} />
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div>
            <h2 id="drawer-title">{t('detail.title')}</h2>
            <p id="drawer-sub" className="drawer-sub">
              {record.providerName} ·{' '}
              {record.type === 'model-list'
                ? 'GET /models'
                : (record.model ?? record.result?.model ?? t('common.unknown'))}{' '}
              · {formatTime(record.result?.testedAt)}
            </p>
          </div>
          <div className="drawer-actions">
            <button
              id="btn-copy-curl"
              className="btn btn-sm"
              type="button"
              title={t('detail.copyCurlTitle')}
              onClick={copyCurl}
            >
              {copied ? t('detail.copied') : t('detail.copyCurl')}
            </button>
            <div className="segmented" role="group" aria-label={t('detail.modeAria')}>
              <button
                id="mode-structured"
                className={raw ? '' : 'active'}
                type="button"
                aria-pressed={!raw}
                onClick={() => props.onModeChange('structured')}
              >
                {t('detail.modeStructured')}
              </button>
              <button
                id="mode-raw"
                className={raw ? 'active' : ''}
                type="button"
                aria-pressed={raw}
                onClick={() => props.onModeChange('raw')}
              >
                {t('detail.modeRaw')}
              </button>
            </div>
            <button
              id="btn-close-drawer"
              className="btn btn-sm"
              type="button"
              onClick={props.onClose}
            >
              {t('common.close')}
            </button>
          </div>
        </div>
        <div id="drawer-body" className="drawer-body">
          {raw ? (
            <RawView record={record} notify={props.notify} />
          ) : (
            <StructuredView record={record} />
          )}
        </div>
      </aside>
    </div>
  );
}

function StructuredView({ record }: { record: TestRecord }) {
  const { t } = useI18n();
  const result = record.result ?? {};
  const request = record.request;
  const isModelList = record.type === 'model-list';

  const statusItems = [
    <span key="status" className={result.ok ? 'ok-badge' : 'fail-badge'}>
      {result.ok
        ? isModelList
          ? t('detail.modelListOk')
          : t('detail.ok')
        : isModelList
          ? t('detail.modelListFail')
          : t('detail.fail')}
    </span>,
    result.status ? <span key="http">HTTP {Number(result.status)}</span> : null,
    <span key="latency">{Number(result.latencyMs) || 0} ms</span>,
    isModelList ? (
      <span key="count">{t('detail.modelsCount', { count: result.models?.length ?? 0 })}</span>
    ) : null,
  ].filter(Boolean);

  const usageItems = [
    result.usage?.inputTokens !== undefined
      ? t('detail.inputTokens', { count: result.usage.inputTokens })
      : '',
    result.usage?.outputTokens !== undefined
      ? t('detail.outputTokens', { count: result.usage.outputTokens })
      : '',
  ].filter(Boolean);

  const requestHeaders = Object.entries(request?.headers ?? {}).map(([name, value]) => (
    <div className="detail-header-row" key={name}>
      <span>{name}</span>
      <span>{value}</span>
    </div>
  ));

  const responseHeaders = Object.entries(result.responseHeaders ?? {}).map(([name, value]) => (
    <div className="detail-header-row" key={name}>
      <span>{name}</span>
      <span>{value}</span>
    </div>
  ));

  const hasResponseDetails = Boolean(result.responseBody || responseHeaders.length > 0);

  return (
    <>
      <section className="detail-section">
        <h3>{t('detail.result')}</h3>
        <div className="detail-status">
          {statusItems}
          {usageItems.length > 0 ? <span>{usageItems.join(' · ')}</span> : null}
        </div>
        {result.ok ? (
          <pre className="detail-block">
            {isModelList
              ? (result.models ?? []).join('\n') || t('detail.emptyList')
              : (result.reply ?? '')}
          </pre>
        ) : (
          <pre className="detail-block error">{result.error ?? t('common.unknownError')}</pre>
        )}
      </section>

      {request ? (
        <>
          <section className="detail-section">
            <h3>{t('detail.request')}</h3>
            <dl className="detail-grid">
              <dt>{t('detail.methodProtocol')}</dt>
              <dd>
                {request.method} · {providerKindLabel(request.kind)}
              </dd>
              <dt>{t('detail.url')}</dt>
              <dd>{request.url}</dd>
              <dt>{t('detail.baseUrl')}</dt>
              <dd>{request.baseUrl}</dd>
              {request.model !== undefined ? (
                <>
                  <dt>{t('detail.model')}</dt>
                  <dd>{request.model}</dd>
                </>
              ) : null}
              <dt>{t('detail.timeout')}</dt>
              <dd>{Number(request.timeoutMs) || 0} ms</dd>
              {request.maxTokens !== undefined ? (
                <>
                  <dt>max_tokens</dt>
                  <dd>{Number(request.maxTokens) || 0}</dd>
                </>
              ) : null}
              <dt>{t('detail.auth')}</dt>
              <dd>{request.hasApiKey ? t('detail.authWithKey') : t('detail.authWithoutKey')}</dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>{t('detail.requestHeaders')}</h3>
            <div className="detail-headers">{requestHeaders}</div>
          </section>

          {request.prompt !== undefined ? (
            <section className="detail-section">
              <h3>{t('detail.prompt')}</h3>
              <pre className="detail-block">{request.prompt}</pre>
            </section>
          ) : null}

          {request.body !== undefined ? (
            <section className="detail-section">
              <h3>{t('detail.requestBody')}</h3>
              <pre className="detail-block">{JSON.stringify(request.body, null, 2)}</pre>
            </section>
          ) : null}

          {hasResponseDetails ? (
            <>
              {responseHeaders.length > 0 ? (
                <section className="detail-section">
                  <h3>{t('detail.responseHeaders')}</h3>
                  <div className="detail-headers">{responseHeaders}</div>
                </section>
              ) : null}
              <section className="detail-section">
                <h3>
                  {t('detail.responseBody')}
                  {result.responseTruncated ? t('detail.responseTruncated') : ''}
                </h3>
                {result.responseBody ? (
                  <pre className="detail-block">{prettyJson(result.responseBody)}</pre>
                ) : (
                  <p className="detail-note">{t('detail.responseBodyEmpty')}</p>
                )}
              </section>
            </>
          ) : (
            <section className="detail-section">
              <h3>{t('detail.response')}</h3>
              <p className="detail-note">{t('detail.noResponseSaved')}</p>
            </section>
          )}
        </>
      ) : (
        <p className="detail-note">{t('detail.oldRecord')}</p>
      )}
    </>
  );
}

type Notify = DetailDrawerProps['notify'];

function RawView({ record, notify }: { record: TestRecord; notify: Notify }) {
  const { t } = useI18n();
  const [copiedPart, setCopiedPart] = useState<'request' | 'response' | null>(null);
  const rawRequest = buildRawRequest(record);
  const rawResponse = buildRawResponse(record);

  const copyRaw = async (part: 'request' | 'response', text: string | null) => {
    if (!text) return;
    if (!(await copyText(text))) {
      notify(t('detail.copyFailed'), 'error');
      return;
    }
    setCopiedPart(part);
    setTimeout(() => setCopiedPart((current) => (current === part ? null : current)), 1400);
    notify(
      part === 'request' ? t('detail.copiedRawRequest') : t('detail.copiedRawResponse'),
      'ok',
    );
  };

  return (
    <>
      <section className="detail-section">
        <div className="detail-section-head">
          <h3>{t('detail.rawRequest')}</h3>
          {rawRequest ? (
            <button
              id="btn-copy-raw-request"
              className="btn btn-sm"
              type="button"
              title={t('detail.copyRawRequestTitle')}
              onClick={() => copyRaw('request', rawRequest)}
            >
              {copiedPart === 'request' ? t('detail.copied') : t('detail.copyRaw')}
            </button>
          ) : null}
        </div>
        {rawRequest ? (
          <pre className="detail-block raw">{rawRequest}</pre>
        ) : (
          <p className="detail-note">{t('detail.noRequestSaved')}</p>
        )}
        <p className="detail-note">{t('detail.maskedNote')}</p>
      </section>

      <section className="detail-section">
        <div className="detail-section-head">
          <h3>{t('detail.rawResponse')}</h3>
          {rawResponse ? (
            <button
              id="btn-copy-raw-response"
              className="btn btn-sm"
              type="button"
              title={t('detail.copyRawResponseTitle')}
              onClick={() => copyRaw('response', rawResponse)}
            >
              {copiedPart === 'response' ? t('detail.copied') : t('detail.copyRaw')}
            </button>
          ) : null}
        </div>
        {rawResponse ? (
          <pre className="detail-block raw">{rawResponse}</pre>
        ) : (
          <p className="detail-note">
            {record.result?.error ?? t('detail.noResponse')}
          </p>
        )}
        {record.result?.responseTruncated ? (
          <p className="detail-note">{t('detail.truncatedNote')}</p>
        ) : null}
      </section>
    </>
  );
}
