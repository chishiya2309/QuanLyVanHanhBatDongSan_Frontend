import React, { useEffect, useId, useRef, useState } from 'react';
import type { RentalContract, RentalStatus, TerminationRecord } from '../../types/rentalContract';
import { rentalContractApi } from '../../services/rentalContractApi';
import { formatDateDisplay } from '../../utils/customerValidation';
import './contracts.css';
import './depositGrid.css';

interface RentalContractDetailDrawerProps {
  contract: RentalContract | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (contract: RentalContract) => void;
  onExtend?: (contract: RentalContract) => void;
  onTransfer?: (contract: RentalContract) => void;
  onTerminate?: (contract: RentalContract) => void;
  onHandover?: (contract: RentalContract) => void;
  onMoveOutHandover?: (contract: RentalContract) => void;
  onExport?: (contract: RentalContract) => void;
  balance?: { received: number; refunded: number };
  today?: string;
  onRecordDepositCash?: (
    contract: RentalContract,
    mode: 'RENTAL_RECEIPT' | 'SETTLEMENT_REFUND',
    settlementId?: string,
    refundDue?: number,
  ) => void;
}

const renderStatusBadge = (status: RentalStatus) => {
  switch (status) {
    case 'ACTIVE':
      return <span className="badge-status-active">Đang hiệu lực</span>;
    case 'DRAFT':
      return <span className="badge-status-draft">Nháp</span>;
    case 'TERMINATED':
      return <span className="badge-status-terminated">Đã thanh lý</span>;
    default:
      return <span>{status}</span>;
  }
};

const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

