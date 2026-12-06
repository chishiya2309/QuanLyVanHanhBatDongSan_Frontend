import React, { useEffect, useRef } from 'react';
import { useProofComparison } from '../../hooks/useProofComparison';
import {
  MATCH_STATUS_LABELS,
  OCR_STATUS_LABELS,
  OVERPAYMENT_HANDLING_LABELS,
  type ApproveProofResult,
  type OverpaymentHandling,
  type ProofMatchStatus,
  type RejectProofResult,
} from '../../types/paymentProofApproval';
import { formatProofDateTime, formatVnd } from '../../utils/paymentProofNavigation';
import { ReceiptImageLightbox } from './ReceiptImageLightbox';
import { RejectProofDialog } from './RejectProofDialog';

interface ProofComparisonDrawerProps {
  proofId: string | null;
  onClose: () => void;
  onApproved: (result: ApproveProofResult) => void;
  onRejected: (result: RejectProofResult) => void;
  onConflictRefresh: (code: string, message: string, shouldClose: boolean) => void;
}

function badgeClass(matchStatus: ProofMatchStatus): string {
  if (matchStatus === 'EXACT_MATCH') return 'uc46-badge uc46-badge--exact';
  if (matchStatus === 'NEEDS_REVIEW') return 'uc46-badge uc46-badge--review';
  return 'uc46-badge uc46-badge--manual';
}

