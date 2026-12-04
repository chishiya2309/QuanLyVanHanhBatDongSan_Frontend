import React from 'react';
import {
  dashboardMessages,
  type DashboardBlock,
  type DashboardSummary,
} from '../../types/dashboardOverview';
import { formatVnDate, formatVnd } from '../../utils/dashboardValidation';
import {
  buildCashLedgerDrilldownUrl,
  buildExpiringRoomsUrl,
  buildInvoicesDebtUrl,
  buildVacantRoomsUrl,
} from '../../utils/dashboardNavigation';

interface DashboardKpiGridProps {
  summary: DashboardSummary | null;
  loading: boolean;
  summaryError: string | null;
  onRetry: () => void;
  onNavigate: (url: string) => void;
}

function renderBlockState(
  block: DashboardBlock<unknown>,
  fallbackError: string,
  onRetry: () => void,
): React.ReactNode | null {
  if (block.status === 'INSUFFICIENT_HISTORY') {
    return (
      <div className="dash-ov-block-notice is-warn" role="status">
        <p>{block.errorMessage || dashboardMessages.insufficientHistory}</p>
      </div>
    );
  }
  if (block.status === 'ERROR' || block.data === null) {
    return (
      <div className="dash-ov-block-notice is-error" role="alert">
        <p>{block.errorMessage || fallbackError}</p>
        <button type="button" className="dash-ov-btn dash-ov-btn-secondary" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    );
  }
  return null;
}

