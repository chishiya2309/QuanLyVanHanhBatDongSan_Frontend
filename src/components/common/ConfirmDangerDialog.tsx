import React, { useEffect } from 'react';
import './commonUx.css';

interface ConfirmDangerDialogProps {
  open: boolean;
  title: string;
  message: string;
  reassurance?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDangerDialog: React.FC<ConfirmDangerDialogProps> = ({
  open,
  title,
  message,
  reassurance,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Quay lại, giữ nguyên',
  pending = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, pending, onCancel]);

  if (!open) return null;

  return (
    <div className="cdd-backdrop" role="presentation" onClick={pending ? undefined : onCancel}>
      <div
        className="cdd-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cdd-title"
        aria-describedby="cdd-message"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="cdd-title" className="cdd-title">{title}</h2>
        <p id="cdd-message" className="cdd-message">{message}</p>
        {reassurance && (
          <div className="cdd-reassurance">{reassurance}</div>
        )}
        <div className="cdd-actions">
          <button
            type="button"
            className="cdd-btn cdd-btn--cancel"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="cdd-btn cdd-btn--danger"
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
