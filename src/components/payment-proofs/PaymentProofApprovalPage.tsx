import React, { useCallback, useEffect, useState } from 'react';
import { usePendingPaymentProofs } from '../../hooks/usePendingPaymentProofs';
import {
  MATCH_STATUS_LABELS,
  type ApproveProofResult,
  type ProofMatchStatus,
  type RejectProofResult,
} from '../../types/paymentProofApproval';
import { formatProofDateTime, formatVnd } from '../../utils/paymentProofNavigation';
import { BatchApproveSummaryBanner } from './BatchApproveSummaryBanner';
import { PaymentProofToast } from './PaymentProofToast';
import { ProofComparisonDrawer } from './ProofComparisonDrawer';
import './paymentProofApproval.css';

interface PaymentProofApprovalPageProps {
  initialProofId?: string;
  externalRefreshSignal?: number;
  onProofSelectionChange?: (proofId: string | null) => void;
}

function matchBadgeClass(status: ProofMatchStatus): string {
  if (status === 'EXACT_MATCH') return 'uc46-badge uc46-badge--exact';
  if (status === 'NEEDS_REVIEW') return 'uc46-badge uc46-badge--review';
  return 'uc46-badge uc46-badge--manual';
}

export const PaymentProofApprovalPage: React.FC<PaymentProofApprovalPageProps> = ({
  initialProofId,
  externalRefreshSignal = 0,
  onProofSelectionChange,
}) => {
  const [activeProofId, setActiveProofId] = useState<string | null>(initialProofId ?? null);

  useEffect(() => {
    if (initialProofId !== undefined) {
      void Promise.resolve().then(() => setActiveProofId(initialProofId ?? null));
    }
  }, [initialProofId]);

  const pending = usePendingPaymentProofs(externalRefreshSignal);

  const openProof = useCallback(
    (proofId: string | null) => {
      setActiveProofId(proofId);
      onProofSelectionChange?.(proofId);
    },
    [onProofSelectionChange],
  );

  const handleApproved = useCallback(
    (result: ApproveProofResult) => {
      openProof(null);
      pending.showToast('success', result.message);
      pending.refresh();
    },
    [openProof, pending],
  );

  const handleRejected = useCallback(
    (result: RejectProofResult) => {
      openProof(null);
      pending.showToast('warning', result.message);
      pending.refresh();
    },
    [openProof, pending],
  );

  const handleConflictRefresh = useCallback(
    (_code: string, message: string, shouldClose: boolean) => {
      if (shouldClose) {
        openProof(null);
      }
      pending.showToast('warning', message);
      pending.refresh();
    },
    [openProof, pending],
  );

  const allQuickSelected =
    pending.quickApprovableItems.length > 0 &&
    pending.selectedIds.length === pending.quickApprovableItems.length;

  return (
    <div className="uc46-page">
      <header className="uc46-header">
        <div>
          <h1 className="uc46-title">Biên lai chờ duyệt</h1>
          <p className="uc46-subtitle">
            Đối chiếu nhanh biến động chuyển khoản của khách thuê, duyệt 1 chạm để tự động gạch nợ hóa đơn và ghi sổ quỹ.
          </p>
        </div>
        <div className="uc46-header-actions">
          <button
            type="button"
            className="uc46-btn"
            onClick={pending.refresh}
            disabled={pending.loading}
          >
            Làm mới
          </button>
        </div>
      </header>

      <div className="uc46-toolbar">
        <div className="uc46-filters">
          <select
            aria-label="Lọc theo trạng thái đối chiếu"
            className="uc46-select"
            value={pending.filters.matchStatus ?? ''}
            onChange={(event) => {
              const value = event.target.value as ProofMatchStatus | '';
              pending.setMatchStatusFilter(value || undefined);
            }}
          >
            <option value="">Tất cả trạng thái khớp</option>
            <option value="EXACT_MATCH">Khớp 100%</option>
            <option value="NEEDS_REVIEW">Cần kiểm tra</option>
            <option value="NEEDS_MANUAL_CHECK">Kiểm tra thủ công</option>
          </select>

          {pending.quickApprovableItems.length > 0 && (
            <button
              type="button"
              className="uc46-btn uc46-btn--sm"
              onClick={pending.toggleSelectAllQuickApprovable}
              disabled={pending.batchApproving}
            >
              {allQuickSelected
                ? 'Bỏ chọn tất cả'
                : `Chọn tất cả mục Khớp 100% (${pending.quickApprovableItems.length})`}
            </button>
          )}
        </div>

        <span className="uc46-subtitle">
          Tổng chờ duyệt: <strong>{pending.data.totalElements}</strong> biên lai
        </span>
      </div>

      {pending.selectedIds.length > 0 && (
        <div className="uc46-batch-bar" role="region" aria-label="Duyệt nhanh hàng loạt">
          <span className="uc46-batch-count">
            Đã chọn {pending.selectedIds.length} biên lai Khớp 100%
          </span>
          <button
            type="button"
            className="uc46-btn uc46-btn--approve"
            onClick={() => void pending.batchApproveSelected()}
            disabled={pending.batchApproving || !!pending.quickApprovingId}
          >
            {pending.batchApproving ? 'Đang duyệt hàng loạt...' : 'Duyệt tất cả mục đã chọn'}
          </button>
        </div>
      )}

      <BatchApproveSummaryBanner
        summary={pending.batchSummary}
        onDismiss={pending.dismissBatchSummary}
      />

      {pending.error && (
        <div className="uc46-alert uc46-alert--error" role="alert">
          <span>{pending.error}</span>
          <button type="button" className="uc46-btn uc46-btn--sm" onClick={pending.refresh}>
            Thử lại
          </button>
        </div>
      )}

      {pending.loading && pending.data.content.length === 0 ? (
        <div className="uc46-state-box" role="status">
          Đang tải danh sách biên lai chờ duyệt...
        </div>
      ) : pending.data.content.length === 0 ? (
        <div className="uc46-empty">
          <h3>Không có biên lai nào đang chờ duyệt</h3>
          <p>Khi khách thuê gửi biên lai chuyển khoản qua VietQR, danh sách sẽ hiển thị tại đây để bạn đối chiếu.</p>
        </div>
      ) : (
        <div className="uc46-table-wrap">
          <table className="uc46-table">
            <thead>
              <tr>
                <th scope="col" aria-label="Chọn duyệt nhanh">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả biên lai Khớp 100%"
                    checked={allQuickSelected}
                    disabled={pending.quickApprovableItems.length === 0 || pending.batchApproving}
                    onChange={pending.toggleSelectAllQuickApprovable}
                  />
                </th>
                <th scope="col">Phòng &amp; Khách thuê</th>
                <th scope="col">Hóa đơn &amp; Dư nợ</th>
                <th scope="col">Biên lai / OCR</th>
                <th scope="col">Trạng thái khớp</th>
                <th scope="col">Thời điểm gửi</th>
                <th scope="col" style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pending.data.content.map((item) => {
                const isSelected = pending.selectedIds.includes(item.proofId);
                const isQuickApproving = pending.quickApprovingId === item.proofId;
                return (
                  <tr key={item.proofId}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Chọn biên lai Phòng ${item.roomCode}`}
                        checked={isSelected}
                        disabled={!item.canQuickApprove || pending.batchApproving}
                        onChange={() => pending.toggleSelect(item)}
                      />
                    </td>
                    <td>
                      <div className="uc46-cell-primary">Phòng {item.roomCode}</div>
                      <div className="uc46-cell-secondary">
                        {item.customerName} · {item.buildingName}
                      </div>
                    </td>
                    <td>
                      <div className="uc46-money">{formatVnd(item.invoiceRemaining)}</div>
                      <div className="uc46-cell-secondary">{item.invoiceNumber}</div>
                    </td>
                    <td>
                      <div className="uc46-money">
                        {formatVnd(item.ocrExtractedAmount ?? item.submittedAmount)}
                      </div>
                      <div className="uc46-cell-secondary">
                        Gửi: {formatVnd(item.submittedAmount)}
                      </div>
                    </td>
                    <td>
                      <span className={matchBadgeClass(item.matchStatus)}>
                        {MATCH_STATUS_LABELS[item.matchStatus]}
                      </span>
                    </td>
                    <td>{formatProofDateTime(item.createdAt)}</td>
                    <td>
                      <div className="uc46-row-actions">
                        <button
                          type="button"
                          className="uc46-btn uc46-btn--sm"
                          onClick={() => openProof(item.proofId)}
                        >
                          Đối chiếu
                        </button>
                        {item.canQuickApprove && (
                          <button
                            type="button"
                            className="uc46-btn uc46-btn--approve uc46-btn--sm"
                            disabled={!!pending.quickApprovingId || pending.batchApproving}
                            onClick={() => void pending.quickApproveSingle(item.proofId)}
                          >
                            {isQuickApproving ? 'Đang duyệt...' : 'Duyệt nhanh'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pending.data.totalPages > 1 && (
        <div className="uc46-pagination">
          <span>
            Trang {pending.data.page + 1} / {pending.data.totalPages}
          </span>
          <div className="uc46-row-actions">
            <button
              type="button"
              className="uc46-btn uc46-btn--sm"
              disabled={pending.data.page <= 0 || pending.loading}
              onClick={() => pending.setPage(pending.data.page - 1)}
            >
              Trang trước
            </button>
            <button
              type="button"
              className="uc46-btn uc46-btn--sm"
              disabled={pending.data.page + 1 >= pending.data.totalPages || pending.loading}
              onClick={() => pending.setPage(pending.data.page + 1)}
            >
              Trang sau
            </button>
          </div>
        </div>
      )}

      <ProofComparisonDrawer
        proofId={activeProofId}
        onClose={() => openProof(null)}
        onApproved={handleApproved}
        onRejected={handleRejected}
        onConflictRefresh={handleConflictRefresh}
      />

      <PaymentProofToast toast={pending.toast} onDismiss={pending.dismissToast} />
    </div>
  );
};
