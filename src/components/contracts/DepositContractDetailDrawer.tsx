import { formatDateDisplay } from '../../utils/customerValidation';
import { customerUrl } from '../../utils/customerNavigation';
import React from 'react';
import type { DepositContract, DepositStatus } from '../../types/depositContract';

const timestampOptions: Intl.DateTimeFormatOptions = {
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
};

interface DepositContractDetailDrawerProps {
  contract: DepositContract | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (contract: DepositContract) => void;
  onCancel?: (contract: DepositContract) => void;
  onConvert?: (contract: DepositContract) => void;
  onExport?: (contract: DepositContract) => void;
  balance?: { received: number; refunded: number };
  onRecordDepositCash?: (contract: DepositContract, mode: 'DEPOSIT_RECEIPT' | 'CANCELLED_DEPOSIT_REFUND') => void;
}

const renderStatusBadge = (status: DepositStatus) => {
  switch (status) {
    case 'RESERVED':
      return <span className="badge-status-reserved">Đang giữ chỗ</span>;
    case 'DRAFT':
      return <span className="badge-status-draft">Nháp</span>;
    case 'CONVERTED':
      return <span className="badge-status-converted">Đã chuyển thuê</span>;
    case 'CANCELLED':
      return <span className="badge-status-cancelled">Đã hủy</span>;
    default:
      return <span>{status}</span>;
  }
};

