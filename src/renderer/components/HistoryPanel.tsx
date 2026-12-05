import { useLayoutEffect, useRef } from 'react';
import type { PublicProvider, TestRecord } from '../types';
import { formatShortTime, requestTypeLabel } from '../utils';
import { useI18n } from '../i18n';

interface HistoryPanelProps {
  recordList: TestRecord[];
  total: number;
  page: number;
  provider: PublicProvider | null;
  animateKey: number;
  onPage: (page: number) => void;
  onClear: () => void;
  onOpen: (record: TestRecord) => void;
}

const PAGE_SIZE = 20;

export function HistoryPanel(props: HistoryPanelProps) {
  const { t } = useI18n();
  const listRef = useRef<HTMLUListElement>(null);
  const positionsRef = useRef(new Map<string, number>());
  const contextRef = useRef('');
  const animateKeyRef = useRef(props.animateKey);

  useLayoutEffect(() => {
    const nodes = [...(listRef.current?.querySelectorAll<HTMLLIElement>('li[data-history-id]') ?? [])];
    const context = `${props.provider?.id ?? ''}:${props.page}`;
    const animate =
      props.animateKey !== animateKeyRef.current &&
      context === contextRef.current &&
      positionsRef.current.size > 0;

    const entries = nodes.map((li) => {
      const id = li.dataset.historyId ?? '';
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
  }, [props.recordList, props.animateKey, props.page, props.provider?.id]);

  const totalPages = Math.max(1, Math.ceil(props.total / PAGE_SIZE));

  return (
    <aside className="panel history-panel">
      <div className="panel-head">
        <h2>{t('history.title')}</h2>
        <span id="history-count" className="badge">
          {props.total}
        </span>
        <button
          id="btn-clear-history"
          className="btn btn-sm btn-danger"
          type="button"
          title={t('history.clearTitle')}
          hidden={!props.provider}
          disabled={!props.provider || props.total === 0}
          onClick={props.onClear}
        >
          {t('history.clear')}
        </button>
      </div>
      <p id="history-provider" className="panel-sub">
        {props.provider
          ? t('history.subtitle', { name: props.provider.name, total: props.total })
          : t('history.selectProvider')}
      </p>

      <ul id="history-list" className="history-list" ref={listRef}>
        {props.recordList.map((record) => {
          const ok = record.result?.ok;
          const typeLabel = requestTypeLabel(record);
          const latency = Number(record.result?.latencyMs) || 0;
          const detail =
            record.type === 'model-list'
              ? t('history.modelListDetail', {
                  type: typeLabel,
                  count: record.result?.models?.length ?? 0,
                  latency,
                })
              : t('history.modelDetail', {
                  type: typeLabel,
                  model: record.model ?? record.result?.model ?? t('common.unknown'),
                  latency,
                });

          return (
            <li
              key={record.id}
              className="history-item"
              data-history-id={record.id}
              tabIndex={0}
              role="button"
              title={t('history.viewDetail')}
              onClick={() => props.onOpen(record)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  props.onOpen(record);
                }
              }}
            >
              <span className={`status-dot ${ok ? 'ok' : 'fail'}`} />
              <div className="history-main">
                <strong>{record.providerName}</strong>
                <span>{detail}</span>
                {ok ? null : (
                  <span className="history-error">
                    {record.result?.error ?? t('common.unknownError')}
                  </span>
                )}
              </div>
              <time>
                {formatShortTime(record.result?.testedAt ?? new Date().toISOString())}
              </time>
            </li>
          );
        })}
      </ul>

      <div
        id="history-empty"
        className={`empty-state${props.recordList.length > 0 ? ' hidden' : ''}`}
      >
        <p className="muted">
          {props.provider ? t('history.empty') : t('history.selectProvider')}
        </p>
      </div>

      <div className="history-pager">
        <button
          id="history-prev"
          className="btn btn-sm"
          type="button"
          disabled={props.page <= 1}
          onClick={() => props.onPage(props.page - 1)}
        >
          {t('common.previous')}
        </button>
        <span id="history-page-info" className="pager-info">
          {t('history.page', {
            page: props.page,
            totalPages,
            total: props.total,
          })}
        </span>
        <button
          id="history-next"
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