export const DashboardKpiGrid: React.FC<DashboardKpiGridProps> = ({
  summary,
  loading,
  summaryError,
  onRetry,
  onNavigate,
}) => {
  if (!summary && loading) {
    return (
      <section className="dash-ov-kpi-groups" aria-label="Đang tải chỉ số tổng quan" aria-busy="true">
        <div className="dash-ov-skeleton-group" />
        <div className="dash-ov-skeleton-group" />
        <div className="dash-ov-skeleton-group" />
      </section>
    );
  }

  if (!summary && summaryError) {
    return (
      <section className="dash-ov-section" aria-label="Lỗi tải chỉ số tổng quan">
        <div className="dash-ov-block-notice is-error" role="alert">
          <p>{summaryError}</p>
          <button type="button" className="dash-ov-btn dash-ov-btn-secondary" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      </section>
    );
  }

  if (!summary) return null;

  const { roomStatusBlock, debtBlock, financeBlock, appliedFilter, drilldownHints } = summary;
  const roomBlockError = renderBlockState(roomStatusBlock, dashboardMessages.kpiLoadError, onRetry);
  const debtBlockError = renderBlockState(debtBlock, dashboardMessages.kpiLoadError, onRetry);
  const financeBlockError = renderBlockState(financeBlock, dashboardMessages.kpiLoadError, onRetry);

  return (
    <div className="dash-ov-kpi-groups">
      {summaryError && (
        <div className="dash-ov-block-notice is-error" role="alert">
          <p>{summaryError}</p>
          <button type="button" className="dash-ov-btn dash-ov-btn-secondary" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      )}

      {/* Nhóm 1: Tình trạng phòng tại ngày kết thúc lọc */}
      <section className="dash-ov-section" aria-labelledby="dash-kpi-rooms-title">
        <div className="dash-ov-section-head">
          <h2 id="dash-kpi-rooms-title">Tình trạng phòng</h2>
          <span className="dash-ov-scope-tag">
            Tại mốc {formatVnDate(roomStatusBlock.data?.asOfDate ?? appliedFilter.toDate)}
          </span>
        </div>

        {roomBlockError ?? (
          <>
            <div className="dash-ov-kpi-strip cols-5">
              <div className="dash-ov-kpi-tile">
                <span className="dash-ov-kpi-label">Tổng phòng hoạt động</span>
                <strong className="dash-ov-kpi-num">{roomStatusBlock.data!.totalActiveRooms}</strong>
                <span className="dash-ov-kpi-sub">
                  {roomStatusBlock.empty ? 'Chưa có phòng trong phạm vi' : 'Trong phạm vi quản lý'}
                </span>
              </div>

              <div className="dash-ov-kpi-tile">
                <span className="dash-ov-kpi-label">Đang thuê</span>
                <strong className="dash-ov-kpi-num is-success">{roomStatusBlock.data!.occupiedRooms}</strong>
                <span className="dash-ov-kpi-sub">Hợp đồng đang hiệu lực</span>
              </div>

              <button
                type="button"
                className="dash-ov-kpi-tile is-interactive"
                onClick={() => onNavigate(buildVacantRoomsUrl(drilldownHints))}
              >
                <span className="dash-ov-kpi-label">Phòng trống</span>
                <strong className="dash-ov-kpi-num">{roomStatusBlock.data!.vacantRooms}</strong>
                <span className="dash-ov-kpi-sub dash-ov-link-hint">Xem danh sách phòng trống →</span>
              </button>

              <div className="dash-ov-kpi-tile">
                <span className="dash-ov-kpi-label">Giữ chỗ / Bảo trì</span>
                <strong className="dash-ov-kpi-num">
                  {roomStatusBlock.data!.reservedRooms + roomStatusBlock.data!.maintenanceRooms}
                </strong>
                <span className="dash-ov-kpi-sub">
                  {roomStatusBlock.data!.reservedRooms} giữ chỗ · {roomStatusBlock.data!.maintenanceRooms} bảo trì
                </span>
              </div>

              <button
                type="button"
                className="dash-ov-kpi-tile is-interactive"
                onClick={() => onNavigate(buildExpiringRoomsUrl(drilldownHints))}
              >
                <span className="dash-ov-kpi-label">Phòng sắp trống (Dự kiến)</span>
                <strong className="dash-ov-kpi-num is-info">{roomStatusBlock.data!.expiringSoonRooms}</strong>
                <span className="dash-ov-kpi-sub dash-ov-link-hint">
                  Trong {roomStatusBlock.data!.expiryThresholdDays} ngày tới →
                </span>
              </button>
            </div>

            {roomStatusBlock.notes.length > 0 && (
              <ul className="dash-ov-notes">
                {roomStatusBlock.notes.map(note => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {/* Nhóm 2: Công nợ tại thời điểm xem */}
      <section className="dash-ov-section" aria-labelledby="dash-kpi-debt-title">
        <div className="dash-ov-section-head">
          <h2 id="dash-kpi-debt-title">Công nợ hiện tại</h2>
          <span className="dash-ov-scope-tag">
            Tại thời điểm xem ({formatVnDate(debtBlock.data?.asOfDate ?? appliedFilter.toDate)}) · Không phụ thuộc kỳ lọc
          </span>
        </div>

        {debtBlockError ?? (
          <>
            <div className="dash-ov-kpi-strip cols-2">
              <button
                type="button"
                className="dash-ov-kpi-tile is-interactive"
                onClick={() => onNavigate(buildInvoicesDebtUrl(drilldownHints, false))}
              >
                <span className="dash-ov-kpi-label">Hóa đơn còn nợ hiện tại</span>
                <strong className="dash-ov-kpi-num">{debtBlock.data!.unpaidInvoiceCount}</strong>
                <span className="dash-ov-kpi-sub">
                  {debtBlock.empty
                    ? 'Không có hóa đơn còn dư nợ'
                    : `Tổng dư nợ hiện tại: ${formatVnd(debtBlock.data!.totalCurrentDebt)}`}
                </span>
                <span className="dash-ov-kpi-sub dash-ov-link-hint">Xem danh sách hóa đơn →</span>
              </button>

              <button
                type="button"
                className="dash-ov-kpi-tile is-interactive"
                onClick={() => onNavigate(buildInvoicesDebtUrl(drilldownHints, true))}
              >
                <span className="dash-ov-kpi-label">Công nợ hiện tại / Quá hạn</span>
                <strong className={`dash-ov-kpi-num ${debtBlock.data!.totalOverdueDebt > 0 ? 'is-danger' : ''}`}>
                  {formatVnd(debtBlock.data!.totalOverdueDebt)}
                </strong>
                <span className="dash-ov-kpi-sub">
                  {debtBlock.data!.overdueInvoiceCount > 0
                    ? `${debtBlock.data!.overdueInvoiceCount} hóa đơn quá hạn cần nhắc thanh toán`
                    : 'Không có hóa đơn quá hạn'}
                </span>
                <span className="dash-ov-kpi-sub dash-ov-link-hint">Xem hóa đơn quá hạn →</span>
              </button>
            </div>

            {debtBlock.notes.length > 0 && (
              <ul className="dash-ov-notes">
                {debtBlock.notes.map(note => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {/* Nhóm 3: Tài chính trong kỳ lọc */}
      <section className="dash-ov-section" aria-labelledby="dash-kpi-finance-title">
        <div className="dash-ov-section-head">
          <h2 id="dash-kpi-finance-title">Tài chính trong kỳ</h2>
          <span className="dash-ov-scope-tag">
            Kỳ {formatVnDate(appliedFilter.fromDate)} – {formatVnDate(appliedFilter.toDate)}
          </span>
        </div>

        {financeBlockError ?? (
          <>
            <div className="dash-ov-kpi-strip cols-3">
              <button
                type="button"
                className="dash-ov-kpi-tile is-interactive"
                onClick={() => onNavigate(buildCashLedgerDrilldownUrl(drilldownHints, 'IN'))}
              >
                <span className="dash-ov-kpi-label">Thực thu trong kỳ</span>
                <strong className="dash-ov-kpi-num is-success">
                  {formatVnd(financeBlock.data!.actualIncome)}
                </strong>
                <span className="dash-ov-kpi-sub">
                  Tính vào lợi nhuận: {formatVnd(financeBlock.data!.profitIncome)}
                </span>
                <span className="dash-ov-kpi-sub dash-ov-link-hint">Mở Sổ quỹ (Thu) →</span>
              </button>

              <button
                type="button"
                className="dash-ov-kpi-tile is-interactive"
                onClick={() => onNavigate(buildCashLedgerDrilldownUrl(drilldownHints, 'OUT'))}
              >
                <span className="dash-ov-kpi-label">Thực chi trong kỳ</span>
                <strong className="dash-ov-kpi-num is-danger">
                  {formatVnd(financeBlock.data!.actualExpense)}
                </strong>
                <span className="dash-ov-kpi-sub">
                  Tính vào lợi nhuận: {formatVnd(financeBlock.data!.profitExpense)}
                </span>
                <span className="dash-ov-kpi-sub dash-ov-link-hint">Mở Sổ quỹ (Chi) →</span>
              </button>

              <div className="dash-ov-kpi-tile">
                <span className="dash-ov-kpi-label">Lợi nhuận trong kỳ</span>
                <strong
                  className={`dash-ov-kpi-num ${
                    financeBlock.data!.profit > 0
                      ? 'is-success'
                      : financeBlock.data!.profit < 0
                        ? 'is-danger'
                        : ''
                  }`}
                >
                  {formatVnd(financeBlock.data!.profit)}
                </strong>
                <span className="dash-ov-kpi-sub">
                  {financeBlock.empty
                    ? 'Chưa phát sinh giao dịch trong kỳ'
                    : 'Bằng Thu (tính LN) trừ Chi (tính LN)'}
                </span>
              </div>
            </div>

            {(financeBlock.data!.nonProfitIncome !== 0 || financeBlock.data!.nonProfitExpense !== 0) && (
              <div className="dash-ov-nonprofit-strip" data-testid="non-profit-breakdown">
                <span>
                  Dòng tiền không tính lợi nhuận — Thu: <strong>{formatVnd(financeBlock.data!.nonProfitIncome)}</strong>
                  {' · '}Chi: <strong>{formatVnd(financeBlock.data!.nonProfitExpense)}</strong>
                  {' '}(Cọc: {formatVnd(financeBlock.data!.nonProfitBreakdown.depositIn)} / {formatVnd(financeBlock.data!.nonProfitBreakdown.depositOut)},
                  {' '}Luân chuyển nội bộ: {formatVnd(financeBlock.data!.nonProfitBreakdown.internalTransferIn)} / {formatVnd(financeBlock.data!.nonProfitBreakdown.internalTransferOut)})
                </span>
              </div>
            )}

            {financeBlock.notes.length > 0 && (
              <ul className="dash-ov-notes">
                {financeBlock.notes.map(note => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
};