export const DepositContractDetailDrawer: React.FC<DepositContractDetailDrawerProps> = ({
  contract,
  isOpen,
  onClose,
  onEdit,
  onCancel,
  onConvert,
  onExport,
  balance,
  onRecordDepositCash,
}) => {
  if (!isOpen || !contract) return null;

  const signed = contract.partySnapshot;
  const nameChanged = (signed?.customerName || '') !== (contract.customerName || '');
  const phoneChanged = (signed?.phone || '') !== (contract.customerPhone || '');
  const held = balance ? balance.received - balance.refunded : 0;
  const canEdit = contract.status === 'DRAFT' || contract.status === 'RESERVED';

  return (
    <div className="contract-drawer-backdrop" onClick={onClose}>
      <div className="contract-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="contract-drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>Chi tiết hợp đồng đặt cọc</h2>
            <div style={{ marginTop: '4px', fontSize: '13px', color: 'var(--color-muted)' }}>
              Mã: <strong style={{ color: 'var(--color-accent-primary)' }}>{contract.contractNumber}</strong>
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
                title="Xuất hợp đồng đặt cọc"
              >
                Xuất hợp đồng cọc
              </button>
            )}
            <button type="button" className="contract-modal-close deposit-close" onClick={onClose} aria-label="Đóng">
              Đóng
            </button>
          </div>
        </div>

        <div className="contract-drawer-body">
          {/* Trạng thái hợp đồng */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--color-paper-2)', borderRadius: '6px', border: '1px solid var(--color-rule)' }}>
            <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>Trạng thái hiện tại:</span>
            {renderStatusBadge(contract.status)}
          </div>

          {/* Khối thông tin hủy cọc nếu hợp đồng CANCELLED */}
          {contract.status === 'CANCELLED' && (
            <div className="drawer-section" style={{ background: 'var(--color-error-wash)', border: '1px solid var(--color-error-ring)', borderRadius: '6px', padding: '12px 14px' }}>
              <h3 style={{ color: 'var(--color-error)', marginBottom: '8px' }}>Thông tin hủy đặt cọc</h3>
              <div className="info-grid">
                <span className="info-label" style={{ color: 'var(--color-error)' }}>Thời điểm hủy:</span>
                <span className="info-value" style={{ fontWeight: 600 }}>
                  {contract.cancelledAt ? new Date(contract.cancelledAt).toLocaleString('vi-VN', timestampOptions) : 'Không rõ'}
                </span>

                <span className="info-label" style={{ color: 'var(--color-error)' }}>Lý do hủy:</span>
                <span className="info-value" style={{ color: 'var(--color-error)' }}>
                  {contract.cancelReason || 'Không có lý do'}
                </span>
              </div>
            </div>
          )}

          {/* Khối thông tin nếu hợp đồng CONVERTED sang HĐ thuê */}
          {contract.status === 'CONVERTED' && (
            <div className="drawer-section" style={{ background: 'var(--color-accent-wash)', border: '1px solid var(--color-rule)', borderRadius: '6px', padding: '12px 14px' }}>
              <h3 style={{ color: 'var(--color-accent-primary)', marginBottom: '8px' }}>Đã chuyển thành Hợp đồng thuê</h3>
              <div className="info-grid">
                <span className="info-label" style={{ color: 'var(--color-accent-primary)' }}>Trạng thái:</span>
                <span className="info-value" style={{ fontWeight: 600, color: 'var(--color-accent-primary)' }}>
                  Đã hoàn tất chuyển đổi
                </span>

                {contract.convertedToRentalNumber && (
                  <>
                    <span className="info-label" style={{ color: 'var(--color-accent-primary)' }}>Mã HĐ thuê:</span>
                    <span className="info-value" style={{ fontWeight: 600, color: 'var(--color-ink)' }}>
                      {contract.convertedToRentalNumber}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Thông tin phòng đặt cọc */}
          <div className="drawer-section">
            <h3>Phòng đặt cọc</h3>
            <div className="info-grid">
              <span className="info-label">Mã phòng:</span>
              <span className="info-value">{contract.roomCode}</span>

              <span className="info-label">Tên phòng:</span>
              <span className="info-value">{contract.roomName}</span>

              <span className="info-label">Tòa nhà:</span>
              <span className="info-value">{contract.buildingName}</span>

              <span className="info-label">Cấp tầng:</span>
              <span className="info-value">Tầng {contract.floorLevel}</span>
            </div>
          </div>

          {/* Thông tin khách thuê đại diện */}
          <div className="drawer-section">
            <h3>Khách thuê đại diện</h3>
            {signed ? <>
              <p className="deposit-party-caption">Thông tin ghi trên hợp đồng</p>
              <div className="info-grid">
                <span className="info-label">Họ và tên:</span>
                <span className="info-value">{signed.customerName || 'Chưa ghi nhận'}</span>
                <span className="info-label">Số điện thoại:</span>
                <span className="info-value">{signed.phone || 'Chưa ghi nhận'}</span>
                <span className="info-label">Số định danh:</span>
                <span className="info-value">{signed.identityNo || 'Chưa ghi nhận'}</span>
                {signed.customerAddress && <>
                  <span className="info-label">Địa chỉ:</span>
                  <span className="info-value">{signed.customerAddress}</span>
                </>}
              </div>
            </> : <p role="alert">Hợp đồng này thiếu thông tin các bên tại thời điểm lập. Hãy đối chiếu bản đã ký.</p>}
            {(!signed || nameChanged || phoneChanged) && (
              <div className="deposit-party-current">
                <strong>{signed ? 'Thông tin khách thuê đã thay đổi' : 'Hồ sơ khách thuê hiện tại'}</strong>
                {(!signed || nameChanged) && <span>Họ tên hiện tại: {contract.customerName || 'Chưa cập nhật'}</span>}
                <span>SĐT hiện tại: {contract.customerPhone || 'Chưa cập nhật'}</span>
                {contract.customerId && <a href={customerUrl({ q: '', page: 0, size: 20 }, { customerId: contract.customerId })}>
                  Xem hồ sơ khách thuê
                </a>}
              </div>
            )}
          </div>

          {/* Điều khoản & Tài chính */}
          <div className="drawer-section">
            <h3>Điều khoản đặt cọc</h3>
            <div className="info-grid">
              <span className="info-label">Tiền cọc yêu cầu:</span>
              <span className="info-value" style={{ color: 'var(--color-accent-primary)', fontSize: '15px', fontWeight: 600 }}>
                {contract.amountRequired.toLocaleString('vi-VN')} VNĐ
              </span>

              <span className="info-label">Ngày đặt cọc:</span>
              <span className="info-value">{formatDateDisplay(contract.reservedFrom)}</span>

              <span className="info-label">Ngày dự kiến nhận:</span>
              <span className="info-value">{formatDateDisplay(contract.moveInDate)}</span>

              <span className="info-label">Ghi chú:</span>
              <span className="info-value">{contract.note || 'Không có ghi chú'}</span>
            </div>
          </div>

          {/* Thông tin bên cho thuê (Party Snapshot) */}
          {contract.partySnapshot?.hostName && (
            <div className="drawer-section">
              <h3>Bên cho thuê</h3>
              <div className="info-grid">
                <span className="info-label">Tên đơn vị:</span>
                <span className="info-value">{contract.partySnapshot.hostName}</span>

                <span className="info-label">Địa chỉ kinh doanh:</span>
                <span className="info-value">{contract.partySnapshot.hostAddress || 'Chưa cập nhật'}</span>
              </div>
            </div>
          )}

          {/* Thông tin thời gian hệ thống */}
          <div style={{ fontSize: '12px', color: 'var(--color-muted)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div>Thời điểm tạo: {new Date(contract.createdAt).toLocaleString('vi-VN', timestampOptions)}</div>
            {contract.updatedAt && <div>Cập nhật lần cuối: {new Date(contract.updatedAt).toLocaleString('vi-VN', timestampOptions)}</div>}
          </div>
        </div>

        <div className="contract-drawer-footer">
          <button type="button" className="contract-action-btn" onClick={onClose}>
            Đóng
          </button>
          {onExport && (
            <button
              type="button"
              className="contract-action-btn"
              style={{ color: '#0284c7', borderColor: '#bae6fd', background: '#f0f9ff', fontWeight: 600 }}
              onClick={() => onExport(contract)}
            >
              Xuất hợp đồng cọc
            </button>
          )}
          {canEdit && held < contract.amountRequired && onRecordDepositCash && (
            <button
              type="button"
              className="contract-action-btn"
              onClick={() => {
                onClose();
                onRecordDepositCash(contract, 'DEPOSIT_RECEIPT');
              }}
            >
              Thu tiền cọc
            </button>
          )}
          {contract.status === 'CANCELLED' && (!balance || held > 0) && onRecordDepositCash && (
            <button
              type="button"
              className="contract-action-btn"
              onClick={() => {
                onClose();
                onRecordDepositCash(contract, 'CANCELLED_DEPOSIT_REFUND');
              }}
            >
              Hoàn tiền cọc
            </button>
          )}
          {canEdit && onCancel && (
            <button
              type="button"
              className="contract-action-btn"
              style={{ color: 'var(--color-error)', borderColor: 'var(--color-error-ring)' }}
              onClick={() => {
                onClose();
                onCancel(contract);
              }}
            >
              Hủy đặt cọc
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className="contract-action-btn btn-primary"
              onClick={() => {
                onClose();
                onEdit(contract);
              }}
            >
              Chỉnh sửa hợp đồng
            </button>
          )}
          {contract.status === 'RESERVED' && onConvert && (
            <button
              type="button"
              className="contract-action-btn"
              style={{ color: 'var(--color-white)', background: 'var(--color-accent-primary)', borderColor: 'var(--color-accent-primary)', fontWeight: 600 }}
              onClick={() => {
                onClose();
                onConvert(contract);
              }}
            >
              Chuyển thành HĐ thuê
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

