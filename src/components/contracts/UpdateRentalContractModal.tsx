import React, { useState, useEffect } from 'react';
import type { RentalContract } from '../../types/rentalContract';
import {
  rentalContractApi,
  RentalContractApiError,
} from '../../services/rentalContractApi';
import { formatDateDisplay } from '../../utils/customerValidation';
import { VndMoneyInput } from './VndMoneyInput';
import './contracts.css';

interface UpdateRentalContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedContract: RentalContract) => void;
  contract: RentalContract | null;
  onSessionExpired?: () => void;
}

export const UpdateRentalContractModal: React.FC<UpdateRentalContractModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  contract,
  onSessionExpired,
}) => {
  const [depositDigits, setDepositDigits] = useState('');
  const [cycleMonths, setCycleMonths] = useState<number>(1);
  const [billingAnchor, setBillingAnchor] = useState<number>(1);
  const [contactInfo, setContactInfo] = useState('');
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const depositRequired = depositDigits === '' || depositDigits === '-' ? '' : Number(depositDigits);
  const isBillingCycleLocked = Boolean(contract?.billingCycleLocked);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (!isOpen || !contract) {
        setErrorMessage(null);
        return;
      }

      setDepositDigits(String(Math.round(contract.depositRequired ?? 0)));
      setCycleMonths(contract.cycleMonths || 1);
      setBillingAnchor(contract.billingAnchor || 1);
      setContactInfo(contract.contactInfo ?? '');
      setNote(contract.note ?? '');
    });
    return () => { active = false; };
  }, [isOpen, contract]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contract) return;
    setErrorMessage(null);

    if (depositRequired === '' || Number(depositRequired) < 0) {
      setErrorMessage('Tiền cọc cam kết không được âm');
      return;
    }
    if (cycleMonths < 1) {
      setErrorMessage('Chu kỳ thanh toán phải từ 1 tháng trở lên');
      return;
    }
    if (billingAnchor < 1 || billingAnchor > 31) {
      setErrorMessage('Ngày chốt hóa đơn phải từ ngày 1 đến 31');
      return;
    }

    try {
      setSubmitting(true);
      const response = await rentalContractApi.updateActiveRentalContract(contract.id, {
        depositRequired: Number(depositRequired),
        ...(isBillingCycleLocked ? {} : { cycleMonths, billingAnchor }),
        contactInfo: contactInfo.trim(),
        note: note.trim(),
      });

      onSuccess(response);
      onClose();
    } catch (err) {
      if (err instanceof RentalContractApiError) {
        if (err.status === 401 && onSessionExpired) {
          onSessionExpired();
          return;
        }
        setErrorMessage(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra khi cập nhật thông tin hợp đồng';
        setErrorMessage(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !contract) return null;

  return (
    <div className="contract-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="contract-modal" onClick={(e) => e.stopPropagation()}>
        <div className="contract-modal-header">
          <div>
            <h2>Cập nhật hợp đồng thuê</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--color-muted)', fontSize: '13px' }}>
              Mã HĐ: <strong>{contract.contractNumber}</strong> - Trạng thái:{' '}
              <span className={`badge-status-${contract.status.toLowerCase()}`}>
                {contract.status === 'ACTIVE'
                  ? 'Đang hiệu lực'
                  : contract.status === 'DRAFT'
                  ? 'Nháp'
                  : 'Đã thanh lý'}
              </span>
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Đóng">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="contract-modal-body">
            {errorMessage && (
              <div className="error-banner" style={{ marginBottom: '16px' }} role="alert">
                {errorMessage}
              </div>
            )}

            {/* Read-only party and room info */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 'var(--radius-sm)',
                padding: '12px 14px',
                fontSize: '13px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px 16px',
              }}
            >
              <div>
                <span style={{ color: 'var(--color-muted)' }}>Khách thuê: </span>
                <strong>{contract.customerName}</strong>
                {contract.customerPhone ? ` (${contract.customerPhone})` : ''}
              </div>
              <div>
                <span style={{ color: 'var(--color-muted)' }}>Phòng hiện tại: </span>
                <strong style={{ color: 'var(--color-accent-primary, #b91c1c)' }}>
                  {contract.currentRoomCode || 'Chưa xếp phòng'}
                  {contract.currentRoomName ? ` - ${contract.currentRoomName}` : ''}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted)' }}>Ngày bắt đầu: </span>
                <strong>{formatDateDisplay(contract.startDate)}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted)' }}>Ngày kết thúc: </span>
                <strong>{formatDateDisplay(contract.endDate)}</strong>
              </div>
            </div>

            <p style={{ margin: '0', fontSize: '12px', color: 'var(--color-muted)', fontStyle: 'italic' }}>
              * Lưu ý nghiệp vụ: Không thể sửa trực tiếp Khách thuê, Phòng thuê hay Thời hạn thuê tại đây. Để chuyển phòng hoặc gia hạn ngày, vui lòng sử dụng chức năng Chuyển phòng hoặc Gia hạn hợp đồng.
            </p>

            {/* Editable deposit required */}
            <div className="form-group">
              <label htmlFor="update-deposit-required" className="form-label required">
                Tiền cọc cam kết điều khoản HĐ (VNĐ) (*)
              </label>
              <VndMoneyInput
                id="update-deposit-required"
                value={depositDigits}
                placeholder="Ví dụ: 4.500.000"
                required
                disabled={submitting}
                onChange={setDepositDigits}
              />
              <small style={{ color: '#64748b', fontSize: '12px', display: 'block', marginTop: '4px' }}>
                Thay đổi nghĩa vụ tiền cọc cam kết trên văn bản hợp đồng. Thao tác này không tạo phiếu thu/chi tiền mặt tự động.
              </small>
            </div>

            {/* Chu kỳ thanh toán và Ngày chốt hóa đơn */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="update-cycle-months" className="form-label required">
                  Chu kỳ thanh toán
                </label>
                <select
                  id="update-cycle-months"
                  className="form-control"
                  value={cycleMonths}
                  onChange={(e) => setCycleMonths(Number(e.target.value))}
                  disabled={submitting || isBillingCycleLocked}
                  required
                >
                  <option value={1}>1 tháng / lần</option>
                  <option value={2}>2 tháng / lần</option>
                  <option value={3}>3 tháng / lần</option>
                  <option value={6}>6 tháng / lần</option>
                  <option value={12}>12 tháng (1 năm) / lần</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="update-billing-anchor" className="form-label required">
                  Ngày chốt hóa đơn
                </label>
                <select
                  id="update-billing-anchor"
                  className="form-control"
                  value={billingAnchor}
                  onChange={(e) => setBillingAnchor(Number(e.target.value))}
                  disabled={submitting || isBillingCycleLocked}
                  required
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                    <option key={day} value={day}>
                      Ngày {day} hàng tháng
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isBillingCycleLocked && (
              <p
                role="note"
                style={{
                  margin: '-4px 0 4px',
                  fontSize: '12px',
                  color: '#b45309',
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: '6px',
                  padding: '8px 10px',
                }}
              >
                {contract.billingCycleLockReason ||
                  'Chu kỳ thanh toán và ngày chốt hóa đơn đã bị khóa vì kỳ hiện tại/kỳ tới đã được lập hóa đơn.'}
              </p>
            )}

            {/* Thông tin liên hệ bổ sung */}
            <div className="form-group">
              <label htmlFor="update-contact-info" className="form-label">
                Thông tin liên hệ bổ sung
              </label>
              <input
                id="update-contact-info"
                type="text"
                className="form-control"
                maxLength={500}
                placeholder="VD: SĐT khẩn cấp người thân: 0909111222"
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                disabled={submitting}
              />
            </div>

            {/* Note */}
            <div className="form-group">
              <label htmlFor="update-contract-note" className="form-label">
                Ghi chú hợp đồng
              </label>
              <textarea
                id="update-contract-note"
                className="form-control"
                rows={3}
                placeholder="VD: Bổ sung đăng ký tạm trú, thẻ từ thang máy..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="contract-modal-footer">
            <button
              type="button"
              className="contract-action-btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="contract-action-btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Đang cập nhật...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

