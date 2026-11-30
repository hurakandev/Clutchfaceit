// Универсальная модальная форма для действий (замена window.prompt).
import type { ReactNode } from 'react';

export interface DialogFieldSpec {
  key: string;
  label: string;
  value: string;
  type?: 'text' | 'number' | 'select';
  options?: string[];
  placeholder?: string;
}

export interface DialogState {
  title: string;
  /** Дополнительный контент над полями (например, доказательства по спору). */
  info?: ReactNode;
  fields: DialogFieldSpec[];
  submitLabel?: string;
  onSubmit: (values: Record<string, string>) => void;
}

export function Dialog({
  state,
  onCancel,
  onFieldChange,
}: {
  state: DialogState;
  onCancel: () => void;
  onFieldChange: (key: string, value: string) => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal dialog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="step-title">{state.title}</div>
          <button className="btn btn-small" onClick={onCancel}>
            Закрыть
          </button>
        </div>
        {state.info && <div className="dialog-info">{state.info}</div>}
        {state.fields.map((field) => (
          <label key={field.key} className="field">
            <span>{field.label}</span>
            {field.type === 'select' ? (
              <select value={field.value} onChange={(e) => onFieldChange(field.key, e.target.value)}>
                {(field.options ?? []).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={field.type === 'number' ? 'number' : 'text'}
                value={field.value}
                placeholder={field.placeholder}
                onChange={(e) => onFieldChange(field.key, e.target.value)}
                autoFocus
              />
            )}
          </label>
        ))}
        <div className="row-gap">
          <button
            className="btn btn-primary"
            onClick={() => {
              const values: Record<string, string> = {};
              for (const field of state.fields) values[field.key] = field.value;
              state.onSubmit(values);
            }}
          >
            {state.submitLabel ?? 'Применить'}
          </button>
          <button className="btn" onClick={onCancel}>
            Отмена
          </button>
        </div>
      </div>
    </div>
  );
}