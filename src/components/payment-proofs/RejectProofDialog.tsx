import React, { useEffect, useState } from 'react';
import { QUICK_REJECTION_REASONS } from '../../types/paymentProofApproval';

interface RejectProofDialogProps {
  open: boolean;
  roomCode: string;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

const CUSTOM_OPTION = '__CUSTOM__';

export const RejectProofDialog: React.FC<RejectProofDialogProps> = ({
  open,
  roomCode,
  submitting,
  onCancel,
  onConfirm,
}) => {
  const [selected, setSelected] = useState<string>(QUICK_REJECTION_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onCancel]);

  if (!open) return null;

  const handleConfirm = () => {
    const finalReason = selected === CUSTOM_OPTION ? customReason.trim() : selected;
    if (!finalReason) {
      setValidationError('Vui lòng nhập lý do từ chối biên lai.');
      return;
    }
    if (finalReason.length > 500) {
      setValidationError('Lý do từ chối không được vượt quá 500 ký tự.');
      return;
    }
    setValidationError(null);
    onConfirm(finalReason);
  };

  return (
    <div
      className="uc46-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onCancel();
      }}
    >
      <div
        className="uc46-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Từ chối biên lai Phòng ${roomCode}`}
      >
        <h3>Từ chối biên lai Phòng {roomCode}</h3>
        <p className="uc46-subtitle">
          Chọn lý do có sẵn hoặc nhập lý do khác. Khách thuê sẽ nhận thông báo để kiểm tra và tải lại biên lai.
        </p>

        <div className="uc46-radio-group" role="radiogroup" aria-label="Lý do từ chối biên lai">
          {QUICK_REJECTION_REASONS.map((reason) => (
            <label key={reason} className="uc46-radio-option">
              <input
                type="radio"
                name="reject-reason"
                value={reason}
                checked={selected === reason}
                onChange={() => {
                  setSelected(reason);
                  setValidationError(null);
                }}
                disabled={submitting}
              />
              <span>{reason}</span>
            </label>
          ))}
          <label className="uc46-radio-option">
            <input
              type="radio"
              name="reject-reason"
              value={CUSTOM_OPTION}
              checked={selected === CUSTOM_OPTION}
              onChange={() => {
                setSelected(CUSTOM_OPTION);
                setValidationError(null);
              }}
              disabled={submitting}
            />
            <span>Lý do khác</span>
          </label>
        </div>

        {selected === CUSTOM_OPTION && (
          <div className="uc46-field">
            <label htmlFor="uc46-custom-reject-reason">Nhập lý do cụ thể (tối đa 500 ký tự)</label>
            <textarea
              id="uc46-custom-reject-reason"
              className="uc46-textarea"
              rows={3}
              maxLength={500}
              value={customReason}
              onChange={(event) => {
                setCustomReason(event.target.value);
                setValidationError(null);
              }}
              placeholder="Ví dụ: Số tiền chuyển khoản không khớp với sao kê ngân hàng..."
              disabled={submitting}
            />
          </div>
        )}

        {validationError && (
          <div className="uc46-alert uc46-alert--error" role="alert">
            <span>{validationError}</span>
          </div>
        )}

        <div className="uc46-modal-actions">
          <button
            type="button"
            className="uc46-btn"
            onClick={onCancel}
            disabled={submitting}
          >
            Hủy
          </button>
          <button
            type="button"
            className="uc46-btn uc46-btn--danger"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? 'Đang xử lý...' : 'Xác nhận từ chối'}
          </button>
        </div>
      </div>
    </div>
  );
};
