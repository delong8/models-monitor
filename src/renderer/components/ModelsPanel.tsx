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
  const meta = [
    result.status ? `HTTP ${result.status}` : null,
    result.model ? `模型 ${result.model}` : null,
    result.usage?.inputTokens !== undefined ? `输入 ${result.usage.inputTokens} tokens` : null,
    result.usage?.outputTokens !== undefined ? `输出 ${result.usage.outputTokens} tokens` : null,
  ].filter(Boolean) as string[];

  return (
    <div className={`result ${result.ok ? 'ok' : 'fail'}`} id="test-result" aria-live="polite">
      <div className="result-head">
        <span className="result-icon">{result.ok ? '✓' : '✕'}</span>
        <div className="result-title">
          <strong>{result.ok ? '连通正常' : '连接失败'}</strong>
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
  return (
    <div className="result" id="test-result" aria-live="polite">
      <div className="result-head">
        <span className="spinner" />
        <div className="result-title">
          <strong>正在请求…</strong>
          <span>等待上游大模型响应</span>
        </div>
      </div>
    </div>
  );
}

export function ModelsPanel(props: ModelsPanelProps) {
  const { provider } = props;
  const selected = props.modelInput.trim();

  let hint = '点击模型即可选中，也可手动输入模型 ID。';
  if (props.checking) {
    hint = '正在获取模型列表…';
  } else if (props.check && !props.check.ok) {
    hint = `获取模型列表失败：${props.check.error ?? '未知错误'}（仍可手动输入模型 ID）`;
  } else if (props.names.length === 0) {
    hint = '未发现模型，可在下方手动输入模型 ID 后测试。';
  }

  return (
    <section className="panel models-panel">
      <div className="panel-head">
        <h2>模型</h2>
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
          获取模型列表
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
            ? `测试中 ${props.testingAllModels.current}/${props.testingAllModels.total}`
            : '全部测试'}
        </button>
        <button
          id="btn-add-model"
          className="btn btn-sm"
          type="button"
          hidden={!provider}
          disabled={Boolean(props.testingAllModels) || props.deepProbing}
          onClick={props.onAddModel}
        >
          添加模型
        </button>
      </div>
      <p id="models-provider" className="panel-sub">
        {provider ? `${provider.name} · ${provider.baseUrl}` : '未选择 Provider'}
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
                  <th>模型</th>
                  <th>类型</th>
                  <th>状态</th>
                  <th>延迟</th>
                  <th>上次测试</th>
                  <th className="model-actions-head">操作</th>
                </tr>
              </thead>
              <tbody id="model-list">
                {props.names.map((name) => {
                  const model = props.savedModels.get(name);
                  const lastTest = model?.lastTest;
                  const statusLabel = !model
                    ? '未记录'
                    : lastTest
                      ? lastTest.ok
                        ? '正常'
                        : '失败'
                      : '未测试';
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
                            aria-label={expanded ? '收起详情' : '展开详情'}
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
                            测试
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
                            深度识别
                          </button>
                          {model ? (
                            <button
                              className="link-btn danger"
                              type="button"
                              title="移除模型记录"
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
              placeholder="选择上方模型，或手动输入模型 ID"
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
              {props.testing ? '测试中…' : '测试模型'}
            </button>
            <button
              id="btn-identify"
              className="btn"
              type="button"
              disabled={props.identifying || Boolean(props.testingAllModels)}
              onClick={() => props.onIdentifyModel()}
            >
              {props.identifying ? '识别中…' : '模型识别'}
            </button>
          </div>

          <details className="advanced">
            <summary>测试参数</summary>
            <div className="grid-2">
              <label className="field">
                <span className="label">提示词</span>
                <input
                  id="f-prompt"
                  type="text"
                  value={props.prompt}
                  onChange={(event) => props.onPromptChange(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="label">超时（毫秒）</span>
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
          <p>选择左侧 Provider 查看其模型。</p>
        </div>
      )}
    </section>
  );
}

type CapabilityKey = 'chat' | 'json' | 'image' | 'text' | 'audio' | 'video';

const CAPABILITIES: Array<{ key: CapabilityKey; label: string }> = [
  { key: 'chat', label: '对话' },
  { key: 'json', label: 'JSON' },
  { key: 'image', label: '图片' },
  { key: 'text', label: '文本' },
  { key: 'audio', label: '音频' },
  { key: 'video', label: '视频' },
];

function capMini(value: boolean | null): { icon: string; className: string } {
  if (value === true) return { icon: '✓', className: ' ok' };
  if (value === false) return { icon: '✕', className: '' };
  return { icon: '?', className: ' unknown' };
}

function LimitMini({ value, source }: { value: number | null; source: LimitSource }) {
  if (value === null) return <span>未知</span>;
  return (
    <span>
      {formatTokens(value)}
      <span className="detail-badge">{limitSourceLabel(source)}</span>
    </span>
  );
}

const DEEP_CAPABILITIES: Array<{ id: ProbeId; label: string }> = [
  { id: 'baseline', label: '对话' },
  { id: 'json', label: 'JSON' },
  { id: 'image', label: '图片' },
  { id: 'tools', label: '工具' },
  { id: 'stream', label: '流式' },
  { id: 'reasoning', label: '推理' },
];

function ProfileGrid({ profile }: { profile?: ModelProfile }) {
  if (!profile) return <p className="detail-note">暂无 Token 限制与思考级别信息。</p>;

  return (
    <dl className="detail-grid compact">
      <dt>最大输入</dt>
      <dd>
        <LimitMini value={profile.limits.maxInputTokens} source={profile.limits.sources.maxInput} />
      </dd>
      <dt>最大输出</dt>
      <dd>
        <LimitMini
          value={profile.limits.maxOutputTokens}
          source={profile.limits.sources.maxOutput}
        />
      </dd>
      <dt>上下文窗口</dt>
      <dd>
        <LimitMini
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
        {profile.reasoning.parameter ? (
          <span className="reasoning-param">参数 {profile.reasoning.parameter}</span>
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
  const lastTest = model?.lastTest;
  const hasDeep = Boolean(deep && deep.probes.length > 0);

  return (
    <div className="model-detail">
      <div className="model-detail-col">
        <h4>{hasDeep ? '深度识别结果' : '能力与限制'}</h4>
        {hasDeep && deep ? (
          <>
            <div className="model-detail-tags">
              {DEEP_CAPABILITIES.map(({ id, label }) => {
                const probe = deep.probes.find((entry) => entry.id === id);
                if (!probe) return null;
                const state = capMini(probe.skipped ? null : probe.supported);
                return (
                  <span className={`cap-mini${state.className}`} key={id}>
                    {state.icon} {label}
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
                        ? ' 未执行'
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
              能力来源：深度识别实测（{formatTime(deep.testedAt)}）；Token 限制与思考级别为目录 / 元数据参考值。
            </p>
          </>
        ) : profile ? (
          <>
            <div className="model-detail-tags">
              {CAPABILITIES.map(({ key, label }) => {
                const state = capMini(profile.capabilities[key]);
                return (
                  <span className={`cap-mini${state.className}`} key={key}>
                    {state.icon} {label}
                  </span>
                );
              })}
            </div>
            <ProfileGrid profile={profile} />
            <p className="detail-note">
              能力来源：{capabilitySourceLabel(profile.capabilities.source)}
              {profile.catalog ? `（目录 ${profile.catalog.id}）` : ''}
            </p>
            <p className="detail-note">未进行深度识别，以上为名称匹配的参考结果。</p>
          </>
        ) : (
          <p className="detail-note">暂无模型能力信息，点击「深度识别」获取。</p>
        )}
      </div>

      <div className="model-detail-col">
        <h4>最近测试</h4>
        {lastTest ? (
          <>
            <div className="detail-status">
              <span className={lastTest.ok ? 'ok-badge' : 'fail-badge'}>
                {lastTest.ok ? '✓ 正常' : '✕ 失败'}
              </span>
              {lastTest.status ? <span>HTTP {lastTest.status}</span> : null}
              <span>{Number(lastTest.latencyMs) || 0} ms</span>
              {lastTest.usage?.inputTokens !== undefined ? (
                <span>输入 {lastTest.usage.inputTokens} tokens</span>
              ) : null}
              {lastTest.usage?.outputTokens !== undefined ? (
                <span>输出 {lastTest.usage.outputTokens} tokens</span>
              ) : null}
            </div>
            <pre className={`detail-block compact${lastTest.ok ? '' : ' error'}`}>
              {lastTest.ok ? (lastTest.reply ?? '') : (lastTest.error ?? '未知错误')}
            </pre>
            <p className="detail-note">{formatTime(lastTest.testedAt)}</p>
          </>
        ) : (
          <p className="detail-note">该模型尚未测试。</p>
        )}
      </div>
    </div>
  );
}
