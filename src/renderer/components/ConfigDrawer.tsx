import { useState } from 'react';
import { api, errorMessage } from '../api';
import type { ProviderKind, PublicProvider } from '../types';
import { PRESETS } from '../utils';

interface ConfigDrawerProps {
  provider: PublicProvider | null;
  onClose: () => void;
  onSaved: (provider: PublicProvider) => void;
  onDelete: (id: string) => void;
  notify: (message: string, type?: 'info' | 'ok' | 'error' | 'warn') => void;
}

export function ConfigDrawer(props: ConfigDrawerProps) {
  const { provider } = props;
  const [name, setName] = useState(provider?.name ?? '');
  const [kind, setKind] = useState<ProviderKind>(provider?.kind ?? 'openai');
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? '');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ message: string; type: '' | 'ok' | 'error' }>({
    message: '',
    type: '',
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setStatus({ message: '请填写名称', type: 'error' });
    if (!baseUrl.trim()) return setStatus({ message: '请填写 Base URL', type: 'error' });

    const payload: Record<string, unknown> = {
      name: name.trim(),
      kind,
      baseUrl: baseUrl.trim(),
    };
    if (apiKey.trim()) payload.apiKey = apiKey.trim();

    setSaving(true);
    setStatus({ message: '', type: '' });

    try {
      const data = await api<{ provider: PublicProvider }>(
        provider ? `/api/providers/${provider.id}` : '/api/providers',
        { method: provider ? 'PUT' : 'POST', body: JSON.stringify(payload) },
      );
      setStatus({ message: '已保存', type: 'ok' });
      setApiKey('');
      props.onSaved(data.provider);
    } catch (err) {
      const message = errorMessage(err);
      setStatus({ message, type: 'error' });
      props.notify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="config-drawer"
      className="drawer config-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="editor-title"
    >
      <div className="drawer-backdrop" onClick={props.onClose} />
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div>
            <h2 id="editor-title">{provider?.name ?? '新建 Provider'}</h2>
            <p className="drawer-sub">配置连接信息</p>
          </div>
          <div className="drawer-actions">
            {provider ? (
              <button
                id="btn-delete"
                className="btn btn-danger btn-sm"
                type="button"
                onClick={() => props.onDelete(provider.id)}
              >
                删除
              </button>
            ) : null}
            <button id="btn-close-config" className="btn btn-sm" type="button" onClick={props.onClose}>
              关闭
            </button>
          </div>
        </div>

        <div className="drawer-body config-body">
          <form id="provider-form" className="form" noValidate onSubmit={submit}>
            <div className="grid-2">
              <label className="field">
                <span className="label">名称</span>
                <input
                  id="f-name"
                  type="text"
                  maxLength={80}
                  placeholder="OpenAI 官方"
                  autoComplete="off"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="label">协议</span>
                <select
                  id="f-kind"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as ProviderKind)}
                >
                  <option value="openai">OpenAI · /chat/completions</option>
                  <option value="openai-responses">OpenAI · /responses</option>
                  <option value="anthropic">Anthropic · /messages</option>
                </select>
              </label>
            </div>

            <div className="field">
              <span className="label">
                Base URL <small>API 根路径，通常以 /v1 结尾</small>
              </span>
              <div className="input-row">
                <select
                  id="preset"
                  className="preset"
                  aria-label="从常用服务填充"
                  value=""
                  onChange={(event) => {
                    const preset = PRESETS.find((entry) => entry.label === event.target.value);
                    if (!preset) return;
                    setKind(preset.kind);
                    setBaseUrl(preset.baseUrl);
                  }}
                >
                  <option value="">常用服务…</option>
                  {PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.label}>
                      {preset.label}
                    </option>
                  ))}
                </select>
                <input
                  id="f-baseurl"
                  type="url"
                  placeholder="https://api.openai.com/v1"
                  spellCheck={false}
                  autoComplete="off"
                  value={baseUrl}
                  onChange={(event) => setBaseUrl(event.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <span className="label">
                API Key <small id="key-hint">{provider?.hasApiKey ? '已保存，留空则沿用' : '本地服务可留空'}</small>
              </span>
              <div className="input-row">
                <input
                  id="f-apikey"
                  type={showKey ? 'text' : 'password'}
                  placeholder={
                    provider?.hasApiKey ? `${provider.apiKeyMasked} · 留空沿用` : 'sk-...'
                  }
                  autoComplete="new-password"
                  spellCheck={false}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                />
                <button
                  id="btn-toggle-key"
                  className="btn btn-sm"
                  type="button"
                  onClick={() => setShowKey((value) => !value)}
                >
                  {showKey ? '隐藏' : '显示'}
                </button>
              </div>
            </div>

            <div className="form-actions">
              <button id="btn-save" className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? '保存中…' : '保存'}
              </button>
              <span
                id="form-status"
                className={`form-status${status.type ? ` ${status.type}` : ''}`}
                role="status"
              >
                {status.message}
              </span>
            </div>
          </form>
        </div>
      </aside>
    </div>
  );
}
