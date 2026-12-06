import { createPortal } from 'react-dom';
import { useEffect, useId, type FormEvent } from 'react';
import { useBatchSendInvoices } from '../../hooks/useBatchSendInvoices';
import {
  CUSTOM_MESSAGE_MAX_LENGTH,
  type BatchSendResult,
  type InvoiceDispatchChannel,
} from '../../types/invoiceDispatch';
import './invoiceDispatch.css';

const currencyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

function formatChannels(channels: InvoiceDispatchChannel[]): string {
  return channels.map(ch => (ch === 'IN_APP' ? 'Ứng dụng' : 'Email')).join(', ');
}

export interface BatchSendInvoiceModalProps {
  open: boolean;
  invoiceIds: string[];
  onClose: () => void;
  onCompleted: (result: BatchSendResult) => void;
}

export function BatchSendInvoiceModal({
  open,
  invoiceIds,
  onClose,
  onCompleted,
}: BatchSendInvoiceModalProps) {
  const titleId = useId();
  const messageId = useId();
  const {
    preview,
    loading,
    loadError,
    customMessage,
    submitting,
    submitError,
    result,
    updateCustomMessage,
    submit,
    retryLoad,
  } = useBatchSendInvoices(invoiceIds, open);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await submit();
    if (res) {
      onCompleted(res);
    }
  }

  const maxLen = preview?.maxCustomMessageLength ?? CUSTOM_MESSAGE_MAX_LENGTH;

  const modal = (
    <div
      className="uc51-backdrop"
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="uc51-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="uc51-dialog__header">
          <div>
            <h2 id={titleId} className="uc51-dialog__title">
              Gửi hóa đơn hàng loạt
            </h2>
            <p className="uc51-dialog__subtitle">
              Kiểm tra danh sách hóa đơn hợp lệ trước khi đưa vào hàng đợi chuyển phát đa kênh.
            </p>
          </div>
          <button
            type="button"
            className="uc51-dialog__close"
            aria-label="Đóng hộp thoại gửi hóa đơn hàng loạt"
            disabled={submitting}
            onClick={onClose}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M3.5 3.5l9 9M12.5 3.5l-9 9"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        {loading && (
          <div className="uc51-dialog__body" aria-busy="true">
            <div className="uc51-skeleton" />
            <div className="uc51-skeleton uc51-skeleton--tall" />
          </div>
        )}

        {!loading && loadError && (
          <>
            <div className="uc51-dialog__body">
              <div className="uc51-alert uc51-alert--error" role="alert">
                {loadError}
              </div>
            </div>
            <footer className="uc51-dialog__footer">
              <button type="button" className="uc51-btn" onClick={onClose}>
                Đóng
              </button>
              <button type="button" className="uc51-btn uc51-btn--primary" onClick={retryLoad}>
                Thử lại
              </button>
            </footer>
          </>
        )}

        {!loading && result && (
          <>
            <div className="uc51-dialog__body">
              <div className="uc51-alert uc51-alert--success" role="status">
                Đã đưa <strong className="uc51-num">{result.queuedCount}</strong> /{' '}
                <strong className="uc51-num">{result.totalRequested}</strong> hóa đơn vào hàng đợi chuyển phát.
                {result.skippedCount > 0 && ` Bỏ qua ${result.skippedCount} hóa đơn.`}
              </div>

              <div className="uc51-batch-list">
                <table className="uc51-batch-table">
                  <thead>
                    <tr>
                      <th>Số hóa đơn</th>
                      <th>Kết quả</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.results.map(item => (
                      <tr key={item.invoiceId}>
                        <td className="uc51-num">{item.invoiceNumber || item.invoiceId}</td>
                        <td>
                          <span className={`uc51-badge ${item.queued ? 'uc51-badge--success' : 'uc51-badge--warn'}`}>
                            {item.queued ? 'Đã xếp hàng đợi' : 'Bỏ qua'}
                          </span>
                        </td>
                        <td>
                          {item.queued
                            ? `Kênh: ${formatChannels(item.channelsQueued)}`
                            : item.skipReasonMessage || item.skipReasonCode || 'Không đủ điều kiện gửi'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <footer className="uc51-dialog__footer">
              <button type="button" className="uc51-btn uc51-btn--primary" onClick={onClose}>
                Đóng
              </button>
            </footer>
          </>
        )}

        {!loading && !result && preview && (
          <form onSubmit={handleSubmit} noValidate>
            <div className="uc51-dialog__body">
              <div className="uc51-batch-summary" role="status">
                <span className="uc51-badge uc51-badge--info">
                  Tổng chọn: {preview.totalRequested}
                </span>
                <span className="uc51-badge uc51-badge--success">
                  Hợp lệ gửi: {preview.eligibleCount}
                </span>
                {preview.skippedCount > 0 && (
                  <span className="uc51-badge uc51-badge--warn">
                    Bỏ qua: {preview.skippedCount}
                  </span>
                )}
              </div>

              {preview.eligibleItems.length > 0 && (
                <section aria-label="Danh sách hóa đơn hợp lệ">
                  <h3 className="uc51-section-title">Hóa đơn sẽ được gửi ({preview.eligibleCount})</h3>
                  <div className="uc51-batch-list">
                    <table className="uc51-batch-table">
                      <thead>
                        <tr>
                          <th>Số hóa đơn</th>
                          <th>Phòng</th>
                          <th>Khách thuê</th>
                          <th>Còn nợ</th>
                          <th>Kênh khả dụng</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.eligibleItems.map(item => (
                          <tr key={item.invoiceId}>
                            <td className="uc51-num">{item.invoiceNumber || item.invoiceId}</td>
                            <td>{item.roomCode || '—'}</td>
                            <td>{item.customerName || '—'}</td>
                            <td className="uc51-num">{currencyFmt.format(item.remainingAmount)}</td>
                            <td>{formatChannels(item.availableChannels)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {preview.skippedItems.length > 0 && (
                <section aria-label="Danh sách hóa đơn bị bỏ qua">
                  <h3 className="uc51-section-title">Hóa đơn không đủ điều kiện ({preview.skippedCount})</h3>
                  <div className="uc51-batch-list">
                    <table className="uc51-batch-table">
                      <thead>
                        <tr>
                          <th>Số hóa đơn</th>
                          <th>Phòng</th>
                          <th>Lý do bỏ qua</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.skippedItems.map(item => (
                          <tr key={item.invoiceId}>
                            <td className="uc51-num">{item.invoiceNumber || item.invoiceId}</td>
                            <td>{item.roomCode || '—'}</td>
                            <td>{item.reasonMessage}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {preview.eligibleCount === 0 && (
                <div className="uc51-alert uc51-alert--warn" role="alert">
                  Không có hóa đơn nào đủ điều kiện gửi trong danh sách đã chọn.
                </div>
              )}

              <div className="uc51-field">
                <div className="uc51-field__header">
                  <label htmlFor={messageId} className="uc51-label">
                    Lời nhắn gửi kèm chung (tùy chọn)
                  </label>
                  <span className="uc51-counter">
                    {customMessage.length}/{maxLen}
                  </span>
                </div>
                <textarea
                  id={messageId}
                  className="uc51-textarea"
                  maxLength={maxLen}
                  value={customMessage}
                  disabled={submitting || preview.eligibleCount === 0}
                  placeholder="Ví dụ: Nhờ bạn thanh toán tiền phòng đúng hạn giúp mình nhé"
                  onChange={event => updateCustomMessage(event.target.value)}
                />
              </div>

              {submitError && (
                <div className="uc51-alert uc51-alert--error" role="alert">
                  {submitError}
                </div>
              )}
            </div>

            <footer className="uc51-dialog__footer">
              <button type="button" className="uc51-btn" disabled={submitting} onClick={onClose}>
                Hủy
              </button>
              <button
                type="submit"
                className="uc51-btn uc51-btn--primary"
                disabled={submitting || preview.eligibleCount === 0}
              >
                {submitting ? 'Đang gửi hàng loạt…' : `Xác nhận gửi hàng loạt (${preview.eligibleCount})`}
              </button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
