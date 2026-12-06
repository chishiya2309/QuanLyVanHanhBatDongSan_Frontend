import React, { useEffect, useRef } from 'react';
import type { ToastNotice } from '../../hooks/usePendingPaymentProofs';

interface PaymentProofToastProps {
  toast: ToastNotice | null;
  onDismiss: () => void;
  durationMs?: number;
}

export const PaymentProofToast: React.FC<PaymentProofToastProps> = ({
  toast,
  onDismiss,
  durationMs = 5500,
}) => {
  const pausedRef = useRef(false);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setInterval(() => {
      if (!pausedRef.current) {
        onDismiss();
      }
    }, durationMs);
    return () => window.clearInterval(timer);
  }, [toast, durationMs, onDismiss]);

  if (!toast) return null;

  const isError = toast.kind === 'error';

  return (
    <div
      className={`uc46-toast uc46-toast--${toast.kind}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      onMouseEnter={() => { pausedRef.current = true; }}
      onMouseLeave={() => { pausedRef.current = false; }}
      onFocus={() => { pausedRef.current = true; }}
      onBlur={() => { pausedRef.current = false; }}
    >
      <div className="uc46-toast-body">
        <span>{toast.message}</span>
        {toast.actionLabel && toast.onAction && (
          <div>
            <button
              type="button"
              className="uc46-btn uc46-btn--primary uc46-btn--sm"
              onClick={() => {
                toast.onAction?.();
                onDismiss();
              }}
            >
              {toast.actionLabel}
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        className="uc46-btn uc46-btn--ghost uc46-btn--sm"
        onClick={onDismiss}
        aria-label="Đóng thông báo"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
};
