import { useState } from 'react';
import type { TestRecord } from '../types';
import { buildCurl, copyText, formatTime, prettyJson } from '../utils';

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
  const { record } = props;
  const [copied, setCopied] = useState(false);
  const raw = props.mode === 'raw';

  const copyCurl = async () => {
    const command = buildCurl(record);
    if (!command) {
      props.notify('该记录没有保存请求信息，无法生成 cURL', 'warn');
      return;
    }

    const masked = Object.values(record.request?.headers ?? {}).some((value) =>
      String(value).includes('••••'),
    );
    const ok = await copyText(command);
    if (!ok) {
      props.notify('复制失败，请切换到「原始报文」手动复制', 'error');
      return;
    }

    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
    props.notify(
      masked ? '已复制 cURL（API Key 已脱敏，请替换后再执行）' : '已复制 cURL 命令',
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
            <h2 id="drawer-title">请求详情</h2>
            <p id="drawer-sub" className="drawer-sub">
              {record.providerName} ·{' '}
              {record.type === 'model-list'
                ? 'GET /models'
                : (record.model ?? record.result?.model ?? '未知模型')}{' '}
              · {formatTime(record.result?.testedAt)}
            </p>
          </div>
          <div className="drawer-actions">
            <button
              id="btn-copy-curl"
              className="btn btn-sm"
              type="button"
              title="按记录生成 cURL 命令"
              onClick={copyCurl}
            >
              {copied ? '已复制' : '复制 cURL'}
            </button>
            <div className="segmented" role="group" aria-label="展示模式">
              <button
                id="mode-structured"
                className={raw ? '' : 'active'}
                type="button"
                aria-pressed={!raw}
                onClick={() => props.onModeChange('structured')}
              >
                结构化
              </button>
              <button
                id="mode-raw"
                className={raw ? 'active' : ''}
                type="button"
                aria-pressed={raw}
                onClick={() => props.onModeChange('raw')}
              >
                原始报文
              </button>
            </div>
            <button
              id="btn-close-drawer"
              className="btn btn-sm"
              type="button"
              onClick={props.onClose}
            >
              关闭
            </button>
          </div>
        </div>
        <div id="drawer-body" className="drawer-body">
          {raw ? (
            <RawView record={record} />
          ) : (
            <StructuredView record={record} />
          )}
        </div>
      </aside>
    </div>
  );
}

function StructuredView({ record }: { record: TestRecord }) {
  const result = record.result ?? {};
  const request = record.request;
  const isModelList = record.type === 'model-list';

  const statusItems = [
    <span key="status" className={result.ok ? 'ok-badge' : 'fail-badge'}>
      {result.ok
        ? isModelList
          ? '✓ 模型列表获取成功'
          : '✓ 连通正常'
        : isModelList
          ? '✕ 模型列表获取失败'
          : '✕ 连接失败'}
    </span>,
    result.status ? <span key="http">HTTP {Number(result.status)}</span> : null,
    <span key="latency">{Number(result.latencyMs) || 0} ms</span>,
    isModelList ? <span key="count">{result.models?.length ?? 0} 个模型</span> : null,
  ].filter(Boolean);

  const usageItems = [
    result.usage?.inputTokens !== undefined ? `输入 ${result.usage.inputTokens} tokens` : '',
    result.usage?.outputTokens !== undefined ? `输出 ${result.usage.outputTokens} tokens` : '',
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
        <h3>结果</h3>
        <div className="detail-status">
          {statusItems}
          {usageItems.length > 0 ? <span>{usageItems.join(' · ')}</span> : null}
        </div>
        {result.ok ? (
          <pre className="detail-block">
            {isModelList
              ? (result.models ?? []).join('\n') || '（空列表）'
              : (result.reply ?? '')}
          </pre>
        ) : (
          <pre className="detail-block error">{result.error ?? '未知错误'}</pre>
        )}
      </section>

      {request ? (
        <>
          <section className="detail-section">
            <h3>请求</h3>
            <dl className="detail-grid">
              <dt>方法 · 协议</dt>
              <dd>
                {request.method} · {request.kind === 'anthropic' ? 'Anthropic' : 'OpenAI 兼容'}
              </dd>
              <dt>URL</dt>
              <dd>{request.url}</dd>
              <dt>Base URL</dt>
              <dd>{request.baseUrl}</dd>
              {request.model !== undefined ? (
                <>
                  <dt>模型</dt>
                  <dd>{request.model}</dd>
                </>
              ) : null}
              <dt>超时</dt>
              <dd>{Number(request.timeoutMs) || 0} ms</dd>
              {request.maxTokens !== undefined ? (
                <>
                  <dt>max_tokens</dt>
                  <dd>{Number(request.maxTokens) || 0}</dd>
                </>
              ) : null}
              <dt>认证</dt>
              <dd>{request.hasApiKey ? '已携带 API Key（脱敏显示）' : '未携带 API Key'}</dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>请求头</h3>
            <div className="detail-headers">{requestHeaders}</div>
          </section>

          {request.prompt !== undefined ? (
            <section className="detail-section">
              <h3>提示词</h3>
              <pre className="detail-block">{request.prompt}</pre>
            </section>
          ) : null}

          {request.body !== undefined ? (
            <section className="detail-section">
              <h3>请求体（实际发送）</h3>
              <pre className="detail-block">{JSON.stringify(request.body, null, 2)}</pre>
            </section>
          ) : null}

          {hasResponseDetails ? (
            <>
              {responseHeaders.length > 0 ? (
                <section className="detail-section">
                  <h3>响应头</h3>
                  <div className="detail-headers">{responseHeaders}</div>
                </section>
              ) : null}
              <section className="detail-section">
                <h3>响应原文{result.responseTruncated ? '（超过 256KB，已截断）' : ''}</h3>
                {result.responseBody ? (
                  <pre className="detail-block">{prettyJson(result.responseBody)}</pre>
                ) : (
                  <p className="detail-note">响应体为空。</p>
                )}
              </section>
            </>
          ) : (
            <section className="detail-section">
              <h3>响应</h3>
              <p className="detail-note">该记录未保存响应头与响应原文（旧版本）。</p>
            </section>
          )}
        </>
      ) : (
        <p className="detail-note">该记录来自旧版本，未保存完整请求 / 响应内容。</p>
      )}
    </>
  );
}

function RawView({ record }: { record: TestRecord }) {
  const rawRequest = buildRawRequest(record);
  const rawResponse = buildRawResponse(record);

  return (
    <>
      <section className="detail-section">
        <h3>原始请求</h3>
        {rawRequest ? (
          <pre className="detail-block raw">{rawRequest}</pre>
        ) : (
          <p className="detail-note">该记录未保存请求信息。</p>
        )}
        <p className="detail-note">请求头中的 API Key 已脱敏显示。</p>
      </section>

      <section className="detail-section">
        <h3>原始响应</h3>
        {rawResponse ? (
          <pre className="detail-block raw">{rawResponse}</pre>
        ) : (
          <p className="detail-note">{record.result?.error ?? '未收到响应（请求可能未发出或超时）。'}</p>
        )}
        {record.result?.responseTruncated ? (
          <p className="detail-note">响应体超过 256KB，已截断。</p>
        ) : null}
      </section>
    </>
  );
}
