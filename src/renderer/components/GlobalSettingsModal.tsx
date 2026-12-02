import type { ResolvedTheme, ThemePreference } from '../theme';
import { THEME_OPTIONS } from '../theme';

interface GlobalSettingsModalProps {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  onChange: (preference: ThemePreference) => void;
  onClose: () => void;
}

export function GlobalSettingsModal(props: GlobalSettingsModalProps) {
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
            <h2 id="settings-title">全局设置</h2>
            <p className="modal-sub">外观与主题</p>
          </div>
          <button
            id="btn-close-settings"
            className="btn btn-sm"
            type="button"
            onClick={props.onClose}
          >
            关闭
          </button>
        </div>

        <div className="modal-body settings-body">
          <section>
            <h3 className="settings-section-title">主题色</h3>
            <div
              className="theme-options"
              role="radiogroup"
              aria-label="主题色"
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
                      <strong>{option.label}</strong>
                      <small>{option.description}</small>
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
                ? `当前跟随系统：${props.resolved === 'dark' ? '暗色' : '亮色'}。系统外观变化时会自动切换。`
                : '主题偏好会保存在本机，并在下次启动时恢复。'}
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
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
