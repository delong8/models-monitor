import { useLayoutEffect, useRef } from 'react';
import type { McpCallRecord, McpServerConfig } from '../types';
import { formatShortTime } from '../utils';
import { useI18n } from '../i18n';
import type { TFunction } from '../messages';

interface McpHistoryPanelProps {
  server: McpServerConfig | null;
  records: McpCallRecord[];
  total: number;
  page: number;
  loading: boolean;
  animateKey: number;
  onPage: (page: number) => void;
  onClear: () => void;
  onOpen: (record: McpCallRecord) => void;
}

const PAGE_SIZE = 20;

function summarize(record: McpCallRecord, t: TFunction): string {
  if (!record.ok) return record.error ?? t('mcpHistory.callFailed');
  const result = record.result;
  if (result && typeof result === 'object') {
    const value = result as Record<string, unknown>;
    if (Array.isArray(value.tools)) return t('mcpHistory.tools', { count: value.tools.length });
    if (Array.isArray(value.resources)) {
      return t('mcpHistory.resources', { count: value.resources.length });
    }
    if (Array.isArray(value.prompts)) {
      return t('mcpHistory.prompts', { count: value.prompts.length });
    }
    if (Array.isArray(value.content)) {
      const text = value.content
        .map((entry) =>
          entry && typeof entry === 'object'
            ? (entry as Record<string, unknown>).text
            : undefined,
        )
        .find((entry): entry is string => typeof entry === 'string');
      if (text) return text.length > 90 ? `${text.slice(0, 90)}…` : text;
      return t('mcpHistory.content', { count: value.content.length });
    }
  }
  return t('mcpHistory.success');
}

export function McpHistoryPanel(props: McpHistoryPanelProps) {
  const { t } = useI18n();
  const listRef = useRef<HTMLUListElement>(null);
  const positionsRef = useRef(new Map<string, number>());
  const contextRef = useRef('');
  const animateKeyRef = useRef(props.animateKey);

  useLayoutEffect(() => {
    const nodes = [
      ...(listRef.current?.querySelectorAll<HTMLLIElement>('li[data-mcp-history-id]') ?? []),
    ];
    const context = `${props.server?.id ?? ''}:${props.page}`;
    const animate =
      props.animateKey !== animateKeyRef.current &&
      context === contextRef.current &&
      positionsRef.current.size > 0;

    const entries = nodes.map((li) => {
      const id = li.dataset.mcpHistoryId ?? '';
      return { li, id, top: li.getBoundingClientRect().top };
    });
    const current = new Map(entries.map((entry) => [entry.id, entry.top]));

    if (animate) {
      for (const { li, id, top } of entries) {
        const previous = positionsRef.current.get(id);
        if (previous === undefined) {
          const height = li.offsetHeight || 44;
          li.animate(
            [
              { transform: `translateY(-${height + 8}px)`, opacity: 0 },
              { transform: 'translateY(0)', opacity: 1 },
            ],
            { duration: 360, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' },
          );
        } else {
          const delta = previous - top;
          if (Math.abs(delta) > 0.5) {
            li.animate(
              [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
              { duration: 360, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' },
            );
          }
        }
      }
    }

    positionsRef.current = current;
    contextRef.current = context;
    animateKeyRef.current = props.animateKey;
  }, [props.records, props.animateKey, props.page, props.server?.id]);

  const totalPages = Math.max(1, Math.ceil(props.total / PAGE_SIZE));

  return (
    <aside className="panel history-panel mcp-history-panel">
      <div className="panel-head">
        <h2>{t('mcpHistory.title')}</h2>
        <span id="mcp-history-count" className="badge">
          {props.total}
        </span>
        <button
          id="btn-clear-mcp-history"
          className="btn btn-sm btn-danger"
          type="button"
          title={t('mcpHistory.clearTitle')}
          hidden={!props.server}
          disabled={!props.server || props.total === 0}
          onClick={props.onClear}
        >
          {t('history.clear')}
        </button>
      </div>
      <p id="mcp-history-sub" className="panel-sub">
        {props.server
          ? t('mcpHistory.subtitle', { name: props.server.name, total: props.total })
          : t('mcpHistory.select')}
      </p>

      <ul id="mcp-history-list" className="history-list" ref={listRef}>
        {props.records.map((record) => (
          <li
            key={record.id}
            className="history-item"
            data-mcp-history-id={record.id}
            tabIndex={0}
            role="button"
            title={t('mcpHistory.viewDetail')}
            onClick={() => props.onOpen(record)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                props.onOpen(record);
              }
            }}
          >
            <span className={`status-dot ${record.ok ? 'ok' : 'fail'}`} />
            <div className="history-main">
              <strong>{record.method}</strong>
              <span>
                {record.status
                  ? `HTTP ${record.status} · `
                  : `${record.request?.transport ?? 'stdio'} · `}
                {record.ok ? summarize(record, t) : t('mcpHistory.callFailed')} ·{' '}
                {Number(record.latencyMs) || 0} ms
              </span>
              {record.ok ? null : (
                <span className="history-error">
                  {record.error ?? t('common.unknownError')}
                </span>
              )}
            </div>
            <time>{formatShortTime(record.testedAt)}</time>
          </li>
        ))}
      </ul>

      <div
        id="mcp-history-empty"
        className={`empty-state${props.records.length > 0 ? ' hidden' : ''}`}
      >
        <p className="muted">
          {!props.server
            ? t('mcpHistory.select')
            : props.loading
              ? t('mcpHistory.loading')
              : t('mcpHistory.empty')}
        </p>
      </div>

      <div className="history-pager">
        <button
          id="mcp-history-prev"
          className="btn btn-sm"
          type="button"
          disabled={props.page <= 1}
          onClick={() => props.onPage(props.page - 1)}
        >
          {t('common.previous')}
        </button>
        <span id="mcp-history-page-info" className="pager-info">
          {t('mcpHistory.page', {
            page: props.page,
            totalPages,
            total: props.total,
          })}
        </span>
        <button
          id="mcp-history-next"
          className="btn btn-sm"
          type="button"
          disabled={props.page >= totalPages}
          onClick={() => props.onPage(props.page + 1)}
        >
          {t('common.next')}
        </button>
      </div>
    </aside>
  );
}
