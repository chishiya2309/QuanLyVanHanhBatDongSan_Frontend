import React from 'react';
import type { BatchApproveResult } from '../../types/paymentProofApproval';

interface BatchApproveSummaryBannerProps {
  summary: BatchApproveResult | null;
  onDismiss: () => void;
}

export const BatchApproveSummaryBanner: React.FC<BatchApproveSummaryBannerProps> = ({
  summary,
  onDismiss,
}) => {
  if (!summary) return null;

  const failedItems = summary.results.filter((item) => !item.success);

  return (
    <section className="uc46-summary-banner" aria-label="Kết quả duyệt nhanh hàng loạt">
      <div className="uc46-summary-header">
        <strong>
          Kết quả duyệt hàng loạt: {summary.succeededCount}/{summary.totalRequested} biên lai thành công
          {summary.failedCount > 0 ? `, ${summary.failedCount} biên lai không thể duyệt` : ''}
        </strong>
        <button
          type="button"
          className="uc46-btn uc46-btn--ghost uc46-btn--sm"
          onClick={onDismiss}
        >
          Đóng
        </button>
      </div>

      {failedItems.length > 0 && (
        <ul className="uc46-summary-list">
          {failedItems.map((item) => (
            <li key={item.proofId}>
              Biên lai {item.roomCode ? `Phòng ${item.roomCode}` : item.proofId.slice(0, 8)}: {item.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
