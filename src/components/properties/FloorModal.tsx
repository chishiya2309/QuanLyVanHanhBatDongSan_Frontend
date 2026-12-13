import React, { useState } from 'react';
import { PropertyDialog } from './PropertyDialog';
import type { Floor, CreateFloorInput, UpdateFloorInput } from '../../types/properties';

interface FloorModalProps {
  isOpen: boolean;
  buildingId: string;
  floor: Floor | null; // null = create mode
  isPending: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onFieldChange?: (field: 'name' | 'level') => void;
  onClose: () => void;
  onSubmit: (input: CreateFloorInput | UpdateFloorInput) => void;
}

export const FloorModal: React.FC<FloorModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <FloorModalForm key={`${props.buildingId}:${props.floor?.id ?? 'create'}`} {...props} />;
};

const FloorModalForm: React.FC<FloorModalProps> = ({
  floor,
  isPending,
  error,
  fieldErrors,
  onFieldChange,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(floor?.name ?? '');
  const [level, setLevel] = useState(String(floor?.level ?? 1));
  const [levelBlurred, setLevelBlurred] = useState(false);
  const rawLevel = level.trim();
  const validFormat = /^-?\d+$/.test(rawLevel);
  const number = validFormat ? Number(rawLevel) : NaN;
  const inRange = number >= -2147483648 && number <= 2147483647;
  const canSave = !isPending && Boolean(name.trim()) && inRange && !fieldErrors.level && !fieldErrors.name;

  function levelMessage() {
    if (fieldErrors.level) return fieldErrors.level;
    if (!rawLevel) return levelBlurred ? 'Vui lòng nhập cấp tầng.' : '';
    if (rawLevel === '-' && !levelBlurred) return '';
    if (!validFormat) return 'Cấp tầng phải là số nguyên.';
    return inRange ? '' : 'Cấp tầng ngoài phạm vi cho phép.';
  }
  const levelError = levelMessage();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSubmit({
      name: name.trim(),
      level: number,
    });
  };

  return (
    <PropertyDialog labelledBy="floor-modal-title" onClose={onClose} pending={isPending}>
        <div className="prop-dialog-header">
          <h2 id="floor-modal-title">{floor ? 'Cập nhật tầng' : 'Thêm tầng mới'}</h2>
          <button type="button" className="prop-btn prop-btn--outline prop-btn--sm" aria-label="Đóng hộp thoại" onClick={onClose} disabled={isPending}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="prop-dialog-body">
            {error && !fieldErrors.name && !fieldErrors.level && (
              <div className="prop-banner prop-banner--error" role="alert">
                <p>{error}</p>
              </div>
            )}

            <div className="prop-field">
              <label htmlFor="floor-name">Tên tầng (*)</label>
              <input
                id="floor-name"
                className="prop-input"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  onFieldChange?.('name');
                }}
                placeholder="VD: Tầng Trệt, Tầng 1, Tầng Lửng..."
                required
                disabled={isPending}
                autoFocus
              />
              {fieldErrors.name && <p className="prop-field-error">{fieldErrors.name}</p>}
            </div>

            <div className="prop-field">
              <label htmlFor="floor-level">Cấp tầng (*)</label>
              <input
                id="floor-level"
                type="text"
                aria-invalid={Boolean(levelError)}
                aria-describedby={levelError ? 'floor-level-error floor-level-help' : 'floor-level-help'}
                className="prop-input"
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value);
                  setLevelBlurred(false);
                  onFieldChange?.('level');
                }}
                onBlur={() => setLevelBlurred(true)}
                placeholder="VD: -1 (Hầm), 1, 2, 3..."
                required
                disabled={isPending}
              />
              {levelError && <p id="floor-level-error" role="alert" className="prop-field-error">{levelError}</p>}
              <p id="floor-level-help" className="prop-help">Ví dụ: -1 là tầng hầm, 0 là tầng trệt, 1 là tầng một.</p>
            </div>
          </div>

          <div className="prop-dialog-footer">
            <button type="button" className="prop-btn" onClick={onClose} disabled={isPending}>
              Hủy
            </button>
            <button
              type="submit"
              className="prop-btn prop-btn--primary"
              disabled={!canSave}
            >
              {isPending ? 'Đang lưu...' : floor ? 'Lưu thay đổi' : 'Thêm tầng'}
            </button>
          </div>
        </form>
      </PropertyDialog>
  );
};

