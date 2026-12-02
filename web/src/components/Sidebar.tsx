import { useRef } from 'react';
import type { PublicProvider } from '../types';
import { formatRelative } from '../utils';

interface SidebarProps {
  providers: PublicProvider[];
  selectedId: string | null;
  checkingId: string | null;
  testingId: string | null;
  checkingAll: { current: number; total: number } | null;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onTestAll: () => void;
}

function statusClass(provider: PublicProvider, checking: boolean): string {
  if (checking) return 'testing';
  if (!provider.lastCheck) return 'unknown';
  return provider.lastCheck.ok ? 'ok' : 'fail';
}

export function Sidebar(props: SidebarProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <aside className="panel providers-panel">
      <div className="brand sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          ◍
        </div>
        <div className="brand-text">
          <h1>Models Monitor</h1>
          <p>Provider 配置 · 大模型连通性检测</p>
        </div>
      </div>

      <div className="panel-head">
        <h2>Providers</h2>
        <span id="provider-count" className="badge">
          {props.providers.length}
        </span>
      </div>

      {props.providers.length > 0 ? (
        <ul id="provider-list" className="provider-list">
          {props.providers.map((provider) => {
            const checking = props.checkingId === provider.id || props.testingId === provider.id;
            const check = provider.lastCheck;
            const protocol = provider.kind === 'anthropic' ? 'Anthropic' : 'OpenAI 兼容';

            return (
              <li
                key={provider.id}
                className={`provider-item${provider.id === props.selectedId ? ' selected' : ''}`}
                data-id={provider.id}
                title="查看模型与请求记录"
                onClick={() => props.onSelect(provider.id)}
              >
                <span className={`status-dot ${statusClass(provider, checking)}`} />
                <span className="provider-meta">
                  <strong>{provider.name}</strong>
                  <span>
                    {protocol} · {provider.models.length} 个模型
                  </span>
                </span>
                <span className="provider-side">
                  <em>{check ? `${check.latencyMs} ms` : ''}</em>
                  <small>{check ? formatRelative(check.checkedAt) : '未检测'}</small>
                </span>
                <span className="provider-actions">
                  <button
                    className="provider-action"
                    type="button"
                    data-edit-provider={provider.id}
                    title="编辑 Provider 配置"
                    aria-label="编辑 Provider 配置"
                    onClick={(event) => {
                      event.stopPropagation();
                      props.onEdit(provider.id);
                    }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                  </button>
                  <button
                    className="provider-action danger"
                    type="button"
                    data-delete-provider={provider.id}
                    title="删除 Provider"
                    aria-label="删除 Provider"
                    onClick={(event) => {
                      event.stopPropagation();
                      props.onDelete(provider.id);
                    }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="M19 6l-1 14H6L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                    </svg>
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div id="list-empty" className="empty-state">
          <p>还没有配置 Provider。</p>
          <p className="muted">点击下方「新建 Provider」开始。</p>
        </div>
      )}

      <div className="sidebar-actions">
        <button id="btn-new" className="btn btn-primary" type="button" onClick={props.onNew}>
          ＋ 新建 Provider
        </button>
        <div className="sidebar-actions-row">
          <button
            id="btn-export"
            className="btn btn-sm"
            type="button"
            title="把全部 Provider 配置导出为 JSON 文件（包含 API Key）"
            onClick={props.onExport}
          >
            导出配置
          </button>
          <button
            id="btn-import"
            className="btn btn-sm"
            type="button"
            title="从 JSON 配置文件导入 Provider"
            onClick={() => fileInput.current?.click()}
          >
            导入配置
          </button>
          <button
            id="btn-test-all"
            className="btn btn-sm"
            type="button"
            title="检测所有 Provider 的连通性"
            onClick={props.onTestAll}
          >
            {props.checkingAll
              ? `检测中 ${props.checkingAll.current}/${props.checkingAll.total}`
              : '检测全部'}
          </button>
        </div>
        <input
          ref={fileInput}
          id="import-file"
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) props.onImport(file);
          }}
        />
      </div>
    </aside>
  );
}