export const RentalContractDetailDrawer: React.FC<RentalContractDetailDrawerProps> = ({
  contract,
  isOpen,
  onClose,
  onEdit,
  onExtend,
  onTransfer,
  onTerminate,
  onHandover,
  onMoveOutHandover,
  onExport,
  balance,
  today,
  onRecordDepositCash,
}) => {
  const [terminationRecord, setTerminationRecord] = useState<TerminationRecord | null>(null);
  const [loadingTermination, setLoadingTermination] = useState(false);
  const moreMenuId = useId();
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    if (contract?.status === 'TERMINATED' && contract?.id) {
      void Promise.resolve().then(() => {
        if (active) setLoadingTermination(true);
      });
      rentalContractApi
        .getTerminationRecord(contract.id)
        .then((res) => { if (active) setTerminationRecord(res); })
        .catch(() => { if (active) setTerminationRecord(null); })
        .finally(() => { if (active) setLoadingTermination(false); });
    } else {
      void Promise.resolve().then(() => {
        if (active) setTerminationRecord(null);
      });
    }
    return () => { active = false; };
  }, [contract?.id, contract?.status]);

  if (!isOpen || !contract) return null;

  const canEdit = contract.status === 'ACTIVE' || contract.status === 'DRAFT';
  const isActive = contract.status === 'ACTIVE';
  const isOverdue = Boolean(isActive && today && contract.endDate && contract.endDate < today);
  const held = balance ? balance.received - balance.refunded : 0;
  const remainingDeposit = balance ? Math.max(0, (contract.depositRequired ?? 0) - held) : 0;

  const hasMoreActions = isActive && Boolean(
    onHandover || onMoveOutHandover || onTransfer || onExtend || onTerminate || (onRecordDepositCash && contract.depositRequired > 0)
  );

  const openMoreMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const el = moreMenuRef.current;
    if (!el) return;
    Object.assign(el.style, {
      left: `${Math.max(8, rect.right - 220)}px`,
      top: `${rect.top - 6}px`,
      maxHeight: `${Math.max(120, rect.top - 16)}px`,
      transform: 'translateY(-100%)',
    });
  };

  return (
    <div className="contract-drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="contract-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="contract-drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>Chi tiết hợp đồng thuê</h2>
            <div style={{ marginTop: '4px', fontSize: '13px', color: 'var(--color-muted)' }}>
              Mã: <strong style={{ color: 'var(--color-accent-primary, #b91c1c)' }}>{contract.contractNumber}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {onExport && (
              <button
                type="button"
                className="contract-action-btn"
                style={{
                  color: '#0284c7',
                  borderColor: '#38bdf8',
                  background: '#f0f9ff',
                  fontWeight: 600,
                  fontSize: '13px',
                  padding: '6px 12px',
                }}
                onClick={() => onExport(contract)}
                title="Xuất hợp đồng thuê"
              >
                Xuất hợp đồng
              </button>
            )}
            <button type="button" className="contract-modal-close deposit-close" onClick={onClose} aria-label="Đóng">
              Đóng
            </button>
          </div>
        </div>

        <div className="contract-drawer-body">
          {/* Trạng thái hợp đồng */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              background: 'var(--color-paper-2, #f9fafb)',
              borderRadius: '6px',
              border: '1px solid var(--color-rule, #e5e7eb)',
            }}
          >
            <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>Trạng thái hiện tại:</span>
            {renderStatusBadge(contract.status)}
          </div>

          {isOverdue && (
            <div
              className="drawer-section"
              style={{
                background: 'var(--color-error-wash, #fef2f2)',
                border: '1px solid var(--color-error-ring, #fecaca)',
                borderRadius: '6px',
                padding: '10px 14px',
                fontSize: '13px',
                color: 'var(--color-error, #b91c1c)',
              }}
            >
              Hợp đồng đã quá ngày kết thúc (<strong>{formatDateDisplay(contract.endDate)}</strong>). Vui lòng gia hạn hoặc thực hiện thanh lý.
            </div>
          )}

          {Number(contract.outstandingDebt ?? 0) > 0 && (
            <div
              className="drawer-section"
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '6px',
                padding: '10px 14px',
                fontSize: '13px',
                color: '#92400e',
              }}
            >
              Công nợ hóa đơn chưa thanh toán:{' '}
              <strong>{formatVnd(Number(contract.outstandingDebt))}</strong>
              {contract.unpaidInvoices && contract.unpaidInvoices.length > 0
                ? ` (${contract.unpaidInvoices.length} hóa đơn chưa thu đủ)`
                : ''}
              {isActive
                ? '. Số tiền này sẽ được tự động tổng hợp khi thanh lý hợp đồng.'
                : '. Hóa đơn và công nợ được bảo lưu nguyên vẹn để tiếp tục tra cứu và thu hồi.'}
            </div>
          )}

          {/* Banner chuyển từ HĐ cọc */}
          {contract.convertedFromDepositNumber && (
            <div
              className="drawer-section"
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '6px',
                padding: '12px 14px',
              }}
            >
              <h3 style={{ color: '#1d4ed8', margin: '0 0 6px', fontSize: '13px', fontWeight: 600 }}>
                Chuyển đổi từ hợp đồng đặt cọc
              </h3>
              <div style={{ fontSize: '13px', color: '#1e40af' }}>
                Mã hợp đồng đặt cọc gốc: <strong>{contract.convertedFromDepositNumber}</strong>
              </div>
            </div>
          )}

          {/* Điều khoản hợp đồng */}
          <div className="drawer-section">
            <h3>Điều khoản hợp đồng</h3>
            <div className="info-grid">
              <span className="info-label">Ngày bắt đầu:</span>
              <span className="info-value">{formatDateDisplay(contract.startDate)}</span>

              <span className="info-label">Ngày kết thúc:</span>
              <span className="info-value">{formatDateDisplay(contract.endDate)}</span>

              <span className="info-label">Tiền cọc cam kết:</span>
              <span className="info-value" style={{ fontWeight: 600, color: 'var(--color-accent-primary, #b91c1c)' }}>
                {formatVnd(Number(contract.depositRequired ?? 0))}
              </span>

              <span className="info-label">Chu kỳ thanh toán:</span>
              <span className="info-value">{contract.cycleMonths} tháng / lần</span>

              <span className="info-label">Ngày chốt hóa đơn:</span>
              <span className="info-value">Ngày {contract.billingAnchor} hàng tháng</span>

              {contract.contactInfo && (
                <>
                  <span className="info-label">Thông tin liên hệ:</span>
                  <span className="info-value">{contract.contactInfo}</span>
                </>
              )}

              {contract.note && (
                <>
                  <span className="info-label">Ghi chú:</span>
                  <span className="info-value" style={{ whiteSpace: 'pre-wrap' }}>{contract.note}</span>
                </>
              )}
            </div>
          </div>

          {/* Tình trạng thu tiền cọc */}
          {balance && (contract.depositRequired ?? 0) > 0 && (
            <div className="drawer-section">
              <h3>Tình trạng tiền cọc</h3>
              <div className="info-grid">
                <span className="info-label">Đã thu vào sổ:</span>
                <span className="info-value" style={{ fontWeight: 600, color: '#047857' }}>
                  {formatVnd(balance.received)}
                </span>

                {balance.refunded > 0 && (
                  <>
                    <span className="info-label">Đã hoàn trả:</span>
                    <span className="info-value">{formatVnd(balance.refunded)}</span>
                  </>
                )}

                <span className="info-label">Còn thiếu:</span>
                <span
                  className="info-value"
                  style={{ fontWeight: 600, color: remainingDeposit > 0 ? '#b45309' : '#047857' }}
                >
                  {remainingDeposit > 0 ? formatVnd(remainingDeposit) : 'Đã thu đủ'}
                </span>
              </div>
            </div>
          )}

          {/* Khách thuê */}
          <div className="drawer-section">
            <h3>Khách thuê đại diện</h3>
            <div className="info-grid">
              <span className="info-label">Họ và tên:</span>
              <span className="info-value" style={{ fontWeight: 600 }}>
                {contract.partySnapshot?.customerName || contract.customerName}
              </span>

              <span className="info-label">Số điện thoại:</span>
              <span className="info-value">
                {contract.partySnapshot?.phone || contract.customerPhone || 'Chưa cập nhật'}
              </span>

              <span className="info-label">CCCD / CMND:</span>
              <span className="info-value">
                {contract.partySnapshot?.identityNo || 'Chưa cập nhật'}
              </span>
            </div>
          </div>

          {/* Phòng & Danh sách lượt ở */}
          <div className="drawer-section">
            <h3>Phòng &amp; Lịch sử lượt ở</h3>
            <div style={{ marginBottom: '12px', fontSize: '13px' }}>
              <span style={{ color: 'var(--color-muted)' }}>Phòng hiện tại: </span>
              <strong style={{ color: 'var(--color-accent-primary, #b91c1c)', fontSize: '14px' }}>
                {contract.currentRoomCode || contract.roomCode || 'Chưa xếp phòng'}
                {(contract.currentRoomName || contract.roomName) ? ` - ${contract.currentRoomName || contract.roomName}` : ''}
              </strong>
              {contract.currentRent && contract.currentRent > 0 && (
                <span style={{ marginLeft: '8px', color: '#047857', fontWeight: 600 }}>
                  ({formatVnd(Number(contract.currentRent))}/tháng)
                </span>
              )}
            </div>

            {contract.tenancies && contract.tenancies.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>
                      <th style={{ padding: '6px 8px' }}>Mã phòng</th>
                      <th style={{ padding: '6px 8px' }}>Tên phòng</th>
                      <th style={{ padding: '6px 8px' }}>Giá thuê</th>
                      <th style={{ padding: '6px 8px' }}>Từ ngày</th>
                      <th style={{ padding: '6px 8px' }}>Đến ngày</th>
                      <th style={{ padding: '6px 8px' }}>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contract.tenancies.map((t, idx) => {
                      const isCurrent = t.toDate === contract.endDate || !t.toDate;
                      const hasHandoverDetails =
                        t.startElectricityIndex !== undefined ||
                        t.startWaterIndex !== undefined ||
                        t.endElectricityIndex !== undefined ||
                        t.endWaterIndex !== undefined ||
                        t.handoverNote;

                      return (
                        <React.Fragment key={t.id || idx}>
                          <tr
                            style={{
                              borderBottom: hasHandoverDetails ? 'none' : '1px solid #e2e8f0',
                              background: isCurrent ? '#f0fdf4' : 'transparent',
                            }}
                          >
                            <td style={{ padding: '6px 8px', fontWeight: 600, whiteSpace: 'nowrap' }}>{t.roomCode}</td>
                            <td style={{ padding: '6px 8px' }}>
                              {t.roomName}
                              {t.buildingName ? ` (${t.buildingName})` : ''}
                            </td>
                            <td style={{ padding: '6px 8px', fontWeight: 500, color: '#047857', whiteSpace: 'nowrap' }}>
                              {formatVnd(Number(t.rent))}
                            </td>
                            <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatDateDisplay(t.fromDate)}</td>
                            <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>
                              {t.toDate ? formatDateDisplay(t.toDate) : 'Hiện tại'}
                            </td>
                            <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>
                              {isCurrent ? (
                                <span style={{ color: '#059669', fontWeight: 600 }}>Đang ở</span>
                              ) : (
                                <span style={{ color: '#64748b' }}>Đã chuyển/kết thúc</span>
                              )}
                            </td>
                          </tr>
                          {hasHandoverDetails && (
                            <tr
                              style={{
                                background: isCurrent ? '#fafffa' : '#f8fafc',
                                borderBottom: '1px solid #e2e8f0',
                              }}
                            >
                              <td colSpan={6} style={{ padding: '3px 8px 7px', fontSize: '11px', color: '#475569' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                                  {(t.startElectricityIndex !== undefined || t.startWaterIndex !== undefined) && (
                                    <span>
                                      <strong style={{ color: '#047857' }}>Nhận phòng:</strong> Điện: {t.startElectricityIndex ?? '---'} kWh | Nước: {t.startWaterIndex ?? '---'} m³
                                    </span>
                                  )}
                                  {(t.endElectricityIndex !== undefined || t.endWaterIndex !== undefined) && (
                                    <span>
                                      <strong style={{ color: '#b91c1c' }}>Trả phòng:</strong> Điện: {t.endElectricityIndex ?? '---'} kWh | Nước: {t.endWaterIndex ?? '---'} m³
                                    </span>
                                  )}
                                  {t.handoverNote && (
                                    <span>
                                      <strong style={{ color: '#334155' }}>Ghi chú:</strong> {t.handoverNote}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-muted)' }}>Chưa có lượt ở nào.</p>
            )}
          </div>

          {/* Phụ lục gia hạn hợp đồng */}
          <div className="drawer-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <h3 style={{ margin: 0 }}>Lịch sử phụ lục gia hạn</h3>
              {contract.amendments && contract.amendments.length > 0 && (
                <span style={{ fontSize: '12px', background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>
                  {contract.amendments.length} lần gia hạn
                </span>
              )}
            </div>

            {contract.amendments && contract.amendments.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {contract.amendments.map((am, idx) => (
                  <div
                    key={am.id || idx}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '6px',
                      padding: '10px 12px',
                      background: '#f8fafc',
                      fontSize: '12.5px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600, color: '#1e293b' }}>
                        {formatDateDisplay(am.oldEndDate)} <span style={{ color: '#059669' }}>→</span>{' '}
                        <strong style={{ color: '#047857' }}>{formatDateDisplay(am.newEndDate)}</strong>
                      </span>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>
                        {am.recordedAt ? new Date(am.recordedAt).toLocaleString('vi-VN') : ''}
                      </span>
                    </div>
                    <div style={{ color: '#475569', marginTop: '2px' }}>
                      <span style={{ color: '#64748b' }}>Lý do: </span>
                      {am.reason}
                    </div>
                    {am.createdByName && (
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                        Người thực hiện: {am.createdByName}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-muted)' }}>
                Chưa có phụ lục gia hạn nào.
              </p>
            )}
          </div>

          {/* Bên cho thuê */}
          {contract.partySnapshot?.hostName && (
            <div className="drawer-section">
              <h3>Bên cho thuê</h3>
              <div className="info-grid">
                <span className="info-label">Đại diện:</span>
                <span className="info-value">{contract.partySnapshot.hostName}</span>

                <span className="info-label">Địa chỉ:</span>
                <span className="info-value">{contract.partySnapshot.hostAddress || 'Chưa cập nhật'}</span>
              </div>
            </div>
          )}

          {/* Thông tin thanh lý & Quyết toán tài chính */}
          {contract.status === 'TERMINATED' && (
            <div className="drawer-section" style={{ border: '1px solid #fecaca', background: '#fef2f2', borderRadius: '8px', padding: '14px' }}>
              <h3 style={{ color: '#991b1b', margin: '0 0 10px 0' }}>
                Biên bản thanh lý &amp; Quyết toán tài chính
              </h3>
              {loadingTermination ? (
                <p style={{ margin: 0, fontSize: '13px', color: '#7f1d1d' }}>Đang tải thông tin biên bản thanh lý...</p>
              ) : terminationRecord ? (
                <div className="info-grid">
                  <span className="info-label" style={{ color: '#991b1b' }}>Ngày kết thúc:</span>
                  <span className="info-value" style={{ fontWeight: 600 }}>{formatDateDisplay(terminationRecord.endedAt)}</span>

                  <span className="info-label" style={{ color: '#991b1b' }}>Lý do thanh lý:</span>
                  <span className="info-value">{terminationRecord.reason}</span>

                  <span className="info-label" style={{ color: '#991b1b' }}>Tiền cọc giữ:</span>
                  <span className="info-value">{formatVnd(terminationRecord.depositHeld)}</span>

                  <span className="info-label" style={{ color: '#991b1b' }}>Nợ tồn đọng:</span>
                  <span className="info-value" style={{ color: '#b45309' }}>
                    {formatVnd(terminationRecord.debtRemaining)}
                  </span>

                  <span className="info-label" style={{ color: '#991b1b' }}>Khấu trừ bồi thường:</span>
                  <span className="info-value" style={{ color: '#b45309' }}>
                    {formatVnd(terminationRecord.deductionAmount)}
                    {terminationRecord.deductionReason ? ` (${terminationRecord.deductionReason})` : ''}
                  </span>

                  <span className="info-label" style={{ color: '#991b1b', fontWeight: 700 }}>
                    {terminationRecord.refundDue > 0 ? 'Hoàn lại khách:' : terminationRecord.refundDue < 0 ? 'Khách nộp bù:' : 'Tất toán:'}
                  </span>
                  <span className="info-value" style={{ fontWeight: 700, color: terminationRecord.refundDue > 0 ? '#15803d' : terminationRecord.refundDue < 0 ? '#b91c1c' : '#374151' }}>
                    {formatVnd(Math.abs(terminationRecord.refundDue))}
                  </span>

                  <span className="info-label" style={{ color: '#991b1b' }}>Người lập:</span>
                  <span className="info-value">{terminationRecord.createdByName || 'Hệ thống'}</span>

                  <span className="info-label" style={{ color: '#991b1b' }}>Thời điểm ghi nhận:</span>
                  <span className="info-value">{new Date(terminationRecord.recordedAt).toLocaleString('vi-VN')}</span>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '13px', color: '#991b1b' }}>
                  Không tìm thấy chi tiết biên bản thanh lý.
                </p>
              )}
            </div>
          )}

          {/* Thông tin hệ thống */}
          <div className="drawer-section">
            <h3>Thông tin lưu trữ</h3>
            <div className="info-grid">
              <span className="info-label">Thời điểm tạo:</span>
              <span className="info-value">
                {contract.createdAt ? new Date(contract.createdAt).toLocaleString('vi-VN') : 'Không rõ'}
              </span>

              <span className="info-label">Cập nhật lần cuối:</span>
              <span className="info-value">
                {contract.updatedAt ? new Date(contract.updatedAt).toLocaleString('vi-VN') : 'Không rõ'}
              </span>
            </div>
          </div>
        </div>

        {/* Single-row Drawer footer */}
        <div className="contract-drawer-footer" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <button
            type="button"
            className="contract-action-btn btn-secondary"
            onClick={onClose}
          >
            Đóng
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {contract.status === 'TERMINATED' && terminationRecord && terminationRecord.refundDue > 0 && onRecordDepositCash && (
              <button
                type="button"
                className="contract-action-btn"
                onClick={() => onRecordDepositCash(contract, 'SETTLEMENT_REFUND', terminationRecord.id, terminationRecord.refundDue)}
              >
                Hoàn tiền cọc
              </button>
            )}

            {hasMoreActions && (
              <>
                <button
                  type="button"
                  className="contract-action-btn"
                  popoverTarget={moreMenuId}
                  onClick={openMoreMenu}
                >
                  Thao tác khác
                </button>
                <div
                  id={moreMenuId}
                  ref={moreMenuRef}
                  popover="auto"
                  className="dg-menu"
                  onClick={() => moreMenuRef.current?.hidePopover?.()}
                >
                  <strong>Thao tác hợp đồng</strong>
                  {onHandover && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onHandover(contract);
                      }}
                    >
                      Bàn giao nhận phòng
                    </button>
                  )}
                  {onMoveOutHandover && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onMoveOutHandover(contract);
                      }}
                    >
                      Bàn giao trả phòng
                    </button>
                  )}
                  {onRecordDepositCash && contract.depositRequired > 0 && (
                    <button
                      type="button"
                      onClick={() => onRecordDepositCash(contract, 'RENTAL_RECEIPT')}
                    >
                      Thu tiền cọc
                    </button>
                  )}
                  {onTransfer && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTransfer(contract);
                      }}
                    >
                      Chuyển phòng
                    </button>
                  )}
                  {onExtend && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onExtend(contract);
                      }}
                    >
                      Gia hạn hợp đồng
                    </button>
                  )}
                  {onTerminate && (
                    <button
                      type="button"
                      className="dg-late"
                      onClick={() => {
                        onClose();
                        onTerminate(contract);
                      }}
                    >
                      Thanh lý hợp đồng
                    </button>
                  )}
                </div>
              </>
            )}

            {canEdit && (
              <button
                type="button"
                className="contract-action-btn btn-primary"
                onClick={() => onEdit(contract)}
              >
                Chỉnh sửa hợp đồng
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
