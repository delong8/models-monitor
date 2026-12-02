import type { DeepProbeResult, LimitSource, ModelProfile } from '../types';
import { formatTokens, limitSourceLabel } from '../utils';

interface DeepInfoModalProps {
  model: string;
  providerName: string;
  probing: boolean;
  probes: DeepProbeResult[];
  error?: string;
  profile?: ModelProfile;
  onClose: () => void;
}

function probeStatus(probe: DeepProbeResult): { label: string; className: string } {
  if (probe.skipped) return { label: '跳过', className: 'muted' };
  if (probe.supported === true) return { label: '支持', className: 'ok' };
  if (probe.supported === false) return { label: '不支持', className: 'fail' };
  return { label: '未确定', className: 'warn' };
}

function LimitValue({ value, source }: { value: number | null; source: LimitSource }) {
  if (value === null) return <span>未知</span>;
  return (
    <span>
      {formatTokens(value)}
      <span className="detail-badge">{limitSourceLabel(source)}</span>
    </span>
  );
}

export function DeepInfoModal(props: DeepInfoModalProps) {
  const { profile, probes } = props;
  const byId = new Map(probes.map((probe) => [probe.id, probe]));
  const baseline = byId.get('baseline');
  const image = byId.get('image');

  const modalities = [
    {
      label: '文本',
      supported: baseline?.supported ?? profile?.capabilities.text ?? null,
      source: baseline ? '实测' : profile ? '推断' : '未知',
    },
    {
      label: '图片',
      supported: image?.supported ?? profile?.capabilities.image ?? null,
      source: image ? '实测' : profile ? '推断' : '未知',
    },
    {
      label: '音频',
      supported: profile?.capabilities.audio ?? null,
      source: '未实测',
    },
    {
      label: '视频',
      supported: profile?.capabilities.video ?? null,
      source: '未实测',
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
            <h2 id="deep-info-title">深度识别</h2>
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
            关闭
          </button>
        </div>

        <div className="modal-body">
          {props.probing ? (
            <div className="deep-loading">
              <span className="spinner" />
              <div>
                <strong>正在逐个探测模型能力…</strong>
                <p className="detail-note">
                  会发送少量极小请求（输出 ≤16 tokens），每条请求都会记录到「请求记录」，可能需要数秒。
                </p>
              </div>
            </div>
          ) : props.error ? (
            <div className="info-warning">深度识别失败：{props.error}</div>
          ) : (
            <>
              <section className="detail-section">
                <h3>探测结果</h3>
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
                              ? '未执行'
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
                <h3>综合能力</h3>
                <div className="deep-cap-list">
                  {modalities.map((entry) => (
                    <span
                      className={`cap-mini${entry.supported ? ' ok' : ''}`}
                      key={entry.label}
                    >
                      {entry.supported ? '✓' : '✕'} {entry.label}
                      <em>{entry.source}</em>
                    </span>
                  ))}
                </div>
                <p className="detail-note">
                  工具调用 / JSON 模式 / 流式输出 / 推理参数的支持情况见上方探测结果。
                </p>
              </section>

              <section className="detail-section">
                <h3>Token 限制</h3>
                {profile ? (
                  <dl className="detail-grid">
                    <dt>最大输入</dt>
                    <dd>
                      <LimitValue
                        value={profile.limits.maxInputTokens}
                        source={profile.limits.sources.maxInput}
                      />
                    </dd>
                    <dt>最大输出</dt>
                    <dd>
                      <LimitValue
                        value={profile.limits.maxOutputTokens}
                        source={profile.limits.sources.maxOutput}
                      />
                    </dd>
                    <dt>上下文窗口</dt>
                    <dd>
                      <LimitValue
                        value={profile.limits.contextWindow}
                        source={profile.limits.sources.context}
                      />
                    </dd>
                  </dl>
                ) : (
                  <p className="detail-note">暂无 Token 限制信息。</p>
                )}
                <p className="detail-note">
                  Token 限制来自上游元数据或常见规格推断，深度探测不会发送大请求，因此未验证上限。
                </p>
              </section>

              <section className="detail-section">
                <h3>说明</h3>
                <ul className="info-notes">
                  <li>深度识别通过少量极小请求实际探测，每条约 8–16 个输出 token，可能产生少量费用。</li>
                  <li>图片探测使用 1×1 PNG 的 data URI；网关拒绝 data URI 不代表模型不支持图片。</li>
                  <li>文本 / 图片为实测结果；音频 / 视频与 Token 限制仍需以服务商文档为准。</li>
                </ul>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
