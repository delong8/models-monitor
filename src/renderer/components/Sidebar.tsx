import { useRef } from 'react';
import type { McpServerConfig, PublicProvider } from '../types';
import { formatRelative } from '../utils';

type SidebarTab = 'providers' | 'mcp';

interface SidebarProps {
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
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
  mcpServers: McpServerConfig[];
  selectedMcpId: string | null;
  onSelectMcp: (id: string) => void;
  mcpLoading: boolean;
  mcpError: string;
  onRetryMcp: () => void;
  onNewMcp: () => void;
  onEditMcp: (server: McpServerConfig) => void;
  onDeleteMcp: (id: string) => void;
  themeLabel: string;
  onOpenSettings: () => void;
}

function statusClass(provider: PublicProvider, checking: boolean): string {
  if (checking) return 'testing';
  if (!provider.lastCheck) return 'unknown';
  return provider.lastCheck.ok ? 'ok' : 'fail';
}

function EditIcon() {
  return (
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
  );
}

function DeleteIcon() {
  return (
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
  );
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 6h8" />
      <path d="M16 6h4" />
      <circle cx="14" cy="6" r="2" />
      <path d="M4 12h2" />
      <path d="M10 12h10" />
      <circle cx="8" cy="12" r="2" />
      <path d="M4 18h8" />
      <path d="M16 18h4" />
      <circle cx="14" cy="18" r="2" />
    </svg>
  );
}

const TRANSPORT_LABEL: Record<McpServerConfig['transport'], string> = {
  stdio: 'stdio',
  sse: 'SSE',
  http: 'HTTP',
};

function mcpSummary(server: McpServerConfig): string {
  if (server.transport === 'stdio') {
    return [server.command, ...server.args].filter(Boolean).join(' ') || '未填写启动命令';
  }
  return server.url || '未填写服务 URL';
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

      <div className="sidebar-tabs" role="tablist" aria-label="侧栏内容">
        <button
          id="tab-providers"
          className={`sidebar-tab${props.tab === 'providers' ? ' active' : ''}`}
          type="button"
          role="tab"
          aria-selected={props.tab === 'providers'}
          aria-controls="panel-providers"
          data-sidebar-tab="providers"
          onClick={() => props.onTabChange('providers')}
        >
          Providers
          <span id="provider-count" className="tab-count">
            {props.providers.length}
          </span>
        </button>
        <button
          id="tab-mcp"
          className={`sidebar-tab${props.tab === 'mcp' ? ' active' : ''}`}
          type="button"
          role="tab"
          aria-selected={props.tab === 'mcp'}
          aria-controls="panel-mcp"
          data-sidebar-tab="mcp"
          onClick={() => props.onTabChange('mcp')}
        >
          MCP
          <span id="mcp-count" className="tab-count">
            {props.mcpServers.length}
          </span>
        </button>
      </div>

      {props.tab === 'providers' ? (
        <div
          id="panel-providers"
          className="sidebar-tab-panel"
          role="tabpanel"
          aria-labelledby="tab-providers"
        >
          {props.providers.length > 0 ? (
            <ul id="provider-list" className="provider-list">
              {props.providers.map((provider) => {
                const checking =
                  props.checkingId === provider.id || props.testingId === provider.id;
                const check = provider.lastCheck;
                const protocol = provider.kind === 'anthropic' ? 'Anthropic' : 'OpenAI 兼容';

                return (
                  <li
                    key={provider.id}
                    className={`provider-item${provider.id === props.selectedId ? ' selected' : ''}`}
                    data-id={provider.id}
                    title="查看模型与请求记录"
                    onClick={() => props.onSelect(provider.id)}
                    onDoubleClick={() => props.onEdit(provider.id)}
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
                        <EditIcon />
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
                        <DeleteIcon />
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
        </div>
      ) : (
        <div
          id="panel-mcp"
          className="sidebar-tab-panel"
          role="tabpanel"
          aria-labelledby="tab-mcp"
        >
          {props.mcpError ? (
            <div id="mcp-load-error" className="mcp-error">
              <span>加载 MCP 配置失败：{props.mcpError}</span>
              <button className="link-btn" type="button" onClick={props.onRetryMcp}>
                重试
              </button>
            </div>
          ) : null}

          {props.mcpLoading ? (
            <div id="mcp-loading" className="empty-state">
              <p>正在加载 MCP 配置…</p>
            </div>
          ) : props.mcpServers.length > 0 ? (
            <ul id="mcp-list" className="provider-list mcp-list">
              {props.mcpServers.map((server) => (
                <li
                  key={server.id}
                  className={`mcp-item${server.id === props.selectedMcpId ? ' selected' : ''}`}
                  data-mcp-id={server.id}
                  title="查看 MCP 信息与调用记录"
                  onClick={() => props.onSelectMcp(server.id)}
                  onDoubleClick={() => props.onEditMcp(server)}
                >
                  <span className={`mcp-transport ${server.transport}`}>
                    {TRANSPORT_LABEL[server.transport]}
                  </span>
                  <span className="provider-meta">
                    <strong>{server.name}</strong>
                    <span>{server.description ? `${server.description} · ${mcpSummary(server)}` : mcpSummary(server)}</span>
                  </span>
                  <span className="provider-actions">
                    <button
                      className="provider-action"
                      type="button"
                      data-edit-mcp={server.id}
                      title="编辑 MCP 配置"
                      aria-label="编辑 MCP 配置"
                      onClick={(event) => {
                        event.stopPropagation();
                        props.onEditMcp(server);
                      }}
                    >
                      <EditIcon />
                    </button>
                    <button
                      className="provider-action danger"
                      type="button"
                      data-delete-mcp={server.id}
                      title="删除 MCP 配置"
                      aria-label="删除 MCP 配置"
                      onClick={(event) => {
                        event.stopPropagation();
                        props.onDeleteMcp(server.id);
                      }}
                    >
                      <DeleteIcon />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : props.mcpError ? null : (
            <div id="mcp-empty" className="empty-state">
              <p>还没有配置 MCP 服务。</p>
              <p className="muted">点击下方「新建 MCP 服务」开始。</p>
            </div>
          )}

          <div className="sidebar-actions">
            <button
              id="btn-new-mcp"
              className="btn btn-primary"
              type="button"
              onClick={props.onNewMcp}
            >
              ＋ 新建 MCP 服务
            </button>
          </div>
        </div>
      )}

      <div className="sidebar-global">
        <button
          id="btn-global-settings"
          className="sidebar-settings"
          type="button"
          onClick={props.onOpenSettings}
        >
          <SettingsIcon />
          <span className="sidebar-settings-label">全局设置</span>
          <span className="sidebar-settings-theme">{props.themeLabel}</span>
        </button>
      </div>
    </aside>
  );
}
