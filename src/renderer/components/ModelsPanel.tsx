import { Fragment } from 'react';
import type {
  DeepProbeRun,
  LimitSource,
  ModelConfig,
  ModelProfile,
  ModelTypeSummary,
  ProbeId,
  ProviderCheck,
  PublicProvider,
  TestResult,
} from '../types';
import {
  capabilitySourceLabel,
  formatRelative,
  formatTime,
  formatTokens,
  limitSourceLabel,
  probeStatus,
  reasoningLabel,
} from '../utils';
import { useI18n } from '../i18n';
import type { MessageKey } from '../messages';

interface ModelsPanelProps {
  provider: PublicProvider | null;
  names: string[];
  savedModels: Map<string, ModelConfig>;
  modelTypes: Record<string, ModelTypeSummary>;
  modelProfiles: Record<string, ModelProfile>;
  expandedModels: Set<string>;
  onToggleExpand: (name: string) => void;
  checking: boolean;
  check: ProviderCheck | null;
  modelInput: string;
  result: TestResult | null;
  testing: boolean;
  identifying: boolean;
  prompt: string;
  timeoutMs: number;
  onModelInput: (value: string) => void;
  onSelectModel: (name: string) => void;
  onTestModel: (model?: string) => void;
  onIdentifyModel: (model?: string) => void;
  onRefresh: () => void;
  onTestAllModels: () => void;
  onAddModel: () => void;
  testingAllModels: { current: number; total: number } | null;
  deepProbing: boolean;
  deepResults: Record<string, DeepProbeRun>;
  onDeepIdentifyModel: (model?: string) => void;
  onRemoveModel: (id: string) => void;
  onPromptChange: (value: string) => void;
  onTimeoutChange: (value: number) => void;
}

function ResultCard({ result }: { result: TestResult }) {
  const { t } = useI18n();
  const meta = [
    result.status ? `HTTP ${result.status}` : null,
    result.model ? t('models.resultModel', { model: result.model }) : null,
    result.usage?.inputTokens !== undefined
      ? t('models.resultInput', { count: result.usage.inputTokens })
      : null,
    result.usage?.outputTokens !== undefined
      ? t('models.resultOutput', { count: result.usage.outputTokens })
      : null,
  ].filter(Boolean) as string[];

  return (
    <div className={`result ${result.ok ? 'ok' : 'fail'}`} id="test-result" aria-live="polite">
      <div className="result-head">
        <span className="result-icon">{result.ok ? '✓' : '✕'}</span>
        <div className="result-title">
          <strong>{result.ok ? t('models.resultOk') : t('models.resultFail')}</strong>
          <span>{formatTime(result.testedAt)}</span>
        </div>
        <span className="latency-chip">{Number(result.latencyMs) || 0} ms</span>
      </div>
      {result.ok ? (
        <pre className="reply">{result.reply}</pre>
      ) : (
        <p className="error-text">{result.error}</p>
      )}
      <div className="result-meta">
        {meta.map((entry) => (
          <span key={entry}>{entry}</span>
        ))}
      </div>
    </div>
  );
}

function TestingCard() {
  const { t } = useI18n();
  return (
    <div className="result" id="test-result" aria-live="polite">
      <div className="result-head">
        <span className="spinner" />
        <div className="result-title">
          <strong>{t('models.testingCardTitle')}</strong>
          <span>{t('models.testingCardSub')}</span>
        </div>
      </div>
    </div>
  );
}

