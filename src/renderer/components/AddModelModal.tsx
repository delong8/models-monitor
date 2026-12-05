import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import type { AddModelResponse, PublicProvider } from '../types';
import { useI18n } from '../i18n';

interface AddModelModalProps {
  provider: PublicProvider;
  onClose: () => void;
  onAdded: (data: AddModelResponse) => void;
}

export function AddModelModal(props: AddModelModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) {
      setError(t('addModel.idRequired'));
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
            <h2 id="add-model-title">{t('addModel.title')}</h2>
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
            {t('common.close')}
          </button>
        </div>

        <div className="modal-body">
          <label className="field">
            <span className="label">
              {t('addModel.idLabel')} <small>{t('addModel.idHint')}</small>
            </span>
            <input
              id="f-add-model-name"
              type="text"
              value={name}
              placeholder={t('addModel.placeholder')}
              spellCheck={false}
              autoComplete="off"
              autoFocus
              maxLength={200}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <p className="detail-note">
            {t('addModel.note')}
          </p>
          {error ? <div className="info-warning">{error}</div> : null}
        </div>

        <div className="modal-foot">
          <button className="btn" type="button" onClick={props.onClose}>
            {t('common.cancel')}
          </button>
          <button id="btn-submit-add-model" className="btn btn-accent" type="submit" disabled={saving}>
            {saving ? t('addModel.adding') : t('addModel.add')}
          </button>
        </div>
      </form>
    </div>
  );
}
