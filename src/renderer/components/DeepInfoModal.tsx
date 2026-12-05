import type { DeepProbeResult, LimitSource, ModelProfile } from '../types';
import { formatTokens, limitSourceLabel, probeStatus } from '../utils';
import { useI18n } from '../i18n';
import type { MessageKey } from '../messages';

interface DeepInfoModalProps {
  model: string;
  providerName: string;
  probing: boolean;
  probes: DeepProbeResult[];
  error?: string;
  profile?: ModelProfile;
  onClose: () => void;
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

export function DeepInfoModal(props: DeepInfoModalProps) {
  const { t } = useI18n();
  const { profile, probes } = props;
  const byId = new Map(probes.map((probe) => [probe.id, probe]));
  const baseline = byId.get('baseline');
  const image = byId.get('image');

  const modalities = [
    {
      labelKey: 'modality.text' as MessageKey,
      supported: baseline?.supported ?? profile?.capabilities.text ?? null,
      source: baseline
        ? 'deepInfo.sourceMeasured'
        : profile?.capabilities.source === 'catalog'
          ? 'deepInfo.sourceCatalog'
          : profile
            ? 'deepInfo.sourceInferred'
            : 'deepInfo.sourceUnknown',
    },
    {
      labelKey: 'modality.image' as MessageKey,
      supported: image?.supported ?? profile?.capabilities.image ?? null,
      source: image
        ? 'deepInfo.sourceMeasured'
        : profile?.capabilities.source === 'catalog'
          ? 'deepInfo.sourceCatalog'
          : profile
            ? 'deepInfo.sourceInferred'
            : 'deepInfo.sourceUnknown',
    },
    {
      labelKey: 'modality.audio' as MessageKey,
      supported: profile?.capabilities.audio ?? null,
      source: 'deepInfo.sourceNotMeasured',
    },
    {
      labelKey: 'modality.video' as MessageKey,
      supported: profile?.capabilities.video ?? null,
      source: 'deepInfo.sourceNotMeasured',
    },
  ];

  return (
    <div
      id="deep-info-modal"
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deep-info-title"
    >
      <div className="modal-backdrop" onClick={props.onClose} />
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h2 id="deep-info-title">{t('deepInfo.title')}</h2>
            <p className="modal-sub">
              {props.providerName} · {props.model}
            </p>
          </div>
          <button
            id="btn-close-deep-info"
            className="btn btn-sm"
            type="button"
            onClick={props.onClose}
          >
            {t('common.close')}
          </button>
        </div>

        <div className="modal-body">
          {props.probing ? (
            <div className="deep-loading">
              <span className="spinner" />
              <div>
                <strong>{t('deepInfo.probing')}</strong>
                <p className="detail-note">
                  {t('deepInfo.probingNote')}
                </p>
              </div>
            </div>
          ) : props.error ? (
            <div className="info-warning">
              {t('deepInfo.failed', { error: props.error })}
            </div>
          ) : (
            <>
              <section className="detail-section">
                <h3>{t('deepInfo.results')}</h3>
                <div className="probe-list">
                  {probes.map((probe) => {
                    const status = probeStatus(probe);
                    return (
                      <div className="probe-item" key={probe.id}>
                        <div className="probe-head">
                          <strong>{probe.label}</strong>
                          <span className={`probe-badge ${status.className}`}>{status.label}</span>
                          <span className="probe-meta">
                            {probe.skipped
                              ? t('deepInfo.notRun')
                              : `${Number(probe.latencyMs) || 0} ms${
                                  probe.status ? ` · HTTP ${probe.status}` : ''
                                }`}
                          </span>
                        </div>
                        {probe.detail ? (
                          <div className="probe-detail">{probe.detail}</div>
                        ) : null}
                        {probe.note ? <div className="probe-note">{probe.note}</div> : null}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="detail-section">
                <h3>{t('deepInfo.capabilities')}</h3>
                <div className="deep-cap-list">
                  {modalities.map((entry) => (
                    <span
                      className={`cap-mini${entry.supported ? ' ok' : ''}`}
                      key={entry.labelKey}
                    >
                      {entry.supported ? '✓' : '✕'} {t(entry.labelKey)}
                      <em>{t(entry.source as MessageKey)}</em>
                    </span>
                  ))}
                </div>
                <p className="detail-note">
                  {t('deepInfo.capabilitiesNote')}
                </p>
              </section>

              <section className="detail-section">
                <h3>{t('deepInfo.tokenLimits')}</h3>
                {profile ? (
                  <dl className="detail-grid">
                    <dt>{t('models.maxInput')}</dt>
                    <dd>
                      <LimitValue
                        value={profile.limits.maxInputTokens}
                        source={profile.limits.sources.maxInput}
                      />
                    </dd>
                    <dt>{t('models.maxOutput')}</dt>
                    <dd>
                      <LimitValue
                        value={profile.limits.maxOutputTokens}
                        source={profile.limits.sources.maxOutput}
                      />
                    </dd>
                    <dt>{t('models.contextWindow')}</dt>
                    <dd>
                      <LimitValue
                        value={profile.limits.contextWindow}
                        source={profile.limits.sources.context}
                      />
                    </dd>
                  </dl>
                ) : (
                  <p className="detail-note">{t('deepInfo.noTokenLimits')}</p>
                )}
                <p className="detail-note">
                  {t('deepInfo.tokenNote')}
                </p>
              </section>

              <section className="detail-section">
                <h3>{t('deepInfo.notes')}</h3>
                <ul className="info-notes">
                  <li>{t('deepInfo.note1')}</li>
                  <li>{t('deepInfo.note2')}</li>
                  <li>{t('deepInfo.note3')}</li>
                </ul>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
