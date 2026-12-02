import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import type { AddModelResponse, PublicProvider } from '../types';

interface AddModelModalProps {
  provider: PublicProvider;
  onClose: () => void;
  onAdded: (data: AddModelResponse) => void;
}

export function AddModelModal(props: AddModelModalProps) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) {
      setError('请输入模型 ID');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const data = await api<AddModelResponse>(
        `/api/providers/${encodeURIComponent(props.provider.id)}/models`,
        { method: 'POST', body: JSON.stringify({ name: value }) },
      );
      props.onAdded(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="add-model-modal"
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-model-title"
    >
      <div className="modal-backdrop" onClick={props.onClose} />
      <form className="modal-card narrow" onSubmit={(event) => void submit(event)}>
        <div className="modal-head">
          <div>
            <h2 id="add-model-title">添加模型</h2>
            <p className="modal-sub">
              {props.provider.name} · {props.provider.baseUrl}
            </p>
          </div>
          <button
            id="btn-close-add-model"
            className="btn btn-sm"
            type="button"
            onClick={props.onClose}
          >
            关闭
          </button>
        </div>

        <div className="modal-body">
          <label className="field">
            <span className="label">
              模型 ID <small>必填，例如 deepseek-chat</small>
            </span>
            <input
              id="f-add-model-name"
              type="text"
              value={name}
              placeholder="输入模型 ID"
              spellCheck={false}
              autoComplete="off"
              autoFocus
              maxLength={200}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <p className="detail-note">
            手动添加的模型会保存到当前 Provider 名下，无需先测试；之后可直接在表格中测试或深度识别。
          </p>
          {error ? <div className="info-warning">{error}</div> : null}
        </div>

        <div className="modal-foot">
          <button className="btn" type="button" onClick={props.onClose}>
            取消
          </button>
          <button id="btn-submit-add-model" className="btn btn-accent" type="submit" disabled={saving}>
            {saving ? '添加中…' : '添加'}
          </button>
        </div>
      </form>
    </div>
  );
}
