import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchNotificationHistoryDetail,
  NOTIFICATION_TYPE_LABELS,
  retryFailedEmailAttempt,
  type NotificationHistoryDetail,
  type NotificationType,
} from '../../services/notificationHistoryApi';
import './notificationHistory.css';

interface NotificationDetailDrawerProps {
  notificationId: string | null;
  onClose: () => void;
  onRetried?: () => void;
}

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function statusBadgeClass(status: string | null): string {
  if (status === 'SUCCEEDED') return 'uc67-badge uc67-badge--success';
  if (status === 'FAILED') return 'uc67-badge uc67-badge--failed';
  return 'uc67-badge uc67-badge--progress';
}

export const NotificationDetailDrawer: React.FC<NotificationDetailDrawerProps> = ({
  notificationId,
  onClose,
  onRetried,
}) => {
  const [detail, setDetail] = useState<NotificationHistoryDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryFeedback, setRetryFeedback] = useState('');

  useEffect(() => {
    const ac = new AbortController();
    if (!notificationId) {
      void Promise.resolve().then(() => {
        if (!ac.signal.aborted) setDetail(null);
      });
      return () => ac.abort();
    }
    void Promise.resolve().then(() => {
      if (ac.signal.aborted) return;
      setLoading(true);
      setError('');
      setRetryFeedback('');
      setSearch('');
    });
    fetchNotificationHistoryDetail(notificationId, ac.signal)
      .then(data => {
        if (!ac.signal.aborted) setDetail(data);
      })
      .catch(e => {
        if (!ac.signal.aborted) setError(e instanceof Error ? e.message : 'Chưa thể tải chi tiết thông báo.');
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [notificationId]);

  const filteredRecipients = useMemo(() => {
    if (!detail) return [];
    const q = search.trim().toLowerCase();
    if (!q) return detail.recipients;
    return detail.recipients.filter(
      r =>
        (r.customerName ?? '').toLowerCase().includes(q) ||
        (r.email ?? '').toLowerCase().includes(q),
    );
  }, [detail, search]);

  if (!notificationId) return null;

  async function handleRetry(attemptId: string) {
    if (retryingId) return;
    setRetryingId(attemptId);
    setRetryFeedback('');
    setError('');
    try {
      const updated = await retryFailedEmailAttempt(attemptId);
      setDetail(prev =>
        prev
          ? {
              ...prev,
              recipients: prev.recipients.map(r =>
                r.emailAttemptId === attemptId
                  ? {
                      ...r,
                      emailStatus: updated.status,
                      emailErrorReason: null,
                      manualRetryCount: updated.manualRetryCount,
                    }
                  : r,
              ),
            }
          : prev,
      );
      setRetryFeedback('Đã đưa lượt gửi Email vào hàng đợi gửi lại.');
      onRetried?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa thể gửi lại Email.');
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div
      className="uc67-drawer-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="uc67-drawer" role="dialog" aria-modal="true" aria-label="Chi tiết thông báo đã gửi">
        <header className="uc67-drawer-header">
          <div>
            <h2 style={{ margin: 0 }}>{detail?.title || 'Chi tiết thông báo'}</h2>
            {detail && (
              <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                {NOTIFICATION_TYPE_LABELS[detail.type as NotificationType] || detail.type} · Gửi lúc{' '}
                {formatDateTime(detail.createdAt)}
              </p>
            )}
          </div>
          <button type="button" className="uc67-btn" onClick={onClose}>
            Đóng
          </button>
        </header>

        {loading && <p role="status">Đang tải chi tiết thông báo…</p>}
        {error && (
          <div className="uc67-error" role="alert">
            <span>{error}</span>
          </div>
        )}
        {retryFeedback && (
          <div style={{ padding: '10px 12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, color: '#15803d', fontSize: '0.88rem' }} role="status">
            {retryFeedback}
          </div>
        )}

        {detail && (
          <>
            <section>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem' }}>Nội dung thông báo</h3>
              <div
                className="uc67-drawer-body-box"
                dangerouslySetInnerHTML={{ __html: detail.body }}
              />
            </section>

            <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: '0.95rem' }}>
                  Danh sách người nhận ({detail.recipients.length})
                </h3>
                <input
                  type="search"
                  className="uc67-input"
                  placeholder="Tìm tên hoặc email..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{ maxWidth: 220 }}
                />
              </div>

              {filteredRecipients.length === 0 ? (
                <p style={{ color: '#64748b', fontSize: '0.88rem' }}>Không có người nhận khớp từ khóa.</p>
              ) : (
                filteredRecipients.map(r => (
                  <div key={r.receiptId} className="uc67-recipient-card">
                    <div className="uc67-recipient-top">
                      <div>
                        <strong>{r.customerName || 'Khách thuê'}</strong>
                        {r.email && <span style={{ color: '#64748b', marginLeft: 6 }}>({r.email})</span>}
                      </div>
                      <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                        {!r.hasAccount
                          ? 'Chưa có tài khoản'
                          : r.readAt
                            ? `Đã đọc: ${formatDateTime(r.readAt)}`
                            : 'Chưa đọc'}
                      </span>
                    </div>

                    <div className="uc67-recipient-top">
                      <div>
                        {r.inAppStatus && (
                          <span className={statusBadgeClass(r.inAppStatus)}>In-App: {r.inAppStatus}</span>
                        )}
                        {r.emailStatus && (
                          <span className={statusBadgeClass(r.emailStatus)}>Email: {r.emailStatus}</span>
                        )}
                      </div>

                      {r.emailAttemptId && r.emailStatus === 'FAILED' && (
                        <button
                          type="button"
                          className="uc67-btn uc67-btn--primary uc67-btn--sm"
                          disabled={retryingId === r.emailAttemptId}
                          onClick={() => void handleRetry(r.emailAttemptId!)}
                        >
                          {retryingId === r.emailAttemptId ? 'Đang gửi lại…' : 'Gửi lại email'}
                        </button>
                      )}
                    </div>

                    {r.emailErrorReason && (
                      <div className="uc67-error-text">Lỗi Email: {r.emailErrorReason}</div>
                    )}
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </aside>
    </div>
  );
};
