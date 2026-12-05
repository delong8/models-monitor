import type { ResolvedTheme, ThemePreference } from '../theme';
import { THEME_OPTIONS } from '../theme';
import { LANGUAGE_OPTIONS, useI18n } from '../i18n';
import { languageLabel } from '../messages';
import type { McpServerConfig, PiAgentConfig, PublicProvider } from '../types';
import { providerKindLabel } from '../utils';

interface GlobalSettingsModalProps {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  onChange: (preference: ThemePreference) => void;
  onClose: () => void;
  providers: PublicProvider[];
  mcpServers: McpServerConfig[];
  piAgent: PiAgentConfig;
  onPiAgentChange: (config: PiAgentConfig) => void;
}

export function GlobalSettingsModal(props: GlobalSettingsModalProps) {
  const { t, preference: languagePreference, language, setPreference } = useI18n();
  const selectedProvider =
    props.providers.find((provider) => provider.id === props.piAgent.providerId) ?? null;
  const providerModels = selectedProvider?.models ?? [];

  const changeProvider = (value: string) => {
    const nextProvider = props.providers.find((provider) => provider.id === value) ?? null;
    props.onPiAgentChange({
      providerId: nextProvider?.id ?? null,
      model: nextProvider?.models[0]?.name ?? '',
      mcpServerIds: props.piAgent.mcpServerIds,
    });
  };

  const toggleMcp = (id: string) => {
    const selected = props.piAgent.mcpServerIds.includes(id);
    props.onPiAgentChange({
      ...props.piAgent,
      mcpServerIds: selected
        ? props.piAgent.mcpServerIds.filter((entry) => entry !== id)
        : [...props.piAgent.mcpServerIds, id],
    });
  };

  return (
    <div
      id="settings-modal"
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="modal-backdrop" onClick={props.onClose} />
      <div className="modal-card settings-card">
        <div className="modal-head">
          <div>
            <h2 id="settings-title">{t('settings.title')}</h2>
            <p className="modal-sub">{t('settings.sub')}</p>
          </div>
          <button
            id="btn-close-settings"
            className="btn btn-sm"
            type="button"
            onClick={props.onClose}
          >
            {t('common.close')}
          </button>
        </div>

        <div className="modal-body settings-body">
          <section className="pi-agent-settings">
            <h3 className="settings-section-title">{t('settings.piAgentTitle')}</h3>
            <p className="detail-note settings-note pi-agent-settings-intro">
              {t('settings.piAgentDescription')}
            </p>

            <div className="pi-agent-settings-grid">
              <label className="field">
                <span className="label">{t('settings.piAgentProvider')}</span>
                <select
                  id="pi-agent-provider"
                  value={props.piAgent.providerId ?? ''}
                  disabled={props.providers.length === 0}
                  onChange={(event) => changeProvider(event.target.value)}
                >
                  <option value="">{t('settings.piAgentProviderPlaceholder')}</option>
                  {props.providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name} · {providerKindLabel(provider.kind)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="label">
                  {t('settings.piAgentModel')}
                  {selectedProvider ? (
                    <small>
                      {t('settings.piAgentModelCount', { count: providerModels.length })}
                    </small>
                  ) : null}
                </span>
                <select
                  id="pi-agent-model"
                  value={props.piAgent.model}
                  disabled={!selectedProvider || providerModels.length === 0}
                  onChange={(event) =>
                    props.onPiAgentChange({
                      ...props.piAgent,
                      model: event.target.value,
                    })
                  }
                >
                  <option value="">{t('settings.piAgentModelPlaceholder')}</option>
                  {providerModels.map((model) => (
                    <option key={model.id} value={model.name}>
                      {model.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {props.providers.length === 0 ? (
              <p className="detail-note settings-note">{t('settings.piAgentNoProviders')}</p>
            ) : selectedProvider && providerModels.length === 0 ? (
              <p className="detail-note settings-note">{t('settings.piAgentNoModels')}</p>
            ) : selectedProvider && !props.piAgent.model ? (
              <p className="detail-note settings-note">{t('settings.piAgentIncomplete')}</p>
            ) : !selectedProvider ? (
              <p className="detail-note settings-note">{t('settings.piAgentIncomplete')}</p>
            ) : null}

            <div className="pi-agent-mcp-head">
              <span className="label">{t('settings.piAgentMcpTitle')}</span>
              <span className="pi-agent-selected-count">
                {t('settings.piAgentSelectedCount', {
                  count: props.piAgent.mcpServerIds.length,
                })}
              </span>
            </div>

            {props.mcpServers.length === 0 ? (
              <p className="detail-note settings-note">{t('settings.piAgentMcpNone')}</p>
            ) : (
              <div className="pi-agent-mcp-list">
                {props.mcpServers.map((server) => {
                  const checked = props.piAgent.mcpServerIds.includes(server.id);
                  return (
                    <label
                      key={server.id}
                      className={`pi-agent-mcp-option${checked ? ' active' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMcp(server.id)}
                      />
                      <span className={`mcp-transport ${server.transport}`}>
                        {server.transport === 'stdio'
                          ? 'stdio'
                          : server.transport.toUpperCase()}
                      </span>
                      <span className="pi-agent-mcp-name">{server.name}</span>
                    </label>
                  );
                })}
              </div>
            )}

            <p className="detail-note settings-note pi-agent-settings-note">
              {t('settings.piAgentNote')}
            </p>
          </section>

          <section>
            <h3 className="settings-section-title">{t('settings.appearanceTitle')}</h3>
            <div
              className="theme-options"
              role="radiogroup"
              aria-label={t('settings.appearanceAria')}
            >
              {THEME_OPTIONS.map((option) => {
                const active = props.preference === option.value;
                return (
                  <button
                    key={option.value}
                    id={`theme-option-${option.value}`}
                    className={`theme-option${active ? ' active' : ''}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => props.onChange(option.value)}
                  >
                    <span className={`theme-preview theme-preview-${option.value}`}>
                      <span className="theme-preview-side" />
                      <span className="theme-preview-main">
                        <span className="theme-preview-bar" />
                        <span className="theme-preview-line long" />
                        <span className="theme-preview-line short" />
                      </span>
                      <span className="theme-preview-accent" />
                    </span>
                    <span className="theme-option-text">
                      <strong>{t(option.labelKey)}</strong>
                      <small>{t(option.descriptionKey)}</small>
                    </span>
                    {active ? (
                      <span className="theme-check" aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="detail-note settings-note">
              {props.preference === 'system'
                ? t('settings.systemFollowing', {
                    theme: props.resolved === 'dark' ? t('theme.dark') : t('theme.light'),
                  })
                : t('settings.savedLocally')}
            </p>
          </section>

          <section>
            <h3 className="settings-section-title">{t('settings.languageTitle')}</h3>
            <div
              className="language-options"
              role="radiogroup"
              aria-label={t('settings.languageAria')}
            >
              {LANGUAGE_OPTIONS.map((option) => {
                const active = languagePreference === option.value;
                return (
                  <button
                    key={option.value}
                    id={`language-option-${option.value}`}
                    className={`language-option${active ? ' active' : ''}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPreference(option.value)}
                  >
                    <span>{t(option.labelKey)}</span>
                    {active ? (
                      <span className="theme-check" aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="detail-note settings-note">{t('settings.languageDescription')}</p>
            <p className="detail-note settings-note">
              {languagePreference === 'system'
                ? t('settings.languageSystemNote', { language: languageLabel(language) })
                : t('settings.languageSavedNote')}
            </p>
          </section>
        </div>

        <div className="modal-foot">
          <button
            id="btn-settings-done"
            className="btn btn-primary"
            type="button"
            onClick={props.onClose}
          >
            {t('settings.done')}
          </button>
        </div>
      </div>
    </div>
  );
}
