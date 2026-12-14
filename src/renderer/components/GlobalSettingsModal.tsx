import { useState } from 'react';
import type { ResolvedTheme, ThemePreference } from '../theme';
import { THEME_OPTIONS } from '../theme';
import { LANGUAGE_OPTIONS, useI18n } from '../i18n';
import { languageLabel } from '../messages';
import type {
  McpServerConfig,
  PiAgentConfig,
  PiAgentMacroPrompt,
  PublicProvider,
} from '../types';
import { providerKindLabel } from '../utils';

interface GlobalSettingsModalProps {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  onChange: (preference: ThemePreference) => void;
  onClose: () => void;
  providers: PublicProvider[];
  mcpServers: McpServerConfig[];
  piAgent: PiAgentConfig;
  onPiAgentChange: (config: PiAgentConfig) => void | Promise<void>;
}

const MAX_SYSTEM_PROMPT_CHARS = 20_000;
const MAX_MACRO_PROMPTS = 30;
const MAX_MACRO_TITLE_CHARS = 60;
const MAX_MACRO_PROMPT_CHARS = 10_000;

function newMacroId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'macro-' + Date.now() + '-' + Math.random().toString(16).slice(2);
}

export function GlobalSettingsModal(props: GlobalSettingsModalProps) {
  const { t, preference: languagePreference, language, setPreference } = useI18n();
  const selectedProvider =
    props.providers.find((provider) => provider.id === props.piAgent.providerId) ?? null;
  const providerModels = selectedProvider?.models ?? [];
  const [systemPrompt, setSystemPrompt] = useState(props.piAgent.systemPrompt);
  const [macros, setMacros] = useState<PiAgentMacroPrompt[]>(props.piAgent.macroPrompts);
  const [savingPrompts, setSavingPrompts] = useState(false);

  const changeProvider = (value: string) => {
    const nextProvider = props.providers.find((provider) => provider.id === value) ?? null;
    props.onPiAgentChange({
      ...props.piAgent,
      providerId: nextProvider?.id ?? null,
      model: nextProvider?.models[0]?.name ?? '',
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

  const macrosValid = macros.every((macro) => macro.title.trim() && macro.prompt.trim());
  const promptsDirty =
    systemPrompt !== props.piAgent.systemPrompt ||
    macros.length !== props.piAgent.macroPrompts.length ||
    macros.some((macro, index) => {
      const saved = props.piAgent.macroPrompts[index];
      return (
        !saved ||
        saved.id !== macro.id ||
        saved.title !== macro.title ||
        saved.prompt !== macro.prompt
      );
    });

  const addMacro = () => {
    if (macros.length >= MAX_MACRO_PROMPTS) return;
    setMacros((prev) => [...prev, { id: newMacroId(), title: '', prompt: '' }]);
  };

  const updateMacro = (id: string, patch: Partial<PiAgentMacroPrompt>) => {
    setMacros((prev) =>
      prev.map((macro) => (macro.id === id ? { ...macro, ...patch } : macro)),
    );
  };

  const removeMacro = (id: string) => {
    setMacros((prev) => prev.filter((macro) => macro.id !== id));
  };

  const savePrompts = async () => {
    if (savingPrompts || !macrosValid) return;
    const nextSystemPrompt = systemPrompt.trim();
    const nextMacros = macros.map((macro) => ({
      ...macro,
      title: macro.title.trim(),
      prompt: macro.prompt.trim(),
    }));
    setSavingPrompts(true);
    try {
      await props.onPiAgentChange({
        ...props.piAgent,
        systemPrompt: nextSystemPrompt,
        macroPrompts: nextMacros,
      });
      setSystemPrompt(nextSystemPrompt);
      setMacros(nextMacros);
    } finally {
      setSavingPrompts(false);
    }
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

            <div className="pi-agent-prompt-head">
              <span className="label">{t('settings.piAgentSystemTitle')}</span>
            </div>
            <textarea
              id="pi-agent-system-prompt"
              rows={4}
              maxLength={MAX_SYSTEM_PROMPT_CHARS}
              value={systemPrompt}
              placeholder={t('settings.piAgentSystemPlaceholder')}
              onChange={(event) => setSystemPrompt(event.target.value)}
            />
            <p className="detail-note settings-note">
              {t('settings.piAgentSystemNote')}
            </p>

            <div className="pi-agent-mcp-head">
              <span className="label">{t('settings.piAgentMacroTitle')}</span>
              <span className="pi-agent-selected-count">
                {t('settings.piAgentMacroCount', { count: macros.length })}
              </span>
            </div>
            <p className="detail-note settings-note">{t('settings.piAgentMacroNote')}</p>

            {macros.length === 0 ? (
              <p className="detail-note settings-note">{t('settings.piAgentMacroEmpty')}</p>
            ) : (
              <div className="pi-agent-macro-editor">
                {macros.map((macro, index) => (
                  <div className="pi-agent-macro-row" key={macro.id}>
                    <div className="pi-agent-macro-row-head">
                      <input
                        className="pi-agent-macro-title"
                        value={macro.title}
                        maxLength={MAX_MACRO_TITLE_CHARS}
                        placeholder={t('settings.piAgentMacroNamePlaceholder')}
                        aria-label={t('settings.piAgentMacroName') + ' ' + (index + 1)}
                        onChange={(event) =>
                          updateMacro(macro.id, { title: event.target.value })
                        }
                      />
                      <button
                        className="btn btn-sm btn-danger"
                        type="button"
                        onClick={() => removeMacro(macro.id)}
                      >
                        {t('common.delete')}
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={macro.prompt}
                      maxLength={MAX_MACRO_PROMPT_CHARS}
                      placeholder={t('settings.piAgentMacroPromptPlaceholder')}
                      aria-label={t('settings.piAgentMacroPrompt') + ' ' + (index + 1)}
                      onChange={(event) =>
                        updateMacro(macro.id, { prompt: event.target.value })
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="pi-agent-macro-actions">
              <button
                className="btn btn-sm"
                type="button"
                disabled={macros.length >= MAX_MACRO_PROMPTS}
                title={t('settings.piAgentMacroLimit')}
                onClick={addMacro}
              >
                {t('settings.piAgentMacroAdd')}
              </button>
            </div>
            {!macrosValid ? (
              <p className="detail-note settings-note pi-agent-prompts-invalid">
                {t('settings.piAgentPromptsInvalid')}
              </p>
            ) : null}
            <div className="pi-agent-prompts-foot">
              <span className="pi-agent-prompts-status">
                {promptsDirty
                  ? t('settings.piAgentPromptsUnsaved')
                  : t('settings.piAgentPromptsClean')}
              </span>
              <button
                className="btn btn-sm btn-primary"
                type="button"
                disabled={!promptsDirty || !macrosValid || savingPrompts}
                onClick={() => void savePrompts()}
              >
                {savingPrompts ? t('common.saving') : t('settings.piAgentPromptsSave')}
              </button>
            </div>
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
