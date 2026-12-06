import type {
  InvoiceDispatchChannel,
  InvoiceDispatchHistoryItem,
  InvoiceDispatchStatus,
} from '../../types/invoiceDispatch';
import './invoiceDispatch.css';

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function statusLabel(status: InvoiceDispatchStatus): string {
  switch (status) {
    case 'SUCCEEDED':
      return 'Gửi thành công';
    case 'PARTIAL_FAILED':
      return 'Thành công một phần';
    case 'FAILED':
      return 'Gửi thất bại';
    case 'PROCESSING':
      return 'Đang chuyển phát';
    default:
      return 'Đang chờ xử lý';
  }
}

function statusBadgeClass(status: InvoiceDispatchStatus): string {
  switch (status) {
    case 'SUCCEEDED':
      return 'uc51-badge uc51-badge--success';
    case 'PARTIAL_FAILED':
      return 'uc51-badge uc51-badge--warn';
    case 'FAILED':
      return 'uc51-badge uc51-badge--danger';
    default:
      return 'uc51-badge uc51-badge--info';
  }
}

function channelLabel(channel: InvoiceDispatchChannel | string): string {
  return channel === 'IN_APP' ? 'Ứng dụng' : channel === 'EMAIL' ? 'Email' : channel;
}

function channelStateLabel(state: string | undefined): string {
  switch (state) {
    case 'SUCCEEDED':
      return 'Thành công';
    case 'FAILED':
      return 'Thất bại';
    case 'SKIPPED':
      return 'Bỏ qua';
    default:
      return 'Đang xử lý';
  }
}

function channelStateBadgeClass(state: string | undefined): string {
  switch (state) {
    case 'SUCCEEDED':
      return 'uc51-badge uc51-badge--success';
    case 'FAILED':
      return 'uc51-badge uc51-badge--danger';
    default:
      return 'uc51-badge';
  }
}

export interface InvoiceDispatchHistorySectionProps {
  items: InvoiceDispatchHistoryItem[];
  loading: boolean;
  error: string;
  polling: boolean;
  onRefresh: () => void;
}

export function InvoiceDispatchHistorySection({
  items,
  loading,
  error,
  polling,
  onRefresh,
}: InvoiceDispatchHistorySectionProps) {
  return (
    <section className="uc51-history uc52-no-print" aria-label="Lịch sử gửi hóa đơn">
      <div className="uc51-history__header">
        <div>
          <h3 className="uc51-history__title">Lịch sử gửi hóa đơn</h3>
          {polling && (
            <span className="uc51-history__meta" role="status">
              Đang tự động cập nhật trạng thái chuyển phát…
            </span>
          )}
        </div>
        <button type="button" className="uc51-btn" disabled={loading} onClick={onRefresh}>
          {loading ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>

      {error && (
        <div className="uc51-alert uc51-alert--error">
          {error}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <p className="uc51-history__meta">
          Hóa đơn này chưa có lượt gửi thủ công nào. Nhấn &ldquo;Gửi hóa đơn&rdquo; để gửi thông báo hoặc nhắc thanh toán cho khách thuê.
        </p>
      )}

      {items.length > 0 && (
        <ul className="uc51-history__list">
          {items.map(item => (
            <li key={item.dispatchId} className="uc51-history__item">
              <div className="uc51-history__row">
                <span className="uc51-num">
                  <strong>{formatTimestamp(item.sentAt)}</strong> · Người gửi: {item.sentByName}
                </span>
                <div className="uc51-badges">
                  {item.paidResend && (
                    <span className="uc51-badge uc51-badge--info">Đối chiếu đã tất toán</span>
                  )}
                  <span className={statusBadgeClass(item.status)}>{statusLabel(item.status)}</span>
                </div>
              </div>

              <div className="uc51-badges" aria-label="Trạng thái từng kênh gửi">
                {item.selectedChannels.map(ch => {
                  const state = item.channelStates[ch];
                  return (
                    <span key={ch} className={channelStateBadgeClass(state)}>
                      {channelLabel(ch)}: {channelStateLabel(state)}
                    </span>
                  );
                })}
                {item.attemptCount > 1 && (
                  <span className="uc51-history__meta">Số lần thử: {item.attemptCount}</span>
                )}
              </div>

              {item.customMessage && (
                <p className="uc51-history__message">{item.customMessage}</p>
              )}

              {item.lastError && (
                <div className="uc51-alert uc51-alert--warn" role="status">
                  Lỗi chuyển phát: {item.lastError}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