export function ModelsPanel(props: ModelsPanelProps) {
  const { t } = useI18n();
  const { provider } = props;
  const selected = props.modelInput.trim();

  let hint = t('models.hintDefault');
  if (props.checking) {
    hint = t('models.hintChecking');
  } else if (props.check && !props.check.ok) {
    hint = t('models.hintFailed', { error: props.check.error ?? t('common.unknownError') });
  } else if (props.names.length === 0) {
    hint = t('models.hintEmpty');
  }

  return (
    <section className="panel models-panel">
      <div className="panel-head">
        <h2>{t('models.title')}</h2>
        <span id="model-count" className="badge">
          {provider ? props.names.length : 0}
        </span>
        <button
          id="btn-refresh-models"
          className="btn btn-sm"
          type="button"
          disabled={Boolean(props.testingAllModels)}
          onClick={props.onRefresh}
        >
          {t('models.fetchList')}
        </button>
        <button
          id="btn-test-all-models"
          className="btn btn-sm"
          type="button"
          hidden={!provider}
          disabled={Boolean(props.testingAllModels) || props.testing}
          onClick={props.onTestAllModels}
        >
          {props.testingAllModels
            ? t('models.testing', {
                current: props.testingAllModels.current,
                total: props.testingAllModels.total,
              })
            : t('models.testAll')}
        </button>
        <button
          id="btn-add-model"
          className="btn btn-sm"
          type="button"
          hidden={!provider}
          disabled={Boolean(props.testingAllModels) || props.deepProbing}
          onClick={props.onAddModel}
        >
          {t('models.add')}
        </button>
      </div>
      <p id="models-provider" className="panel-sub">
        {provider ? `${provider.name} · ${provider.baseUrl}` : t('models.notSelected')}
      </p>

      {provider ? (
        <div id="models-body" className="models-body">
          <p id="models-hint" className="models-hint muted">
            {hint}
          </p>

          <div className="model-table-wrap">
            <table className="model-table">
              <thead>
                <tr>
                  <th>{t('models.colModel')}</th>
                  <th>{t('models.colType')}</th>
                  <th>{t('models.colStatus')}</th>
                  <th>{t('models.colLatency')}</th>
                  <th>{t('models.colLastTest')}</th>
                  <th className="model-actions-head">{t('models.colActions')}</th>
                </tr>
              </thead>
              <tbody id="model-list">
                {props.names.map((name) => {
                  const model = props.savedModels.get(name);
                  const lastTest = model?.lastTest;
                  const statusLabel = !model
                    ? t('models.statusUnrecorded')
                    : lastTest
                      ? lastTest.ok
                        ? t('models.statusOk')
                        : t('models.statusFail')
                      : t('models.statusUntested');
                  const statusClass = lastTest ? (lastTest.ok ? 'ok' : 'fail') : 'muted';
                  const typeLabel = props.modelTypes[name]?.label ?? '—';
                  const profile = props.modelProfiles[name];
                  const deep = props.deepResults[name];
                  const expanded = props.expandedModels.has(name);

                  return (
                    <Fragment key={name}>
                    <tr
                      className={name === selected ? 'selected' : ''}
                      data-model={name}
                      tabIndex={0}
                      onClick={() => props.onSelectModel(name)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          props.onSelectModel(name);
                        }
                      }}
                    >
                      <td className="model-name-cell" title={name}>
                        <span className="model-name-flex">
                          <button
                            className="row-toggle"
                            type="button"
                            aria-expanded={expanded}
                            aria-label={expanded ? t('models.collapse') : t('models.expand')}
                            onClick={(event) => {
                              event.stopPropagation();
                              props.onToggleExpand(name);
                            }}
                          >
                            {expanded ? '▾' : '▸'}
                          </button>
                          <span className="model-name-text">{name}</span>
                        </span>
                      </td>
                      <td>
                        <span className="model-type">{typeLabel}</span>
                      </td>
                      <td>
                        <span className={`status-text ${statusClass}`}>{statusLabel}</span>
                      </td>
                      <td>{lastTest ? `${Number(lastTest.latencyMs) || 0} ms` : '—'}</td>
                      <td>{lastTest ? formatRelative(lastTest.testedAt) : '—'}</td>
                      <td>
                        <div className="model-actions">
                          <button
                            className="link-btn"
                            type="button"
                            data-test-model={name}
                            disabled={Boolean(props.testingAllModels) || props.testing}
                            onClick={(event) => {
                              event.stopPropagation();
                              props.onSelectModel(name);
                              props.onTestModel(name);
                            }}
                          >
                            {t('models.test')}
                          </button>
                          <button
                            className="link-btn"
                            type="button"
                            data-deep-identify-model={name}
                            disabled={Boolean(props.testingAllModels) || props.deepProbing}
                            onClick={(event) => {
                              event.stopPropagation();
                              props.onSelectModel(name);
                              props.onDeepIdentifyModel(name);
                            }}
                          >
                            {t('models.deepIdentify')}
                          </button>
                          {model ? (
                            <button
                              className="link-btn danger"
                              type="button"
                              title={t('models.removeTitle')}
                              disabled={Boolean(props.testingAllModels)}
                              onClick={(event) => {
                                event.stopPropagation();
                                props.onRemoveModel(model.id);
                              }}
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="model-detail-row">
                        <td colSpan={6}>
                          <ModelDetail model={model} profile={profile} deep={deep} />
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="model-test-row">
            <input
              id="f-model"
              type="text"
              value={props.modelInput}
              placeholder={t('models.placeholder')}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => props.onModelInput(event.target.value)}
            />
            <button
              id="btn-test"
              className="btn btn-accent"
              type="button"
              disabled={props.testing || Boolean(props.testingAllModels)}
              onClick={() => props.onTestModel()}
            >
              {props.testing ? t('models.testingButton') : t('models.testModel')}
            </button>
            <button
              id="btn-identify"
              className="btn"
              type="button"
              disabled={props.identifying || Boolean(props.testingAllModels)}
              onClick={() => props.onIdentifyModel()}
            >
              {props.identifying ? t('models.identifying') : t('models.identify')}
            </button>
          </div>

          <details className="advanced">
            <summary>{t('models.params')}</summary>
            <div className="grid-2">
              <label className="field">
                <span className="label">{t('models.prompt')}</span>
                <input
                  id="f-prompt"
                  type="text"
                  value={props.prompt}
                  onChange={(event) => props.onPromptChange(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="label">{t('models.timeout')}</span>
                <input
                  id="f-timeout"
                  type="number"
                  min={1000}
                  max={120000}
                  step={500}
                  value={props.timeoutMs}
                  onChange={(event) => props.onTimeoutChange(Number(event.target.value))}
                />
              </label>
            </div>
          </details>

          {props.testing ? (
            <TestingCard />
          ) : props.result ? (
            <ResultCard result={props.result} />
          ) : (
            <div id="test-result" className="result hidden" aria-live="polite" />
          )}
        </div>
      ) : (
        <div id="models-empty" className="empty-state">
          <p>{t('models.chooseProvider')}</p>
        </div>
      )}
    </section>
  );
}

type CapabilityKey = 'chat' | 'json' | 'image' | 'text' | 'audio' | 'video';

const CAPABILITIES: Array<{ key: CapabilityKey; labelKey: MessageKey }> = [
  { key: 'chat', labelKey: 'models.capability.chat' },
  { key: 'json', labelKey: 'models.capability.json' },
  { key: 'image', labelKey: 'models.capability.image' },
  { key: 'text', labelKey: 'models.capability.text' },
  { key: 'audio', labelKey: 'models.capability.audio' },
  { key: 'video', labelKey: 'models.capability.video' },
];

function capMini(value: boolean | null): { icon: string; className: string } {
  if (value === true) return { icon: '✓', className: ' ok' };
  if (value === false) return { icon: '✕', className: '' };
  return { icon: '?', className: ' unknown' };
}

function LimitMini({ value, source }: { value: number | null; source: LimitSource }) {
  const { t } = useI18n();
  if (value === null) return <span>{t('common.unknown')}</span>;
  return (
    <span>
      {formatTokens(value)}
      <span className="detail-badge">{limitSourceLabel(source)}</span>
    </span>
  );
}

const DEEP_CAPABILITIES: Array<{ id: ProbeId; labelKey: MessageKey }> = [
  { id: 'baseline', labelKey: 'models.deepCapability.baseline' },
  { id: 'json', labelKey: 'models.deepCapability.json' },
  { id: 'image', labelKey: 'models.deepCapability.image' },
  { id: 'tools', labelKey: 'models.deepCapability.tools' },
  { id: 'stream', labelKey: 'models.deepCapability.stream' },
  { id: 'reasoning', labelKey: 'models.deepCapability.reasoning' },
];

function ProfileGrid({ profile }: { profile?: ModelProfile }) {
  const { t } = useI18n();
  if (!profile) return <p className="detail-note">{t('models.profileEmpty')}</p>;

  return (
    <dl className="detail-grid compact">
      <dt>{t('models.maxInput')}</dt>
      <dd>
        <LimitMini value={profile.limits.maxInputTokens} source={profile.limits.sources.maxInput} />
      </dd>
      <dt>{t('models.maxOutput')}</dt>
      <dd>
        <LimitMini
          value={profile.limits.maxOutputTokens}
          source={profile.limits.sources.maxOutput}
        />
      </dd>
      <dt>{t('models.contextWindow')}</dt>
      <dd>
        <LimitMini
          value={profile.limits.contextWindow}
          source={profile.limits.sources.context}
        />
      </dd>
      <dt>{t('models.reasoningLevel')}</dt>
      <dd>
        {profile.reasoning.levels.length > 0 ? (
          <span className="reasoning-levels">
            {profile.reasoning.levels.map((level) => (
              <span className="tag" key={level}>
                {level}
              </span>
            ))}
          </span>
        ) : (
          <span>{reasoningLabel(profile.reasoning)}</span>
        )}
        {profile.reasoning.parameter ? (
          <span className="reasoning-param">
            {t('models.reasoningParam', { param: profile.reasoning.parameter })}
          </span>
        ) : null}
      </dd>
    </dl>
  );
}

function ModelDetail({
  model,
  profile,
  deep,
}: {
  model?: ModelConfig;
  profile?: ModelProfile;
  deep?: DeepProbeRun;
}) {
  const { t } = useI18n();
  const lastTest = model?.lastTest;
  const hasDeep = Boolean(deep && deep.probes.length > 0);

  return (
    <div className="model-detail">
      <div className="model-detail-col">
        <h4>{hasDeep ? t('models.deepResult') : t('models.capabilitiesLimits')}</h4>
        {hasDeep && deep ? (
          <>
            <div className="model-detail-tags">
              {DEEP_CAPABILITIES.map(({ id, labelKey }) => {
                const probe = deep.probes.find((entry) => entry.id === id);
                if (!probe) return null;
                const state = capMini(probe.skipped ? null : probe.supported);
                return (
                  <span className={`cap-mini${state.className}`} key={id}>
                    {state.icon} {t(labelKey)}
                  </span>
                );
              })}
            </div>
            <dl className="detail-grid compact">
              {deep.probes.map((probe) => {
                const status = probeStatus(probe);
                return (
                  <Fragment key={probe.id}>
                    <dt>{probe.label}</dt>
                    <dd>
                      <span className={`probe-badge ${status.className}`}>{status.label}</span>
                      {probe.skipped
                        ? ` ${t('models.probeNotRun')}`
                        : ` ${Number(probe.latencyMs) || 0} ms`}
                      {probe.note ? (
                        <span className="detail-note"> · {probe.note}</span>
                      ) : null}
                    </dd>
                  </Fragment>
                );
              })}
            </dl>
            <ProfileGrid profile={profile} />
            <p className="detail-note">
              {t('models.deepSource', { time: formatTime(deep.testedAt) })}
            </p>
          </>
        ) : profile ? (
          <>
            <div className="model-detail-tags">
              {CAPABILITIES.map(({ key, labelKey }) => {
                const state = capMini(profile.capabilities[key]);
                return (
                  <span className={`cap-mini${state.className}`} key={key}>
                    {state.icon} {t(labelKey)}
                  </span>
                );
              })}
            </div>
            <ProfileGrid profile={profile} />
            <p className="detail-note">
              {t('models.capabilitySource', {
                source: capabilitySourceLabel(profile.capabilities.source),
              })}
              {profile.catalog ? t('models.catalogParent', { id: profile.catalog.id }) : ''}
            </p>
            <p className="detail-note">{t('models.noDeep')}</p>
          </>
        ) : (
          <p className="detail-note">{t('models.noProfile')}</p>
        )}
      </div>

      <div className="model-detail-col">
        <h4>{t('models.lastTest')}</h4>
        {lastTest ? (
          <>
            <div className="detail-status">
              <span className={lastTest.ok ? 'ok-badge' : 'fail-badge'}>
                {lastTest.ok ? t('models.lastTestOk') : t('models.lastTestFail')}
              </span>
              {lastTest.status ? <span>HTTP {lastTest.status}</span> : null}
              <span>{Number(lastTest.latencyMs) || 0} ms</span>
              {lastTest.usage?.inputTokens !== undefined ? (
                <span>{t('models.resultInput', { count: lastTest.usage.inputTokens })}</span>
              ) : null}
              {lastTest.usage?.outputTokens !== undefined ? (
                <span>{t('models.resultOutput', { count: lastTest.usage.outputTokens })}</span>
              ) : null}
            </div>
            <pre className={`detail-block compact${lastTest.ok ? '' : ' error'}`}>
              {lastTest.ok
                ? (lastTest.reply ?? '')
                : (lastTest.error ?? t('common.unknownError'))}
            </pre>
            <p className="detail-note">{formatTime(lastTest.testedAt)}</p>
          </>
        ) : (
          <p className="detail-note">{t('models.notTested')}</p>
        )}
      </div>
    </div>
  );
}