export const ProofComparisonDrawer: React.FC<ProofComparisonDrawerProps> = ({
  proofId,
  onClose,
  onApproved,
  onRejected,
  onConflictRefresh,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const comparison = useProofComparison({
    proofId,
    onApproved,
    onRejected,
    onConflictRefresh,
  });

  useEffect(() => {
    if (!proofId) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !comparison.lightboxOpen && !comparison.rejectDialogOpen && !comparison.submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [proofId, comparison.lightboxOpen, comparison.rejectDialogOpen, comparison.submitting, onClose]);

  if (!proofId) return null;

  const { card } = comparison;

  const primaryApproveLabel = (() => {
    if (comparison.submitting) return 'Đang xử lý...';
    if (comparison.isOverpaymentMode) return 'Xác nhận tất toán hóa đơn';
    if (comparison.isPartialMode) return 'Xác nhận thanh toán một phần';
    return 'Xác nhận đã nhận tiền';
  })();

  const approveDisabled =
    comparison.submitting ||
    comparison.loading ||
    !card ||
    comparison.isAlreadyProcessed ||
    comparison.isAlreadySettled ||
    (comparison.isOverpaymentMode && !comparison.overpaymentHandling);

  return (
    <div
      className="uc46-drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !comparison.submitting) onClose();
      }}
    >
      <aside
        className="uc46-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Thẻ đối chiếu biên lai chuyển khoản"
      >
        <header className="uc46-drawer-header">
          <div>
            <h2>
              {card ? `Đối chiếu biên lai · Phòng ${card.roomCode}` : 'Đối chiếu biên lai chuyển khoản'}
            </h2>
            {card && (
              <p className="uc46-subtitle">
                {card.buildingName} · Hóa đơn {card.invoiceNumber} · Gửi lúc {formatProofDateTime(card.createdAt)}
              </p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="uc46-btn uc46-btn--ghost uc46-btn--sm"
            onClick={onClose}
            disabled={comparison.submitting}
            aria-label="Đóng thẻ đối chiếu"
          >
            Đóng
          </button>
        </header>

        <div className="uc46-drawer-body">
          {comparison.loading && (
            <div className="uc46-state-box" role="status">
              Đang tải dữ liệu đối chiếu biên lai...
            </div>
          )}

          {comparison.loadError && (
            <div className="uc46-alert uc46-alert--error" role="alert">
              <span>{comparison.loadError}</span>
            </div>
          )}

          {card && (
            <>
              {comparison.isAlreadyProcessed && (
                <div className="uc46-alert uc46-alert--warn" role="alert">
                  <span>Biên lai này đã được xử lý trước đó.</span>
                </div>
              )}

              {comparison.isAlreadySettled && !comparison.isAlreadyProcessed && (
                <div className="uc46-alert uc46-alert--error" role="alert">
                  <span>
                    Hóa đơn này đã được tất toán trước đó. Vui lòng kiểm tra lại để tránh thu trùng tiền của khách.
                  </span>
                </div>
              )}

              {comparison.actionError && (
                <div className="uc46-alert uc46-alert--error" role="alert">
                  <span>{comparison.actionError}</span>
                </div>
              )}

              <section className="uc46-section" aria-label="Tổng quan đối chiếu số tiền">
                <div className="uc46-summary-header">
                  <h3 className="uc46-section-title">Đối chiếu công nợ &amp; Biên lai</h3>
                  <span className={badgeClass(card.matchStatus)}>
                    {MATCH_STATUS_LABELS[card.matchStatus]}
                  </span>
                </div>

                <div className="uc46-compare-grid">
                  <div className="uc46-metric">
                    <div className="uc46-metric-label">Số tiền hóa đơn cần thu (dư nợ)</div>
                    <div className="uc46-metric-value">{formatVnd(card.remainingAmount)}</div>
                    <div className="uc46-cell-secondary">
                      Tổng HĐ: {formatVnd(card.invoiceTotal)} · Đã thu: {formatVnd(card.alreadyPaid)}
                    </div>
                  </div>
                  <div className="uc46-metric">
                    <div className="uc46-metric-label">Số tiền khách gửi / OCR đọc được</div>
                    <div className="uc46-metric-value">
                      {formatVnd(card.ocrExtractedAmount ?? card.submittedAmount)}
                    </div>
                    <div className="uc46-cell-secondary">
                      Khách nhập: {formatVnd(card.submittedAmount)} · {OCR_STATUS_LABELS[card.ocrStatus]}
                    </div>
                  </div>
                </div>

                <dl className="uc46-kv-list">
                  <dt>Khách thuê</dt>
                  <dd>{card.customerName}</dd>
                  <dt>Phòng / Tòa nhà</dt>
                  <dd>Phòng {card.roomCode} · {card.buildingName}</dd>
                  <dt>Nội dung OCR</dt>
                  <dd>{card.ocrExtractedContent || 'Chưa trích xuất được nội dung'}</dd>
                  {card.ocrExtractedAccount && (
                    <>
                      <dt>STK nhận (OCR)</dt>
                      <dd className="uc46-money">{card.ocrExtractedAccount}</dd>
                    </>
                  )}
                  {card.bankTransactionRef && (
                    <>
                      <dt>Mã giao dịch</dt>
                      <dd className="uc46-money">{card.bankTransactionRef}</dd>
                    </>
                  )}
                  {card.mismatchDetail && (
                    <>
                      <dt>Lưu ý đối chiếu</dt>
                      <dd>{card.mismatchDetail}</dd>
                    </>
                  )}
                </dl>
              </section>

              <section className="uc46-section" aria-label="Ảnh chụp biên lai gốc">
                <div className="uc46-summary-header">
                  <h3 className="uc46-section-title">Ảnh chụp biên lai gốc</h3>
                  <button
                    type="button"
                    className="uc46-btn uc46-btn--sm"
                    onClick={() => comparison.setLightboxOpen(true)}
                  >
                    Phóng to ảnh
                  </button>
                </div>
                <div className="uc46-receipt-preview">
                  <img
                    src={card.receiptImageUrl}
                    alt={`Ảnh biên lai chuyển khoản Phòng ${card.roomCode}`}
                    referrerPolicy="no-referrer"
                    className="uc46-receipt-img"
                    onClick={() => comparison.setLightboxOpen(true)}
                  />
                </div>
              </section>

              {!comparison.isAlreadyProcessed && !comparison.isAlreadySettled && (
                <section className="uc46-section" aria-label="Tùy chọn ghi nhận thanh toán">
                  <div className="uc46-summary-header">
                    <h3 className="uc46-section-title">Ghi nhận thanh toán &amp; Sổ quỹ</h3>
                    <button
                      type="button"
                      className="uc46-btn uc46-btn--sm"
                      onClick={() => comparison.setEditingAmount(!comparison.editingAmount)}
                      disabled={comparison.submitting}
                    >
                      {comparison.editingAmount ? 'Dùng số tiền mặc định' : 'Sửa số tiền thực nhận'}
                    </button>
                  </div>

                  {card.availableBankSources.length > 0 && (
                    <div className="uc46-field">
                      <label htmlFor="uc46-bank-source">Tài khoản ngân hàng nhận tiền</label>
                      <select
                        id="uc46-bank-source"
                        className="uc46-select"
                        value={comparison.selectedBankSourceId}
                        onChange={(event) => comparison.setSelectedBankSourceId(event.target.value)}
                        disabled={comparison.submitting}
                      >
                        {card.availableBankSources.map((source) => (
                          <option key={source.id} value={source.id}>
                            {source.name}
                            {source.accountNumber ? ` (${source.accountNumber})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {comparison.editingAmount && (
                    <div className="uc46-field">
                      <label htmlFor="uc46-actual-amount">Số tiền thực nhận từ ngân hàng (VND)</label>
                      <input
                        id="uc46-actual-amount"
                        type="text"
                        inputMode="numeric"
                        className="uc46-input uc46-money"
                        value={comparison.actualAmountInput}
                        onChange={(event) => comparison.setActualAmountInput(event.target.value)}
                        disabled={comparison.submitting}
                      />
                      {comparison.isPartialMode && (
                        <div className="uc46-alert uc46-alert--info" role="status">
                          <span>
                            Thanh toán một phần: Dư nợ còn lại sau khi gạch nợ là{' '}
                            <strong className="uc46-money">
                              {formatVnd(comparison.previewRemainingAfterApproval)}
                            </strong>
                            . Hóa đơn sẽ chuyển sang trạng thái “Thanh toán một phần”.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {comparison.isOverpaymentMode && (
                    <div className="uc46-field">
                      <div className="uc46-alert uc46-alert--warn" role="alert">
                        <span>
                          Số tiền trên biên lai lớn hơn dư nợ hóa đơn. Khoản tiền thừa:{' '}
                          <strong className="uc46-money">{formatVnd(comparison.computedOverpayment)}</strong>.
                          Hệ thống sẽ tất toán đúng bằng dư nợ ({formatVnd(card.remainingAmount)}) và lưu vết xử lý tiền thừa.
                        </span>
                      </div>

                      <div className="uc46-radio-group" role="radiogroup" aria-label="Phương án xử lý tiền thừa">
                        {(['REFUND_OUTSIDE', 'CARRY_FORWARD_NEXT_PERIOD'] as OverpaymentHandling[]).map((option) => (
                          <label key={option} className="uc46-radio-option">
                            <input
                              type="radio"
                              name="overpayment-handling"
                              value={option}
                              checked={comparison.overpaymentHandling === option}
                              onChange={() => comparison.setOverpaymentHandling(option)}
                              disabled={comparison.submitting}
                            />
                            <span>{OVERPAYMENT_HANDLING_LABELS[option]}</span>
                          </label>
                        ))}
                      </div>

                      <label htmlFor="uc46-overpayment-note">Ghi chú xử lý tiền thừa (tùy chọn)</label>
                      <textarea
                        id="uc46-overpayment-note"
                        className="uc46-textarea"
                        rows={2}
                        maxLength={500}
                        value={comparison.overpaymentNote}
                        onChange={(event) => comparison.setOverpaymentNote(event.target.value)}
                        placeholder="Ví dụ: Đã chuyển hoàn tiền thừa cho khách qua ngân hàng..."
                        disabled={comparison.submitting}
                      />
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        <footer className="uc46-drawer-footer">
          <button
            type="button"
            className="uc46-btn uc46-btn--danger"
            onClick={() => comparison.setRejectDialogOpen(true)}
            disabled={comparison.submitting || comparison.loading || !card || comparison.isAlreadyProcessed}
          >
            Từ chối
          </button>
          <button
            type="button"
            className="uc46-btn uc46-btn--approve"
            onClick={() => void comparison.submitApprove()}
            disabled={approveDisabled}
          >
            {primaryApproveLabel}
          </button>
        </footer>
      </aside>

      {card && (
        <>
          <ReceiptImageLightbox
            open={comparison.lightboxOpen}
            imageUrl={card.receiptImageUrl}
            altText={`Biên lai chuyển khoản · Phòng ${card.roomCode} (${card.invoiceNumber})`}
            onClose={() => comparison.setLightboxOpen(false)}
          />
          <RejectProofDialog
            open={comparison.rejectDialogOpen}
            roomCode={card.roomCode}
            submitting={comparison.submitting}
            onCancel={() => comparison.setRejectDialogOpen(false)}
            onConfirm={(reason) => void comparison.submitReject(reason)}
          />
        </>
      )}
    </div>
  );
};
