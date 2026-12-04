import React, { useEffect, useState } from 'react';
import {
  fetchNotificationInbox,
  markAllNotificationsRead,
  markNotificationReceiptRead,
  type InboxNotificationItem,
} from '../../services/notificationInboxApi';
import {
  NOTIFICATION_HISTORY_PATH,
  NOTIFICATION_TYPE_LABELS,
  type NotificationType,
} from '../../services/notificationHistoryApi';
import { CreateManualNotificationModal } from './CreateManualNotificationModal';
import './notificationInbox.css';

interface NotificationInboxDrawerProps {
  open: boolean;
  userRole: string;
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
  onNavigate?: (path: string) => void;
}

function formatDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

export const NotificationInboxDrawer: React.FC<NotificationInboxDrawerProps> = ({
  open,
  userRole,
  onClose,
  onUnreadCountChange,
  onNavigate,
}) => {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<InboxNotificationItem[]>([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const [selected, setSelected] = useState<InboxNotificationItem | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const ac = new AbortController();
    if (!open) {
      void Promise.resolve().then(() => {
        if (!ac.signal.aborted) setSelected(null);
      });
      return () => ac.abort();
    }
    void Promise.resolve().then(() => {
      if (ac.signal.aborted) return;
      setLoading(true);
      setError('');
    });
    fetchNotificationInbox(unreadOnly, page, 20, ac.signal)
      .then(res => {
        if (!ac.signal.aborted) {
          setItems(prev => (page === 0 ? res.content : [...prev, ...res.content]));
          setHasNext(!res.last);
        }
      })
      .catch(e => {
        if (!ac.signal.aborted) {
          setError(e instanceof Error ? e.message : 'Chưa thể tải hộp thư thông báo.');
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [open, unreadOnly, page, reloadKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSelectItem(item: InboxNotificationItem) {
    setSelected(item);
    if (!item.readAt) {
      try {
        const res = await markNotificationReceiptRead(item.receiptId);
        onUnreadCountChange(res.unreadCount);
        const updatedItem = { ...item, readAt: res.readAt };
        setSelected(updatedItem);
        setItems(prev =>
          unreadOnly
            ? prev.filter(i => i.receiptId !== item.receiptId)
            : prev.map(i => (i.receiptId === item.receiptId ? updatedItem : i)),
        );
      } catch {
        // Keep detail view open even if mark-read fails transiently
      }
    }
  }

  async function handleMarkAllRead() {
    if (markingAll) return;
    setMarkingAll(true);
    setError('');
    try {
      const res = await markAllNotificationsRead();
      onUnreadCountChange(res.unreadCount);
      const nowIso = new Date().toISOString();
      setItems(prev =>
        unreadOnly ? [] : prev.map(i => (i.readAt ? i : { ...i, readAt: nowIso })),
      );
      if (selected && !selected.readAt) {
        setSelected({ ...selected, readAt: nowIso });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa thể đánh dấu tất cả đã đọc.');
    } finally {
      setMarkingAll(false);
    }
  }

  function handleDeepLink(url: string) {
    onClose();
    if (onNavigate) {
      onNavigate(url);
    } else {
      window.location.assign(url);
    }
  }

  return (
    <div
      className="uc68-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="uc68-drawer" role="dialog" aria-modal="true" aria-label="Hộp thư thông báo cá nhân">
        <header className="uc68-header">
          <h2>Thông báo của bạn</h2>
          <div className="uc68-header-actions">
            <button
              type="button"
              className="uc68-btn"
              onClick={() => {
                setPage(0);
                setReloadKey(k => k + 1);
              }}
              disabled={loading}
            >
              Làm mới
            </button>
            <button type="button" className="uc68-btn" onClick={onClose}>
              Đóng
            </button>
          </div>
        </header>

        {!selected && (
          <div className="uc68-toolbar">
            <div className="uc68-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={!unreadOnly}
                className={`uc68-tab${!unreadOnly ? ' is-active' : ''}`}
                onClick={() => {
                  setUnreadOnly(false);
                  setPage(0);
                }}
              >
                Tất cả
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={unreadOnly}
                className={`uc68-tab${unreadOnly ? ' is-active' : ''}`}
                onClick={() => {
                  setUnreadOnly(true);
                  setPage(0);
                }}
              >
                Chưa đọc
              </button>
            </div>
            <button
              type="button"
              className="uc68-btn uc68-btn--link"
              disabled={markingAll || loading}
              onClick={() => void handleMarkAllRead()}
            >
              {markingAll ? 'Đang cập nhật…' : 'Đánh dấu tất cả là đã đọc'}
            </button>
          </div>
        )}

        <div className="uc68-body">
          {error && (
            <div style={{ padding: 10, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: '0.86rem' }} role="alert">
              {error}
            </div>
          )}

          {selected ? (
            <div className="uc68-detail">
              <button
                type="button"
                className="uc68-btn"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setSelected(null)}
              >
                ← Quay lại hộp thư
              </button>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem', color: '#0f172a' }}>{selected.title}</h3>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  {NOTIFICATION_TYPE_LABELS[selected.type as NotificationType] || selected.type} ·{' '}
                  {formatDateTime(selected.createdAt)}
                </div>
              </div>
              <div
                className="uc68-detail-content"
                dangerouslySetInnerHTML={{ __html: selected.body }}
              />
              {selected.actionUrl && selected.actionLabel && (
                <button
                  type="button"
                  className="uc68-btn uc68-btn--primary"
                  style={{ alignSelf: 'flex-start', padding: '9px 16px' }}
                  onClick={() => handleDeepLink(selected.actionUrl!)}
                >
                  {selected.actionLabel}
                </button>
              )}
            </div>
          ) : loading && items.length === 0 ? (
            <p role="status" style={{ textAlign: 'center', color: '#64748b' }}>
              Đang tải thông báo…
            </p>
          ) : items.length === 0 ? (
            <div className="uc68-empty" role="status">
              <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <p style={{ margin: 0 }}>Bạn chưa có thông báo nào</p>
            </div>
          ) : (
            <>
              <ul className="uc68-list">
                {items.map(item => {
                  const isUnread = !item.readAt;
                  return (
                    <li
                      key={item.receiptId}
                      className={`uc68-item${isUnread ? ' uc68-item--unread' : ''}`}
                      onClick={() => void handleSelectItem(item)}
                    >
                      <div className="uc68-item-top">
                        <div className="uc68-item-title-wrap">
                          {isUnread && <span className="uc68-unread-dot" aria-label="Chưa đọc" />}
                          <span className="uc68-item-title">{item.title}</span>
                        </div>
                      </div>
                      {item.excerpt && <p className="uc68-item-excerpt">{item.excerpt}</p>}
                      <div className="uc68-item-meta">
                        <span>{NOTIFICATION_TYPE_LABELS[item.type as NotificationType] || item.type}</span>
                        <span>{formatDateTime(item.createdAt)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {hasNext && (
                <button
                  type="button"
                  className="uc68-btn"
                  disabled={loading}
                  onClick={() => setPage(p => p + 1)}
                >
                  {loading ? 'Đang tải…' : 'Tải thêm thông báo'}
                </button>
              )}
            </>
          )}
        </div>

        {userRole === 'HOST' && (
          <footer className="uc68-host-bar">
            <button
              type="button"
              className="uc68-btn uc68-btn--primary"
              onClick={() => setManualModalOpen(true)}
            >
              Tạo thông báo mới
            </button>
            <button
              type="button"
              className="uc68-btn"
              onClick={() => handleDeepLink(NOTIFICATION_HISTORY_PATH)}
            >
              Lịch sử thông báo
            </button>
          </footer>
        )}
      </aside>

      {userRole === 'HOST' && (
        <CreateManualNotificationModal
          open={manualModalOpen}
          onClose={() => setManualModalOpen(false)}
          onSent={() => {
            setPage(0);
            setReloadKey(k => k + 1);
          }}
        />
      )}
    </div>
  );
};
