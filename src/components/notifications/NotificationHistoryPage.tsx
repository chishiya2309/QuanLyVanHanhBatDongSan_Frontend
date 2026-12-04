import React, { useEffect, useState } from 'react';
import { listCustomers } from '../../services/customerApi';
import {
  fetchNotificationHistory,
  NOTIFICATION_TYPE_LABELS,
  type DeliveryAggregateStatus,
  type NotificationHistoryPage as NotificationHistoryPageData,
  type NotificationType,
} from '../../services/notificationHistoryApi';
import type { CustomerResponse } from '../../types/customer';
import { CreateManualNotificationModal } from './CreateManualNotificationModal';
import { NotificationDetailDrawer } from './NotificationDetailDrawer';
import './notificationHistory.css';

function currentMonthRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const lastDay = String(new Date(y, now.getMonth() + 1, 0).getDate()).padStart(2, '0');
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${lastDay}` };
}

function formatDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function renderStatusBadge(status: DeliveryAggregateStatus) {
  if (status === 'SUCCEEDED') return <span className="uc67-badge uc67-badge--success">Thành công</span>;
  if (status === 'IN_PROGRESS') return <span className="uc67-badge uc67-badge--progress">Đang gửi</span>;
  return <span className="uc67-badge uc67-badge--failed">Có lỗi</span>;
}

export const NotificationHistoryPage: React.FC = () => {
  const defaults = currentMonthRange();
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);
  const [type, setType] = useState<NotificationType | ''>('');
  const [customerId, setCustomerId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<20 | 50>(20);
  const [refreshKey, setRefreshKey] = useState(0);

  const [customers, setCustomers] = useState<CustomerResponse[]>([]);
  const [data, setData] = useState<NotificationHistoryPageData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    listCustomers({ page: 0, size: 100 })
      .then(p => setCustomers(p.content))
      .catch(() => setCustomers([]));
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void Promise.resolve().then(() => {
      if (ac.signal.aborted) return;
      setLoading(true);
      setError('');
    });
    fetchNotificationHistory(
      { fromDate, toDate, type, customerId, keyword, page, size },
      ac.signal,
    )
      .then(res => {
        if (!ac.signal.aborted) setData(res);
      })
      .catch(e => {
        if (!ac.signal.aborted) {
          setData(null);
          setError(e instanceof Error ? e.message : 'Không thể tải danh sách thông báo lúc này. Vui lòng thử lại sau');
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [fromDate, toDate, type, customerId, keyword, page, size, refreshKey]);

  function handleReset() {
    const d = currentMonthRange();
    setFromDate(d.from);
    setToDate(d.to);
    setType('');
    setCustomerId('');
    setKeyword('');
    setPage(0);
  }

  return (
    <section className="pc-page uc67-page">
      <header className="uc67-header">
        <div>
          <h1>Lịch sử gửi thông báo</h1>
          <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: '0.9rem' }}>
            Tra cứu trạng thái chuyển phát In-App / Email và gửi lại các lượt Email lỗi.
          </p>
        </div>
        <button type="button" className="uc67-btn uc67-btn--primary" onClick={() => setCreateOpen(true)}>
          Tạo thông báo mới
        </button>
      </header>

      <form
        className="uc67-filters"
        onSubmit={e => {
          e.preventDefault();
          setPage(0);
          setRefreshKey(k => k + 1);
        }}
      >
        <label className="uc67-field">
          <span>Từ ngày</span>
          <input
            type="date"
            className="uc67-input"
            value={fromDate}
            onChange={e => {
              setFromDate(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <label className="uc67-field">
          <span>Đến ngày</span>
          <input
            type="date"
            className="uc67-input"
            value={toDate}
            onChange={e => {
              setToDate(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <label className="uc67-field">
          <span>Loại thông báo</span>
          <select
            className="uc67-select"
            value={type}
            onChange={e => {
              setType(e.target.value as NotificationType | '');
              setPage(0);
            }}
          >
            <option value="">Tất cả loại</option>
            {(Object.keys(NOTIFICATION_TYPE_LABELS) as NotificationType[]).map(k => (
              <option key={k} value={k}>
                {NOTIFICATION_TYPE_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="uc67-field">
          <span>Khách thuê</span>
          <select
            className="uc67-select"
            value={customerId}
            onChange={e => {
              setCustomerId(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Tất cả khách thuê</option>
            {customers.map(c => (
              <option key={c.id} value={c.id}>
                {c.fullName}
              </option>
            ))}
          </select>
        </label>
        <label className="uc67-field">
          <span>Từ khóa</span>
          <input
            type="search"
            className="uc67-input"
            placeholder="Tiêu đề, tên, email, SĐT..."
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
          />
        </label>
        <div className="uc67-filter-actions">
          <button type="submit" className="uc67-btn uc67-btn--primary" disabled={loading}>
            Tìm kiếm
          </button>
          <button type="button" className="uc67-btn" onClick={handleReset} disabled={loading}>
            Đặt lại bộ lọc
          </button>
        </div>
      </form>

      {error && (
        <div className="uc67-error" role="alert">
          <p style={{ margin: 0 }}>{error}</p>
          <button type="button" className="uc67-btn" onClick={() => setRefreshKey(k => k + 1)}>
            Tải lại trang
          </button>
        </div>
      )}

      {loading && !data && <p role="status">Đang tải lịch sử thông báo…</p>}

      {!loading && !error && data && data.content.length === 0 && (
        <div className="uc67-empty" role="status">
          <p style={{ margin: 0 }}>Không tìm thấy thông báo nào trong khoảng thời gian hoặc tiêu chí đã chọn</p>
          <button type="button" className="uc67-btn" onClick={handleReset}>
            Đặt lại bộ lọc
          </button>
        </div>
      )}

      {data && data.content.length > 0 && (
        <>
          <div className="uc67-table-wrap">
            <table className="uc67-table">
              <thead>
                <tr>
                  <th>Thời gian gửi</th>
                  <th>Tiêu đề</th>
                  <th>Loại thông báo</th>
                  <th>Người nhận</th>
                  <th>Kênh gửi</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {data.content.map(item => (
                  <tr key={item.id} onClick={() => setSelectedId(item.id)}>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td>
                      <strong>{item.title}</strong>
                    </td>
                    <td>{NOTIFICATION_TYPE_LABELS[item.type as NotificationType] || item.type}</td>
                    <td>{item.recipientCount}</td>
                    <td>
                      {item.channels.map(ch => (
                        <span key={ch} className="uc67-badge uc67-badge--channel">
                          {ch === 'IN_APP' ? 'In-App' : ch === 'EMAIL' ? 'Email' : ch}
                        </span>
                      ))}
                    </td>
                    <td>{renderStatusBadge(item.overallStatus)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="uc67-pagination">
            <div>
              Tổng: <strong>{data.totalElements}</strong> thông báo · Trang {data.page + 1}/{Math.max(1, data.totalPages)}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>Hiển thị:</span>
                <select
                  className="uc67-select"
                  value={size}
                  onChange={e => {
                    setSize(Number(e.target.value) as 20 | 50);
                    setPage(0);
                  }}
                >
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </label>
              <button
                type="button"
                className="uc67-btn"
                disabled={data.first || loading}
                onClick={() => setPage(p => Math.max(0, p - 1))}
              >
                Trước
              </button>
              <button
                type="button"
                className="uc67-btn"
                disabled={data.last || loading}
                onClick={() => setPage(p => p + 1)}
              >
                Sau
              </button>
            </div>
          </div>
        </>
      )}

      <NotificationDetailDrawer
        notificationId={selectedId}
        onClose={() => setSelectedId(null)}
        onRetried={() => setRefreshKey(k => k + 1)}
      />

      <CreateManualNotificationModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSent={() => setRefreshKey(k => k + 1)}
      />
    </section>
  );
};
