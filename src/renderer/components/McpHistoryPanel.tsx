import { useLayoutEffect, useRef } from 'react';
import type { McpCallRecord, McpServerConfig } from '../types';
import { formatShortTime } from '../utils';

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

function summarize(record: McpCallRecord): string {
  if (!record.ok) return record.error ?? '调用失败';
  const result = record.result;
  if (result && typeof result === 'object') {
    const value = result as Record<string, unknown>;
    if (Array.isArray(value.tools)) return `${value.tools.length} 个工具`;
    if (Array.isArray(value.resources)) return `${value.resources.length} 个资源`;
    if (Array.isArray(value.prompts)) return `${value.prompts.length} 个提示词`;
    if (Array.isArray(value.content)) {
      const text = value.content
        .map((entry) =>
          entry && typeof entry === 'object'
            ? (entry as Record<string, unknown>).text
            : undefined,
        )
        .find((entry): entry is string => typeof entry === 'string');
      if (text) return text.length > 90 ? `${text.slice(0, 90)}…` : text;
      return `${value.content.length} 段内容`;
    }
  }
  return '调用成功';
}

export function McpHistoryPanel(props: McpHistoryPanelProps) {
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
        <h2>调用记录</h2>
        <span id="mcp-history-count" className="badge">
          {props.total}
        </span>
        <button
          id="btn-clear-mcp-history"
          className="btn btn-sm btn-danger"
          type="button"
          title="清空当前 MCP 服务的调用记录"
          hidden={!props.server}
          disabled={!props.server || props.total === 0}
          onClick={props.onClear}
        >
          清空
        </button>
      </div>
      <p id="mcp-history-sub" className="panel-sub">
        {props.server
          ? `${props.server.name} · 共 ${props.total} 条调用`
          : '选择 MCP 服务查看调用记录'}
      </p>

      <ul id="mcp-history-list" className="history-list" ref={listRef}>
        {props.records.map((record) => (
          <li
            key={record.id}
            className="history-item"
            data-mcp-history-id={record.id}
            tabIndex={0}
            role="button"
            title="查看调用详情"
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
                {record.ok ? summarize(record) : '调用失败'} · {Number(record.latencyMs) || 0} ms
              </span>
              {record.ok ? null : (
                <span className="history-error">{record.error ?? '未知错误'}</span>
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
            ? '选择 MCP 服务查看调用记录'
            : props.loading
              ? '正在加载调用记录…'
              : '该 MCP 服务还没有调用记录'}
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
          上一页
        </button>
        <span id="mcp-history-page-info" className="pager-info">
          第 {props.page} / {totalPages} 页 · 共 {props.total} 条
        </span>
        <button
          id="mcp-history-next"
          className="btn btn-sm"
          type="button"
          disabled={props.page >= totalPages}
          onClick={() => props.onPage(props.page + 1)}
        >
          下一页
        </button>
      </div>
    </aside>
  );
}
