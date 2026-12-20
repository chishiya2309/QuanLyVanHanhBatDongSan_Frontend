import React, { useState, useEffect, useRef } from 'react';
import type { DepositContract } from '../../types/depositContract';
import type { RentalContract, ConvertDepositToRentalInput } from '../../types/rentalContract';
import { rentalContractApi, RentalContractApiError } from '../../services/rentalContractApi';
import { formatDateDisplay } from '../../utils/customerValidation';
import { toIsoDate } from '../../utils/contractDate';
import { ContractDateInput } from './ContractDateInput';
import { VndMoneyInput } from './VndMoneyInput';
import { BillingCycleInput } from './BillingCycleInput';
import { parseBillingCycle } from '../../utils/billingCycle';
import { MAX_ROOM_PRICE } from '../../utils/vndInput';
import './contracts.css';

interface ConvertDepositToRentalModalProps {
  isOpen: boolean;
  contract: DepositContract | null;
  onClose: () => void;
  onSuccess: (rentalContract: RentalContract) => void;
  onSessionExpired?: () => void;
}

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
};

export const ConvertDepositToRentalModal: React.FC<ConvertDepositToRentalModalProps> = ({
  isOpen,
  contract,
  onClose,
  onSuccess,
  onSessionExpired,
}) => {
  const [startDateText, setStartDateText] = useState('');
  const [endDateText, setEndDateText] = useState('');
  const [rentDigits, setRentDigits] = useState('');
  const [depositDigits, setDepositDigits] = useState('');
  const [cycleInput, setCycleInput] = useState('1');
  const [billingAnchor, setBillingAnchor] = useState<number>(1);

  const startDate = toIsoDate(startDateText);
  const endDate = toIsoDate(endDateText);
  const rent = rentDigits === '' || rentDigits === '-' ? '' : Number(rentDigits);
  const depositRequired = depositDigits === '' || depositDigits === '-' ? '' : Number(depositDigits);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && contract && dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, [isOpen, contract]);

  useEffect(() => {
    if (isOpen && contract) {
      const initialStart = contract.moveInDate || new Date().toISOString().split('T')[0];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reinitialize the existing draft when the dialog opens for a contract.
      setStartDateText(formatDateDisplay(initialStart));

      // Mặc định hợp đồng 1 năm
      const startObj = new Date(initialStart);
      startObj.setFullYear(startObj.getFullYear() + 1);
      setEndDateText(formatDateDisplay(startObj.toISOString().split('T')[0]));

      // Mặc định tiền cọc kế thừa từ cọc nguồn
      setDepositDigits(String(Math.round(contract.amountRequired || 0)));

      // Giá thuê
      setRentDigits('');

      setCycleInput('1');
      setBillingAnchor(1);
      setFieldErrors({});
      setGeneralError(null);
      setSubmitting(false);
    }
  }, [isOpen, contract]);

  if (!isOpen || !contract) return null;

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!startDate) {
      errors.startDate = 'Vui lòng chọn ngày bắt đầu thuê';
    }
    if (!endDate) {
      errors.endDate = 'Vui lòng chọn ngày kết thúc thuê';
    } else if (startDate && endDate <= startDate) {
      errors.endDate = 'Ngày kết thúc thuê phải sau ngày bắt đầu thuê';
    }

    if (rent === '' || typeof rent !== 'number' || rent <= 0) {
      errors.rent = 'Giá thuê phòng hàng tháng phải lớn hơn 0';
    } else if (!Number.isSafeInteger(rent) || rent > MAX_ROOM_PRICE) {
      errors.rent = 'Giá thuê hàng tháng không được vượt quá 999.999.999.999 VNĐ';
    }

    if (depositRequired !== '' && typeof depositRequired === 'number') {
      if (depositRequired < 0) {
        errors.depositRequired = 'Tiền cọc cam kết không được nhỏ hơn 0';
      } else if (!Number.isSafeInteger(depositRequired) || depositRequired > MAX_ROOM_PRICE) {
        errors.depositRequired = 'Tiền cọc cam kết không được vượt quá 999.999.999.999 VNĐ';
      }
    }

    const parsedCycle = parseBillingCycle(cycleInput);
    if (parsedCycle.error || parsedCycle.value === null) {
      errors.cycleMonths = parsedCycle.error || 'Chu kỳ thanh toán phải là số nguyên từ 1 đến 60 tháng';
    }

    if (!billingAnchor || billingAnchor < 1 || billingAnchor > 31) {
      errors.billingAnchor = 'Ngày chốt hóa đơn phải từ ngày 1 đến ngày 31';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const idMap: Record<string, string> = {
        rent: 'convert-rent',
        startDate: 'convert-start-date',
        endDate: 'convert-end-date',
        depositRequired: 'convert-deposit-req',
        cycleMonths: 'convert-cycle',
        billingAnchor: 'convert-billing-anchor',
      };
      const firstKey = Object.keys(idMap).find((k) => errors[k]);
      if (firstKey) {
        const el = document.getElementById(idMap[firstKey]);
        el?.focus({ preventScroll: true });
        el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      }
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);

    if (!validate()) {
      return;
    }

    const parsedCycle = parseBillingCycle(cycleInput);

    try {
      setSubmitting(true);
      const input: ConvertDepositToRentalInput = {
        startDate,
        endDate,
        rent: Number(rent),
        depositRequired: depositRequired !== '' ? Number(depositRequired) : undefined,
        cycleMonths: parsedCycle.value!,
        billingAnchor: Number(billingAnchor),
      };

      const result = await rentalContractApi.convertDepositToRental(contract.id, input);
      onSuccess(result);
      onClose();
    } catch (err: unknown) {
      if (err instanceof RentalContractApiError) {
        if (err.status === 401) {
          onSessionExpired?.();
          return;
        }
        if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        }
        setGeneralError(err.message);
      } else if (err instanceof Error) {
        setGeneralError(err.message);
      } else {
        setGeneralError('Đã có lỗi xảy ra khi chuyển hợp đồng. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="contract-modal-backdrop contract-modal-dialog"
      aria-labelledby="convert-deposit-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="contract-modal contract-modal--convert">
        {/* Header */}
        <div className="contract-modal-header" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 id="convert-deposit-title">
              Chuyển đặt cọc thành hợp đồng thuê
            </h2>
            <div className="contract-modal-meta">
              <span>HĐ cọc:</span>
              <strong>{contract.contractNumber}</strong>
              <span className="badge-status-reserved">
                Đang giữ chỗ
              </span>
            </div>
          </div>
          <button
            type="button"
            className="contract-modal-close deposit-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            style={{ fontSize: '24px', lineHeight: 1, padding: '4px' }}
          >
            Đóng
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="contract-modal-body">
            {generalError && (
              <div className="error-banner" role="alert">
                {generalError}
              </div>
            )}

            <div className="uc59-inherit-banner" role="note">
              Chuyển đổi từ hợp đồng đặt cọc: Khoản tiền cọc đã thu sẽ được kế thừa sang hợp đồng thuê mới và không tạo thêm giao dịch thu mới trong Sổ thu chi.
            </div>

            {/* Readonly Summary Info Card */}
            <div className="contract-conversion-summary">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <span style={{ color: 'var(--color-muted)', display: 'block', fontSize: '12px' }}>Khách thuê đại diện:</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-ink)' }}>{contract.customerName}</span>
                  {contract.customerPhone && (
                    <span style={{ color: 'var(--color-muted)', display: 'block', fontSize: '12px', marginTop: '2px' }}>
                      {contract.customerPhone}
                    </span>
                  )}
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted)', display: 'block', fontSize: '12px' }}>Phòng đặt cọc:</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-accent-primary)' }}>
                    {contract.roomCode} - {contract.roomName}
                  </span>
                  <span style={{ color: 'var(--color-muted)', display: 'block', fontSize: '12px', marginTop: '2px' }}>
                    {contract.buildingName} {contract.floorLevel ? `(Tầng ${contract.floorLevel})` : ''}
                  </span>
                </div>
              </div>
              <div
                style={{
                  borderTop: '1px solid var(--color-rule)',
                  paddingTop: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ color: 'var(--color-muted)', fontSize: '12px' }}>Tiền cọc từ thỏa thuận:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-ink)' }}>{formatCurrency(contract.amountRequired)}</span>
              </div>
            </div>

            {/* Giá thuê */}
            <div className="form-group">
              <label htmlFor="convert-rent">
                Giá thuê hàng tháng (VNĐ/tháng) <span style={{ color: 'var(--color-error)' }}>*</span>
              </label>
              <VndMoneyInput
                id="convert-rent"
                value={rentDigits}
                placeholder="Ví dụ: 4.500.000"
                required
                disabled={submitting}
                error={fieldErrors.rent}
                onChange={(digits) => {
                  setRentDigits(digits);
                  if (fieldErrors.rent) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.rent;
                      return next;
                    });
                  }
                }}
              />
              {fieldErrors.rent && <span style={{ fontSize: '12px', color: 'var(--color-error)' }}>{fieldErrors.rent}</span>}
            </div>

            {/* Thời hạn thuê */}
            <div className="form-row">
              <ContractDateInput
                id="convert-start-date"
                label="Ngày bắt đầu thuê"
                value={startDateText}
                disabled={submitting}
                error={fieldErrors.startDate}
                onChange={(val) => {
                  setStartDateText(val);
                  if (fieldErrors.startDate) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.startDate;
                      return next;
                    });
                  }
                }}
                onBlur={(err) => {
                  if (err) setFieldErrors((prev) => ({ ...prev, startDate: err }));
                }}
              />

              <ContractDateInput
                id="convert-end-date"
                label="Ngày kết thúc thuê"
                value={endDateText}
                min={startDate || undefined}
                disabled={submitting}
                error={fieldErrors.endDate}
                onChange={(val) => {
                  setEndDateText(val);
                  if (fieldErrors.endDate) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.endDate;
                      return next;
                    });
                  }
                }}
                onBlur={(err) => {
                  if (err) setFieldErrors((prev) => ({ ...prev, endDate: err }));
                }}
              />
            </div>

            {/* Tiền cọc cam kết */}
            <div className="form-group">
              <label htmlFor="convert-deposit-req">Tiền cọc cam kết HĐ thuê (VNĐ)</label>
              <VndMoneyInput
                id="convert-deposit-req"
                value={depositDigits}
                placeholder="Mặc định lấy từ thỏa thuận cọc"
                disabled={submitting}
                error={fieldErrors.depositRequired}
                onChange={(digits) => {
                  setDepositDigits(digits);
                  if (fieldErrors.depositRequired) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.depositRequired;
                      return next;
                    });
                  }
                }}
              />
              {fieldErrors.depositRequired && (
                <span style={{ fontSize: '12px', color: 'var(--color-error)' }}>{fieldErrors.depositRequired}</span>
              )}
            </div>

            {/* Chu kỳ & Ngày chốt */}
            <div className="form-row">
              <BillingCycleInput
                id="convert-cycle"
                value={cycleInput}
                disabled={submitting}
                error={fieldErrors.cycleMonths}
                onChange={(val) => {
                  setCycleInput(val);
                  if (fieldErrors.cycleMonths) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.cycleMonths;
                      return next;
                    });
                  }
                }}
                onBlur={(err) => {
                  if (err) setFieldErrors((prev) => ({ ...prev, cycleMonths: err }));
                }}
              />

              <div className="form-group">
                <label htmlFor="convert-billing-anchor">
                  Ngày chốt hóa đơn <span style={{ color: 'var(--color-error)' }}>*</span>
                </label>
                <select
                  id="convert-billing-anchor"
                  value={billingAnchor}
                  onChange={(e) => setBillingAnchor(Number(e.target.value))}
                  disabled={submitting}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                    <option key={day} value={day}>
                      Ngày {day} hàng tháng
                    </option>
                  ))}
                </select>
                {fieldErrors.billingAnchor && (
                  <span style={{ fontSize: '12px', color: 'var(--color-error)' }}>{fieldErrors.billingAnchor}</span>
                )}
              </div>
            </div>

            {/* Lưu ý nghiệp vụ */}
            <div
              style={{
                background: 'var(--color-status-warn-wash)',
                border: '1px solid var(--color-status-warn-rule)',
                borderRadius: '6px',
                padding: '12px 14px',
                fontSize: '12.5px',
                color: 'var(--color-status-warn-ink)',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                <span>Đồng bộ trạng thái sau khi chuyển đổi:</span>
              </div>
              <ul style={{ margin: '4px 0 0 18px', padding: 0, color: 'var(--color-status-warn-ink)' }}>
                <li>
                  Hợp đồng cọc chuyển sang trạng thái <strong>ĐÃ CHUYỂN THUÊ</strong>.
                </li>
                <li>
                  Phòng <strong>{contract.roomCode}</strong> chuyển sang trạng thái <strong>ĐANG THUÊ</strong>.
                </li>
                <li>Một hợp đồng thuê chính thức sẽ được kích hoạt ngay lập tức.</li>
              </ul>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="contract-modal-footer">
            <button
              type="button"
              className="contract-action-btn"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="contract-action-btn btn-primary"
              disabled={submitting}
              style={{ minWidth: '160px', justifyContent: 'center', fontWeight: 600 }}
            >
              {submitting ? 'Đang xử lý...' : 'Xác nhận tạo HĐ thuê'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};
