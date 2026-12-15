import { textLimit } from './textLimit';
import React, { useState } from 'react';
import { useConnectionStatus } from '../../hooks/useConnectionStatus';
import { connectionMessages } from '../../services/connectionErrors';
import { PropertyDialog } from './PropertyDialog';
import type { Floor, CreateFloorInput, UpdateFloorInput } from '../../types/properties';

interface FloorModalProps {
  syncing?: boolean;
  syncError?: string;
  onRefresh?: () => void;
  isOpen: boolean;
  buildingId: string;
  floor: Floor | null; // null = create mode
  isPending: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  recovery?: 'check' | 'matched' | 'retry' | 'blocked';
  onCheck?: () => void;
  onAccept?: () => void;
  onFieldChange?: (field: 'name' | 'level') => void;
  onClose: () => void;
  onSubmit: (input: CreateFloorInput | UpdateFloorInput) => void;
}

export const FloorModal: React.FC<FloorModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <FloorModalForm key={`${props.buildingId}:${props.floor?.id ?? 'create'}`} {...props} />;
};

const FloorModalForm: React.FC<FloorModalProps> = ({
  floor, syncing, syncError, onRefresh,
  isPending,
  error,
  fieldErrors,
  recovery,
  onCheck,
  onAccept,
  onFieldChange,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(floor?.name ?? '');
  const nameLimit = textLimit('floor-name', name, fieldErrors.name);
  const [level, setLevel] = useState(String(floor?.level ?? 1));
  const [levelBlurred, setLevelBlurred] = useState(false);
  const connection = useConnectionStatus();
  const offline = connection === 'offline';
  const checking = recovery === 'check';
  const locked = checking || recovery === 'matched' || recovery === 'blocked';
  const showError = Boolean(error && !fieldErrors.name && !fieldErrors.level && error !== connectionMessages.offline);
  const checkOnReconnect = React.useEffectEvent(() => {
    if (checking && !isPending) onCheck?.();
  });
  React.useEffect(() => {
    if (connection === 'restored') checkOnReconnect();
  }, [connection]);

  const rawLevel = level.trim();
  const validFormat = /^-?\d+$/.test(rawLevel);
  const number = validFormat ? Number(rawLevel) : NaN;
  const inRange = number >= -2147483648 && number <= 2147483647;
  const canSave = !syncing && !syncError && !isPending && !offline && !locked && Boolean(name.trim()) && inRange && !fieldErrors.level && !nameLimit.error;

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
    if (checking && !offline && !isPending) return onCheck?.();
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
            {offline ? (
              <div className="prop-banner prop-banner--warn" role="status">
                <strong>Bạn đang mất kết nối Internet.</strong>
                <p>{checking ? 'Chưa thể xác nhận kết quả lưu. Hệ thống sẽ kiểm tra khi có mạng trở lại.'
                  : 'Thông tin đã nhập vẫn được giữ trong biểu mẫu. Hãy kiểm tra kết nối mạng và thử lại.'}</p>
              </div>
            ) : syncError && !checking && recovery !== 'matched' ? (
              <div className="prop-banner prop-banner--error" role="alert">
                <p>{syncError}</p>
                {onRefresh && <button type="button" className="prop-btn" disabled={syncing || isPending} onClick={onRefresh}>Tải lại dữ liệu</button>}
              </div>
            ) : showError ? (
              <div className={'prop-banner' + (recovery === 'matched' ? '' : checking ? ' prop-banner--warn' : ' prop-banner--error')} role="alert">
                <p>{error}</p>
              </div>
            ) : connection === 'restored' && !isPending ? (
              <div className="prop-banner" role="status">Đã kết nối Internet trở lại. Bạn có thể tiếp tục lưu thông tin tầng.</div>
            ) : null}

            <div className="prop-field">
              <label htmlFor="floor-name">Tên tầng (*)</label>
              <input
                id="floor-name"
                {...nameLimit.input}
                className="prop-input"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  onFieldChange?.('name');
                }}
                placeholder="VD: Tầng Trệt, Tầng 1, Tầng Lửng..."
                required
                disabled={isPending || locked}
                data-initial-focus
              />
              <p {...nameLimit.description}>{nameLimit.hint}</p>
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
                disabled={isPending || locked}
              />
              {levelError && <p id="floor-level-error" role="alert" className="prop-field-error">{levelError}</p>}
              <p id="floor-level-help" className="prop-help">Ví dụ: -1 là tầng hầm, 0 là tầng trệt, 1 là tầng một.</p>
            </div>
          </div>

          <div className="prop-dialog-footer">
            <button type="button" className="prop-btn" onClick={onClose} disabled={isPending}>
              Hủy
            </button>
            {recovery === 'matched' ? (
              <button type="button" className="prop-btn prop-btn--primary" onClick={onAccept}>Xác nhận</button>
            ) : recovery !== 'blocked' && <button
              type="submit"
              className="prop-btn prop-btn--primary"
              disabled={checking ? offline || isPending : !canSave}
            >
              {checking ? (isPending ? 'Đang kiểm tra…' : 'Kiểm tra kết quả')
                : isPending ? 'Đang lưu...' : recovery === 'retry' || offline || connection === 'restored' ? 'Thử lại'
                : floor ? 'Lưu thay đổi' : 'Thêm tầng'}
            </button>}
          </div>
        </form>
      </PropertyDialog>
  );
};

