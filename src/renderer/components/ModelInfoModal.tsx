import type { LimitSource, ModelInfo } from '../types';
import {
  capabilitySourceLabel,
  catalogMatchLabel,
  formatTokens,
  limitSourceLabel,
  providerKindLabel,
  reasoningLabel,
} from '../utils';
import { useI18n } from '../i18n';
import type { MessageKey } from '../messages';

interface ModelInfoModalProps {
  info: ModelInfo;
  providerHasKey: boolean;
  timeoutMs: number;
  onClose: () => void;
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

function capabilityState(value: boolean | null): {
  status: 'supported' | 'unsupported' | 'unknown';
  icon: string;
} {
  if (value === true) return { status: 'supported', icon: '✓' };
  if (value === false) return { status: 'unsupported', icon: '✕' };
  return { status: 'unknown', icon: '?' };
}

function LimitValue({ value, source }: { value: number | null; source: LimitSource }) {
  const { t } = useI18n();
  if (value === null) return <span>{t('common.unknown')}</span>;
  return (
    <span>
      {formatTokens(value)}
      <span className="detail-badge">{limitSourceLabel(source)}</span>
    </span>
  );
}

export function ModelInfoModal(props: ModelInfoModalProps) {
  const { t } = useI18n();
  const { info } = props;
  const profile = info.profile;
  const baseUrl = String(info.baseUrl ?? '').replace(/\/+$/, '');

  return (
    <div
      id="model-info-modal"
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-info-title"
    >
      <div className="modal-backdrop" onClick={props.onClose} />
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h2 id="model-info-title">{t('modelInfo.title')}</h2>
            <p id="model-info-sub" className="modal-sub">
              {info.providerName} · {info.model}
            </p>
          </div>
          <button
            id="btn-close-model-info"
            className="btn btn-sm"
            type="button"
            onClick={props.onClose}
          >
            {t('common.close')}
          </button>
        </div>

        <div id="model-info-body" className="modal-body">
          {info.listOk ? null : (
            <div className="info-warning">
              {t('modelInfo.listError', { error: info.listError ?? t('common.unknownError') })}
            </div>
          )}

          <section className="detail-section">
            <h3>{t('modelInfo.basic')}</h3>
            <div className="tag-list">
              <span className="tag type">{profile.categoryLabel}</span>
              <span className="tag">{providerKindLabel(info.kind)}</span>
              <span className="tag">
                {profile.catalog
                  ? t('modelInfo.catalogMetadata')
                  : info.metadata
                    ? t('modelInfo.metadataInferred')
                    : t('modelInfo.nameInferred')}
              </span>
              {profile.catalog ? (
                <span className="tag">{t('modelInfo.catalog', { id: profile.catalog.id })}</span>
              ) : null}
            </div>
            <dl className="detail-grid">
              <dt>{t('modelInfo.modelId')}</dt>
              <dd>{info.model}</dd>
              <dt>{t('modelInfo.provider')}</dt>
              <dd>{info.providerName}</dd>
              <dt>{t('modelInfo.upstreamModels')}</dt>
              <dd>{Number(info.modelsCount) || 0}</dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>{t('modelInfo.apiConfig')}</h3>
            <dl className="detail-grid">
              <dt>{t('modelInfo.interface')}</dt>
              <dd>
                POST {baseUrl}
                {profile.interfacePath}
              </dd>
              <dt>{t('modelInfo.auth')}</dt>
              <dd>
                {props.providerHasKey ? t('modelInfo.authWithKey') : t('modelInfo.authWithoutKey')}
              </dd>
              <dt>{t('modelInfo.testTimeout')}</dt>
              <dd>{props.timeoutMs} ms</dd>
              <dt>{t('modelInfo.testOutputLimit')}</dt>
              <dd>
                {info.kind === 'openai-responses' ? 'max_output_tokens' : 'max_tokens'} 64
              </dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>{t('modelInfo.catalogTitle')}</h3>
            {profile.catalog ? (
              <>
                <dl className="detail-grid">
                  <dt>{t('modelInfo.canonicalName')}</dt>
                  <dd>{profile.catalog.id}</dd>
                  <dt>{t('modelInfo.vendorFamily')}</dt>
                  <dd>
                    {profile.catalog.vendor} · {profile.catalog.family}
                  </dd>
                  <dt>{t('modelInfo.matchMethod')}</dt>
                  <dd>
                    {catalogMatchLabel(profile.catalog.matchKind)}
                    {profile.catalog.matchedName !== profile.catalog.id
                      ? `（${profile.catalog.matchedName}）`
                      : ''}
                  </dd>
                </dl>
                {profile.configNotes.length > 0 ? (
                  <ul className="info-notes">
                    {profile.configNotes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="detail-note">{t('modelInfo.noConfigNotes')}</p>
                )}
              </>
            ) : (
              <p className="detail-note">
                {t('modelInfo.catalogMiss')}
              </p>
            )}
          </section>

          <section className="detail-section">
            <h3>{t('modelInfo.capabilities')}</h3>
            <div className="capability-grid">
              {CAPABILITIES.map(({ key, labelKey }) => {
                const state = capabilityState(profile.capabilities[key]);
                const stateText =
                  state.status === 'supported'
                    ? t('utils.probe.supported')
                    : state.status === 'unsupported'
                      ? t('utils.probe.unsupported')
                      : t('utils.probe.undetermined');
                return (
                  <div className={`capability ${state.status}`} key={key}>
                    <span className="capability-icon">{state.icon}</span>
                    <span>{t(labelKey)}</span>
                    <span className="capability-state">{stateText}</span>
                  </div>
                );
              })}
            </div>
            <p className="detail-note">
              {t('modelInfo.capabilitySource', {
                source: capabilitySourceLabel(profile.capabilities.source),
              })}
            </p>
            <dl className="detail-grid">
              <dt>{t('modelInfo.maxInput')}</dt>
              <dd>
                <LimitValue
                  value={profile.limits.maxInputTokens}
                  source={profile.limits.sources.maxInput}
                />
              </dd>
              <dt>{t('modelInfo.maxOutput')}</dt>
              <dd>
                <LimitValue
                  value={profile.limits.maxOutputTokens}
                  source={profile.limits.sources.maxOutput}
                />
              </dd>
              <dt>{t('modelInfo.contextWindow')}</dt>
              <dd>
                <LimitValue
                  value={profile.limits.contextWindow}
                  source={profile.limits.sources.context}
                />
              </dd>
              <dt>{t('modelInfo.reasoningLevel')}</dt>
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
                {profile.reasoning.source !== 'unknown' ? (
                  <span className="detail-badge">
                    {profile.reasoning.source === 'metadata'
                      ? t('modelInfo.metadataSource')
                      : t('modelInfo.inferredSource')}
                  </span>
                ) : null}
                {profile.reasoning.parameter ? (
                  <span className="reasoning-param">
                    {t('modelInfo.param', { param: profile.reasoning.parameter })}
                  </span>
                ) : null}
              </dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>{t('modelInfo.optionalParams')}</h3>
            <div className="param-grid">
              {profile.optionalParams.map((param) => (
                <div className="param-item" key={param.name}>
                  <strong>{param.name}</strong>
                  <span>{param.note}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="detail-section">
            <h3>{t('modelInfo.responseParsing')}</h3>
            <dl className="detail-grid">
              <dt>{t('modelInfo.parsedFields')}</dt>
              <dd>
                {profile.responseFields.map((field) => (
                  <span key={field}>
                    {field}
                    <br />
                  </span>
                ))}
              </dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>{t('modelInfo.rawMetadata')}</h3>
            {info.metadata ? (
              <pre className="detail-block">{JSON.stringify(info.metadata, null, 2)}</pre>
            ) : (
              <p className="detail-note">
                {t('modelInfo.noMetadata')}
              </p>
            )}
          </section>

          <section className="detail-section">
            <h3>{t('modelInfo.notes')}</h3>
            <ul className="info-notes">
              {profile.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
