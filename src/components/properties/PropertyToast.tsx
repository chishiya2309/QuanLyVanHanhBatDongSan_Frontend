import React, { useEffect, useState } from 'react';

export interface PropertyToastNotice {
  id: number;
  kind: 'success' | 'error';
  message: string;
  action?: {label: string; run: () => void};
}

interface PropertyToastProps {
  notice: PropertyToastNotice | null;
  durationMs?: number;
  onDismiss: () => void;
}

const DEFAULT_SUCCESS_MS = 3500;
const DEFAULT_ERROR_MS = 5000;
const FADE_OUT_MS = 300;

export const PropertyToast: React.FC<PropertyToastProps> = ({ notice, durationMs, onDismiss }) => {
  if (!notice) return null;
  return (
    <PropertyToastItem
      key={notice.id}
      notice={notice}
      durationMs={durationMs}
      onDismiss={onDismiss}
    />
  );
};

interface PropertyToastItemProps {
  notice: PropertyToastNotice;
  durationMs?: number;
  onDismiss: () => void;
}

const PropertyToastItem: React.FC<PropertyToastItemProps> = ({
  notice,
  durationMs,
  onDismiss,
}) => {
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const visibleMs =
    durationMs ?? (notice.kind === 'error' ? DEFAULT_ERROR_MS : DEFAULT_SUCCESS_MS);

  useEffect(() => {
    if (leaving) {
      const fadeTimer = window.setTimeout(onDismiss, FADE_OUT_MS);
      return () => window.clearTimeout(fadeTimer);
    }
    if (paused) return;
    const hideTimer = window.setTimeout(() => setLeaving(true), visibleMs);
    return () => window.clearTimeout(hideTimer);
  }, [leaving, paused, visibleMs, onDismiss]);

  const isError = notice.kind === 'error';

  return (
    <div
      className={`prop-toast prop-toast--${notice.kind}${leaving ? ' is-leaving' : ''}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="prop-toast-icon" aria-hidden="true">
        {isError ? (
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="M10 6.2V10.6M10 13.4V13.8"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="M6.5 10.2L8.9 12.6L13.7 7.8"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>

      <p className="prop-toast-message">{notice.message}
        {notice.action && <button type="button" className="prop-link-action" onClick={() => {
          notice.action?.run();
          onDismiss();
        }}>{notice.action.label}</button>}
      </p>

      <button
        type="button"
        className="prop-toast-close"
        onClick={() => setLeaving(true)}
        aria-label="Đóng thông báo"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M4 4L12 12M12 4L4 12"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
};
