import { useRef } from 'react';
import type { McpServerConfig, PublicProvider } from '../types';
import { formatRelative, providerKindLabel } from '../utils';
import { useI18n } from '../i18n';
import { languageLabel, type TFunction } from '../messages';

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
  onExportMcp: () => void;
  onImportMcp: (file: File) => void;
  themeLabel: string;
  onOpenSettings: () => void;
  piAgentSummary: string;
  piAgentConfigured: boolean;
  onOpenPiAgent: () => void;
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

function mcpSummary(server: McpServerConfig, t: TFunction): string {
  if (server.transport === 'stdio') {
    return (
      [server.command, ...server.args].filter(Boolean).join(' ') ||
      t('sidebar.notFilledCommand')
    );
  }
  return server.url || t('sidebar.notFilledUrl');
}

export function Sidebar(props: SidebarProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const mcpFileInput = useRef<HTMLInputElement>(null);
  const { t, language } = useI18n();

  return (
    <aside className="panel providers-panel">
      <div className="brand sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          ◍
        </div>
        <div className="brand-text">
          <h1>Models Monitor</h1>
        </div>
      </div>

      <div className="sidebar-tabs" role="tablist" aria-label={t('sidebar.tabsAria')}>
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
          {t('sidebar.providers')}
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
                const protocol = providerKindLabel(provider.kind);

                return (
                  <li
                    key={provider.id}
                    className={`provider-item${provider.id === props.selectedId ? ' selected' : ''}`}
                    data-id={provider.id}
                    title={t('sidebar.viewModels')}
                    onClick={() => props.onSelect(provider.id)}
                    onDoubleClick={() => props.onEdit(provider.id)}
                  >
                    <span className={`status-dot ${statusClass(provider, checking)}`} />
                    <span className="provider-meta">
                      <strong>{provider.name}</strong>
                      <span>
                        {protocol} · {t('sidebar.modelsCount', { count: provider.models.length })}
                      </span>
                    </span>
                    <span className="provider-side">
                      <em>{check ? `${check.latencyMs} ms` : ''}</em>
                      <small>
                        {check ? formatRelative(check.checkedAt) : t('sidebar.notChecked')}
                      </small>
                    </span>
                    <span className="provider-actions">
                      <button
                        className="provider-action"
                        type="button"
                        data-edit-provider={provider.id}
                        title={t('sidebar.editProvider')}
                        aria-label={t('sidebar.editProvider')}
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
                        title={t('sidebar.deleteProvider')}
                        aria-label={t('sidebar.deleteProvider')}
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
              <p>{t('sidebar.noProviders')}</p>
              <p className="muted">{t('sidebar.noProvidersHint')}</p>
            </div>
          )}

          <div className="sidebar-actions">
            <button id="btn-new" className="btn btn-primary" type="button" onClick={props.onNew}>
              {t('sidebar.newProvider')}
            </button>
            <div className="sidebar-actions-row">
              <button
                id="btn-export"
                className="btn btn-sm"
                type="button"
                title={t('sidebar.exportTitle')}
                onClick={props.onExport}
              >
                {t('sidebar.export')}
              </button>
              <button
                id="btn-import"
                className="btn btn-sm"
                type="button"
                title={t('sidebar.importTitle')}
                onClick={() => fileInput.current?.click()}
              >
                {t('sidebar.import')}
              </button>
              <button
                id="btn-test-all"
                className="btn btn-sm"
                type="button"
                title={t('sidebar.testAllTitle')}
                onClick={props.onTestAll}
              >
                {props.checkingAll
                  ? t('sidebar.checking', {
                      current: props.checkingAll.current,
                      total: props.checkingAll.total,
                    })
                  : t('sidebar.testAll')}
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
              <span>{t('sidebar.mcpLoadFailed', { error: props.mcpError })}</span>
              <button className="link-btn" type="button" onClick={props.onRetryMcp}>
                {t('common.retry')}
              </button>
            </div>
          ) : null}

          {props.mcpLoading ? (
            <div id="mcp-loading" className="empty-state">
              <p>{t('sidebar.loadingMcp')}</p>
            </div>
          ) : props.mcpServers.length > 0 ? (
            <ul id="mcp-list" className="provider-list mcp-list">
              {props.mcpServers.map((server) => (
                <li
                  key={server.id}
                  className={`mcp-item${server.id === props.selectedMcpId ? ' selected' : ''}`}
                  data-mcp-id={server.id}
                  title={t('sidebar.viewMcp')}
                  onClick={() => props.onSelectMcp(server.id)}
                  onDoubleClick={() => props.onEditMcp(server)}
                >
                  <span className={`mcp-transport ${server.transport}`}>
                    {TRANSPORT_LABEL[server.transport]}
                  </span>
                  <span className="provider-meta">
                    <strong>{server.name}</strong>
                    <span>
                      {server.description
                        ? `${server.description} · ${mcpSummary(server, t)}`
                        : mcpSummary(server, t)}
                    </span>
                  </span>
                  <span className="provider-actions">
                    <button
                      className="provider-action"
                      type="button"
                      data-edit-mcp={server.id}
                      title={t('sidebar.editMcp')}
                      aria-label={t('sidebar.editMcp')}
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
                      title={t('sidebar.deleteMcp')}
                      aria-label={t('sidebar.deleteMcp')}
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
              <p>{t('sidebar.noMcp')}</p>
              <p className="muted">{t('sidebar.noMcpHint')}</p>
            </div>
          )}

          <div className="sidebar-actions">
            <button
              id="btn-new-mcp"
              className="btn btn-primary"
              type="button"
              onClick={props.onNewMcp}
            >
              {t('sidebar.newMcp')}
            </button>
            <div className="sidebar-actions-row cols-2">
              <button
                id="btn-export-mcp"
                className="btn btn-sm"
                type="button"
                title={t('sidebar.exportMcpTitle')}
                onClick={props.onExportMcp}
              >
                {t('sidebar.export')}
              </button>
              <button
                id="btn-import-mcp"
                className="btn btn-sm"
                type="button"
                title={t('sidebar.importMcpTitle')}
                onClick={() => mcpFileInput.current?.click()}
              >
                {t('sidebar.import')}
              </button>
            </div>
            <input
              ref={mcpFileInput}
              id="import-mcp-file"
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) props.onImportMcp(file);
              }}
            />
          </div>
        </div>
      )}

      <div className="sidebar-agent">
        <button
          id="btn-pi-agent"
          className={`sidebar-settings sidebar-pi-agent${props.piAgentConfigured ? ' configured' : ''}`}
          type="button"
          onClick={props.onOpenPiAgent}
          title={props.piAgentSummary}
        >
          <span className="pi-agent-mark" aria-hidden="true">
            π
          </span>
          <span className="sidebar-settings-label">{t('piAgent.button')}</span>
          <span className="sidebar-settings-theme pi-agent-summary">
            {props.piAgentSummary}
          </span>
        </button>
      </div>

      <div className="sidebar-global">
        <button
          id="btn-global-settings"
          className="sidebar-settings"
          type="button"
          onClick={props.onOpenSettings}
        >
          <SettingsIcon />
          <span className="sidebar-settings-label">{t('sidebar.globalSettings')}</span>
          <span className="sidebar-settings-theme">
            {props.themeLabel} · {languageLabel(language)}
          </span>
        </button>
      </div>
    </aside>
  );
}
