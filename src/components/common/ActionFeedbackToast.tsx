import React, { useEffect, useState } from 'react';
import './commonUx.css';

export interface ActionFeedbackNotice {
  id: string | number;
  kind: 'success' | 'error';
  message: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ActionFeedbackToastProps {
  notice: ActionFeedbackNotice | null;
  durationMs?: number;
  onDismiss: () => void;
}

export const ActionFeedbackToast: React.FC<ActionFeedbackToastProps> = ({
  notice,
  durationMs,
  onDismiss,
}) => {
  const [paused, setPaused] = useState(false);

  const visibleMs = durationMs ?? (notice?.kind === 'error' ? 6000 : 5000);

  useEffect(() => {
    if (!notice || paused) return;
    const timer = window.setTimeout(onDismiss, visibleMs);
    return () => window.clearTimeout(timer);
  }, [notice, paused, visibleMs, onDismiss]);

  if (!notice) return null;

  const isError = notice.kind === 'error';

  return (
    <div
      className={`aft-toast${isError ? ' aft-toast--error' : ''}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="aft-body">
        <p className="aft-message">{notice.message}</p>
        {notice.detail && <p className="aft-detail">{notice.detail}</p>}
      </div>
      <div className="aft-actions">
        {notice.actionLabel && notice.onAction && (
          <button
            type="button"
            className="aft-action-btn"
            onClick={() => {
              notice.onAction?.();
              onDismiss();
            }}
          >
            {notice.actionLabel}
          </button>
        )}
        <button
          type="button"
          className="aft-close-btn"
          aria-label="Đóng thông báo"
          onClick={onDismiss}
        >
          ×
        </button>
      </div>
    </div>
  );
};
