import { useState } from 'react';
import { api, errorMessage } from '../api';
import type { ProviderKind, PublicProvider } from '../types';
import { PRESETS } from '../utils';
import { useI18n } from '../i18n';

interface ConfigDrawerProps {
  provider: PublicProvider | null;
  onClose: () => void;
  onSaved: (provider: PublicProvider) => void;
  onDelete: (id: string) => void;
  notify: (message: string, type?: 'info' | 'ok' | 'error' | 'warn') => void;
}

export function ConfigDrawer(props: ConfigDrawerProps) {
  const { t } = useI18n();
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
    if (!name.trim()) return setStatus({ message: t('config.nameRequired'), type: 'error' });
    if (!baseUrl.trim()) return setStatus({ message: t('config.baseUrlRequired'), type: 'error' });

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
      setStatus({ message: t('config.saved'), type: 'ok' });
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
            <h2 id="editor-title">{provider?.name ?? t('config.newProvider')}</h2>
            <p className="drawer-sub">{t('config.sub')}</p>
          </div>
          <div className="drawer-actions">
            {provider ? (
              <button
                id="btn-delete"
                className="btn btn-danger btn-sm"
                type="button"
                onClick={() => props.onDelete(provider.id)}
              >
                {t('common.delete')}
              </button>
            ) : null}
            <button id="btn-close-config" className="btn btn-sm" type="button" onClick={props.onClose}>
              {t('common.close')}
            </button>
          </div>
        </div>

        <div className="drawer-body config-body">
          <form id="provider-form" className="form" noValidate onSubmit={submit}>
            <div className="grid-2">
              <label className="field">
                <span className="label">{t('config.name')}</span>
                <input
                  id="f-name"
                  type="text"
                  maxLength={80}
                  placeholder={t('config.namePlaceholder')}
                  autoComplete="off"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="label">{t('config.protocol')}</span>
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
                Base URL <small>{t('config.baseUrlHint')}</small>
              </span>
              <div className="input-row">
                <select
                  id="preset"
                  className="preset"
                  aria-label={t('config.presetAria')}
                  value=""
                  onChange={(event) => {
                    const preset = PRESETS.find(
                      (entry) => t(entry.labelKey) === event.target.value,
                    );
                    if (!preset) return;
                    setKind(preset.kind);
                    setBaseUrl(preset.baseUrl);
                  }}
                >
                  <option value="">{t('config.presetPlaceholder')}</option>
                  {PRESETS.map((preset) => (
                    <option key={preset.labelKey} value={t(preset.labelKey)}>
                      {t(preset.labelKey)}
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
                API Key{' '}
                <small id="key-hint">
                  {provider?.hasApiKey ? t('config.apiKeySavedHint') : t('config.apiKeyHint')}
                </small>
              </span>
              <div className="input-row">
                <input
                  id="f-apikey"
                  type={showKey ? 'text' : 'password'}
                  placeholder={
                    provider?.hasApiKey
                      ? t('config.apiKeyPlaceholder', { masked: provider.apiKeyMasked })
                      : 'sk-...'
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
                  {showKey ? t('config.hide') : t('config.show')}
                </button>
              </div>
            </div>

            <div className="form-actions">
              <button id="btn-save" className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? t('config.saving') : t('config.save')}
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
