import type { LimitSource, ModelInfo } from '../types';
import { formatTokens, limitSourceLabel, reasoningLabel } from '../utils';

interface ModelInfoModalProps {
  info: ModelInfo;
  providerHasKey: boolean;
  timeoutMs: number;
  onClose: () => void;
}


const CAPABILITIES = [
  { key: 'text', label: '文本' },
  { key: 'image', label: '图片' },
  { key: 'audio', label: '音频' },
  { key: 'video', label: '视频' },
] as const;

function LimitValue({ value, source }: { value: number | null; source: LimitSource }) {
  if (value === null) return <span>未知</span>;
  return (
    <span>
      {formatTokens(value)}
      <span className="detail-badge">{limitSourceLabel(source)}</span>
    </span>
  );
}

export function ModelInfoModal(props: ModelInfoModalProps) {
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
            <h2 id="model-info-title">模型识别</h2>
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
            关闭
          </button>
        </div>

        <div id="model-info-body" className="modal-body">
          {info.listOk ? null : (
            <div className="info-warning">
              无法获取上游模型列表：{info.listError ?? '未知错误'}。以下信息来自本地名称规则推断。
            </div>
          )}

          <section className="detail-section">
            <h3>基本信息</h3>
            <div className="tag-list">
              <span className="tag type">{profile.categoryLabel}</span>
              <span className="tag">
                {info.kind === 'anthropic' ? 'Anthropic' : 'OpenAI 兼容'}
              </span>
              <span className="tag">{info.metadata ? '上游元数据 + 名称推断' : '名称推断'}</span>
            </div>
            <dl className="detail-grid">
              <dt>模型 ID</dt>
              <dd>{info.model}</dd>
              <dt>Provider</dt>
              <dd>{info.providerName}</dd>
              <dt>上游模型数</dt>
              <dd>{Number(info.modelsCount) || 0}</dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>API 配置</h3>
            <dl className="detail-grid">
              <dt>接口</dt>
              <dd>
                POST {baseUrl}
                {profile.interfacePath}
              </dd>
              <dt>认证</dt>
              <dd>{props.providerHasKey ? '已携带 API Key（脱敏）' : '未携带 API Key'}</dd>
              <dt>测试超时</dt>
              <dd>{props.timeoutMs} ms</dd>
              <dt>测试输出上限</dt>
              <dd>max_tokens 64</dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>能力与限制</h3>
            <div className="capability-grid">
              {CAPABILITIES.map(({ key, label }) => {
                const supported = profile.capabilities[key];
                return (
                  <div
                    className={`capability ${supported ? 'supported' : 'unsupported'}`}
                    key={key}
                  >
                    <span className="capability-icon">{supported ? '✓' : '✕'}</span>
                    <span>{label}</span>
                    <span className="capability-state">{supported ? '支持' : '不支持'}</span>
                  </div>
                );
              })}
            </div>
            <p className="detail-note">
              能力来源：
              {profile.capabilities.source === 'metadata' ? '上游 /models 元数据' : '模型名称推断'}
            </p>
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
              <dt>思考级别</dt>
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
                    {profile.reasoning.source === 'metadata' ? '上游元数据' : '推断参考值'}
                  </span>
                ) : null}
                {profile.reasoning.parameter ? (
                  <span className="reasoning-param">参数 {profile.reasoning.parameter}</span>
                ) : null}
              </dd>
            </dl>
          </section>

          <section className="detail-section">
            <h3>可选参数</h3>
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
            <h3>响应解析</h3>
            <dl className="detail-grid">
              <dt>解析字段</dt>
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
            <h3>上游元数据（原始）</h3>
            {info.metadata ? (
              <pre className="detail-block">{JSON.stringify(info.metadata, null, 2)}</pre>
            ) : (
              <p className="detail-note">
                上游 /models 响应中没有匹配到该模型的元数据（模型可能已下线，或列表未返回该条目）。
              </p>
            )}
          </section>

          <section className="detail-section">
            <h3>识别说明</h3>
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
