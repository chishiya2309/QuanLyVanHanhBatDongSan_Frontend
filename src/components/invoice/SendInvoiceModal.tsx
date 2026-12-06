import { createPortal } from 'react-dom';
import { useEffect, useId, type FormEvent } from 'react';
import { useSendInvoice } from '../../hooks/useSendInvoice';
import {
  CUSTOM_MESSAGE_MAX_LENGTH,
  type SendInvoiceDispatchResult,
} from '../../types/invoiceDispatch';
import './invoiceDispatch.css';

const currencyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

function formatMoney(value: number | string | null | undefined): string {
  if (value == null) return '—';
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? currencyFmt.format(numeric) : String(value);
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return iso;
}

export interface SendInvoiceModalProps {
  invoiceId: string | null;
  onClose: () => void;
  onSuccess: (result: SendInvoiceDispatchResult) => void;
}

export function SendInvoiceModal({ invoiceId, onClose, onSuccess }: SendInvoiceModalProps) {
  const titleId = useId();
  const messageInputId = useId();
  const {
    preview,
    loading,
    loadError,
    selectedChannels,
    customMessage,
    confirmPaidResend,
    cooldownSeconds,
    submitting,
    submitError,
    channelError,
    toggleChannel,
    updateCustomMessage,
    setConfirmPaidResend,
    submit,
    retryLoad,
  } = useSendInvoice(invoiceId);

  useEffect(() => {
    if (!invoiceId) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [invoiceId, submitting, onClose]);

  if (!invoiceId) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dispatched = await submit();
    if (dispatched) {
      onSuccess(dispatched);
      onClose();
    }
  }

  const maxMessageLen = preview?.maxCustomMessageLength ?? CUSTOM_MESSAGE_MAX_LENGTH;
  const submitDisabled =
    loading ||
    !preview ||
    submitting ||
    cooldownSeconds > 0 ||
    selectedChannels.length === 0 ||
    (preview.paidResendWarningRequired && !confirmPaidResend);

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
              Gửi hóa đơn cho khách thuê
            </h2>
            <p className="uc51-dialog__subtitle">
              Kiểm tra thông tin người nhận, số liệu chứng từ và chọn kênh chuyển phát.
            </p>
          </div>
          <button
            type="button"
            className="uc51-dialog__close"
            aria-label="Đóng hộp thoại gửi hóa đơn"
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
          <div className="uc51-dialog__body" aria-busy="true" aria-label="Đang tải thông tin gửi hóa đơn">
            <div className="uc51-skeleton uc51-skeleton--tall" />
            <div className="uc51-skeleton" />
            <div className="uc51-skeleton uc51-skeleton--tall" />
          </div>
        )}

        {!loading && loadError && (
          <>
            <div className="uc51-dialog__body">
              <div className="uc51-alert uc51-alert--error" role="alert">
                {loadError.message}
              </div>
            </div>
            <footer className="uc51-dialog__footer">
              <button type="button" className="uc51-btn" onClick={onClose}>
                Đóng
              </button>
              {loadError.code !== 'INVOICE_NOT_ISSUED' &&
                loadError.code !== 'NOTIFICATION_NO_CONTACT_DESTINATION' &&
                loadError.code !== 'FORBIDDEN' &&
                loadError.code !== 'INVOICE_NOT_FOUND' && (
                  <button type="button" className="uc51-btn uc51-btn--primary" onClick={retryLoad}>
                    Thử lại
                  </button>
                )}
            </footer>
          </>
        )}

        {!loading && preview && (
          <form onSubmit={handleSubmit} noValidate>
            <div className="uc51-dialog__body">
              {preview.paidResendWarningRequired && (
                <div className="uc51-alert uc51-alert--warn" role="status">
                  <div>
                    {preview.paidResendWarningMessage ||
                      'Hóa đơn này đã thanh toán đầy đủ. Bạn có muốn gửi lại thông tin hóa đơn để khách đối chiếu không?'}
                  </div>
                  <label className="uc51-confirm-check">
                    <input
                      type="checkbox"
                      checked={confirmPaidResend}
                      onChange={event => setConfirmPaidResend(event.target.checked)}
                    />
                    <span>
                      Tôi xác nhận gửi lại thông tin hóa đơn với nhãn ĐÃ THANH TOÁN ĐẦY ĐỦ (không đính kèm mã QR thu tiền).
                    </span>
                  </label>
                </div>
              )}

              {cooldownSeconds > 0 && (
                <div className="uc51-alert uc51-alert--warn" role="alert">
                  Vui lòng đợi tối thiểu 30 giây trước khi gửi lại hóa đơn này (còn{' '}
                  <strong className="uc51-num">{cooldownSeconds}</strong> giây).
                </div>
              )}

              <section aria-label="Thông tin người nhận và hóa đơn">
                <h3 className="uc51-section-title">Thông tin người nhận &amp; chứng từ</h3>
                <dl className="uc51-meta-grid">
                  <div className="uc51-meta-item">
                    <dt>Khách thuê đại diện</dt>
                    <dd>{preview.customerName || '—'}</dd>
                  </div>
                  <div className="uc51-meta-item">
                    <dt>Số điện thoại</dt>
                    <dd className="uc51-num">{preview.customerPhone || '—'}</dd>
                  </div>
                  <div className="uc51-meta-item">
                    <dt>Địa chỉ email</dt>
                    <dd>{preview.customerEmail || 'Chưa có email'}</dd>
                  </div>
                  <div className="uc51-meta-item">
                    <dt>Số hiệu hóa đơn</dt>
                    <dd className="uc51-num">{preview.invoiceNumber || preview.invoiceId}</dd>
                  </div>
                  <div className="uc51-meta-item">
                    <dt>Phòng / Tòa nhà</dt>
                    <dd>
                      {[preview.roomCode, preview.buildingName].filter(Boolean).join(' – ') || '—'}
                    </dd>
                  </div>
                  <div className="uc51-meta-item">
                    <dt>Kỳ tính tiền</dt>
                    <dd className="uc51-num">
                      {formatDate(preview.billingPeriodFrom)} – {formatDate(preview.billingPeriodTo)}
                    </dd>
                  </div>
                  <div className="uc51-meta-item">
                    <dt>Hạn thanh toán</dt>
                    <dd className="uc51-num">{formatDate(preview.dueDate)}</dd>
                  </div>
                </dl>
              </section>

              <section aria-label="Tóm tắt số tiền hóa đơn">
                <div className="uc51-money-strip">
                  <div className="uc51-money-cell">
                    <span className="uc51-money-label">Tổng tiền hóa đơn</span>
                    <span className="uc51-money-value">{formatMoney(preview.totalAmount)}</span>
                  </div>
                  <div className="uc51-money-cell">
                    <span className="uc51-money-label">Số tiền đã trả</span>
                    <span className="uc51-money-value">{formatMoney(preview.paidAmount)}</span>
                  </div>
                  <div
                    className={`uc51-money-cell ${
                      preview.remainingAmount > 0 ? 'uc51-money-cell--debt' : 'uc51-money-cell--paid'
                    }`}
                  >
                    <span className="uc51-money-label">Số tiền còn nợ</span>
                    <span className="uc51-money-value">{formatMoney(preview.remainingAmount)}</span>
                  </div>
                </div>

                {preview.costSummary.length > 0 && (
                  <ul className="uc51-cost-list" aria-label="Tóm tắt chi phí">
                    {preview.costSummary.map((line, index) => (
                      <li key={`${line.name}-${index}`} className="uc51-cost-row">
                        <span>{line.name}</span>
                        <span className="uc51-num">{formatMoney(line.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-label="Chọn kênh chuyển phát">
                <h3 className="uc51-section-title">Kênh gửi thông báo</h3>
                <div className="uc51-channels">
                  <label
                    className={`uc51-channel-item${!preview.channels.inApp.available ? ' uc51-channel-item--disabled' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedChannels.includes('IN_APP')}
                      disabled={!preview.channels.inApp.available || submitting}
                      onChange={event => toggleChannel('IN_APP', event.target.checked)}
                    />
                    <span className="uc51-channel-meta">
                      <span className="uc51-channel-name">Thông báo ứng dụng</span>
                      {preview.channels.inApp.available ? (
                        <span className="uc51-channel-dest">
                          Hòm thư tài khoản: {preview.channels.inApp.destination || preview.customerName}
                        </span>
                      ) : (
                        <span className="uc51-channel-reason">
                          {preview.channels.inApp.disabledReason || 'Khách thuê chưa có tài khoản ứng dụng hoạt động.'}
                        </span>
                      )}
                    </span>
                  </label>

                  <label
                    className={`uc51-channel-item${!preview.channels.email.available ? ' uc51-channel-item--disabled' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedChannels.includes('EMAIL')}
                      disabled={!preview.channels.email.available || submitting}
                      onChange={event => toggleChannel('EMAIL', event.target.checked)}
                    />
                    <span className="uc51-channel-meta">
                      <span className="uc51-channel-name">Thư điện tử</span>
                      {preview.channels.email.available ? (
                        <span className="uc51-channel-dest">{preview.channels.email.destination}</span>
                      ) : (
                        <span className="uc51-channel-reason">
                          {preview.channels.email.disabledReason || 'Kênh gửi thư điện tử không khả dụng.'}
                        </span>
                      )}
                    </span>
                  </label>
                </div>
                {channelError && (
                  <p className="uc51-field-error" role="alert">
                    {channelError}
                  </p>
                )}
              </section>

              <div className="uc51-field">
                <span className="uc51-label">Tiêu đề mặc định</span>
                <p className="uc51-readonly">{preview.defaultTitle}</p>
              </div>

              <div className="uc51-field">
                <div className="uc51-field__header">
                  <label htmlFor={messageInputId} className="uc51-label">
                    Lời nhắn gửi kèm (tùy chọn)
                  </label>
                  <span className="uc51-counter">
                    {customMessage.length}/{maxMessageLen}
                  </span>
                </div>
                <textarea
                  id={messageInputId}
                  className="uc51-textarea"
                  maxLength={maxMessageLen}
                  value={customMessage}
                  disabled={submitting}
                  placeholder="Ví dụ: Nhờ bạn thanh toán đúng hạn giúp mình nhé"
                  onChange={event => updateCustomMessage(event.target.value)}
                />
              </div>

              {submitError && (
                <div className="uc51-alert uc51-alert--error" role="alert">
                  {submitError.message}
                </div>
              )}
            </div>

            <footer className="uc51-dialog__footer">
              <button type="button" className="uc51-btn" disabled={submitting} onClick={onClose}>
                Hủy
              </button>
              <button type="submit" className="uc51-btn uc51-btn--primary" disabled={submitDisabled}>
                {submitting ? 'Đang gửi…' : 'Xác nhận gửi'}
              </button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
