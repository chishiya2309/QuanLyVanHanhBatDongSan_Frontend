import React, { useState, useEffect } from 'react';
import type { DepositContract } from '../../types/depositContract';
import { cancelDepositContract, DepositContractApiError } from '../../services/depositContractApi';
import { useDepositCashForm } from '../../hooks/useDepositCashForm';
import { DepositCashFields } from './DepositCashFields';

interface CancelDepositModalProps {
  isOpen: boolean;
  contract: DepositContract | null;
  refundable?: number;
  onClose: () => void;
  onSuccess: (updatedContract: DepositContract) => void;
  onSessionExpired?: () => void;
}

export const CancelDepositModal: React.FC<CancelDepositModalProps> = ({
  isOpen,
  contract,
  refundable,
  onClose,
  onSuccess,
  onSessionExpired,
}) => {
  const [reason, setReason] = useState('');
  const [recordRefundNow, setRecordRefundNow] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const refundLimit = refundable ?? contract?.amountRequired;
  const cashForm = useDepositCashForm({
    active: isOpen && recordRefundNow,
    mode: 'CANCELLED_DEPOSIT_REFUND',
    defaultAmount: refundLimit,
    maxAmount: refundLimit,
  });

  useEffect(() => {
    let active = true;
    if (isOpen) {
      void Promise.resolve().then(() => {
        if (!active) return;
        setReason('');
        setRecordRefundNow(false);
        setValidationError(null);
        setGeneralError(null);
        setSubmitting(false);
        cashForm.reset(refundLimit);
      });
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, refundLimit]);

  if (!isOpen || !contract) return null;

  const isReserved = contract.status === 'RESERVED';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setGeneralError(null);

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setValidationError('Vui lòng nhập lý do hủy đặt cọc');
      return;
    }

    const refundPayment = recordRefundNow ? cashForm.buildPayload() : undefined;
    if (recordRefundNow && !refundPayment) {
      return;
    }

    try {
      setSubmitting(true);
      const updated = await cancelDepositContract(contract.id, trimmedReason, refundPayment ?? undefined);
      onSuccess(updated);
      onClose();
    } catch (err: unknown) {
      if (err instanceof DepositContractApiError) {
        if (err.status === 401) {
          onSessionExpired?.();
          return;
        }
        if (err.status === 400) {
          const fieldMsg = err.fieldErrors?.reason || err.message || 'Vui lòng nhập lý do hủy đặt cọc';
          setValidationError(fieldMsg);
          return;
        }
        setGeneralError(err.message);
      } else {
        setGeneralError('Đã có lỗi xảy ra trong quá trình hủy đặt cọc. Vui lòng thử lại sau.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="contract-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="contract-modal" style={{ maxWidth: '520px', width: '90%' }}>
        <div className="contract-modal-header" style={{ borderBottom: '1px solid var(--color-rule)', padding: '16px 20px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--color-error)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            Hủy hợp đồng đặt cọc
          </h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            style={{ fontSize: '20px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted)' }}
          >
            Đóng
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="contract-modal-body" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {generalError && (
              <div style={{ background: 'var(--color-error-wash)', border: '1px solid var(--color-error)', color: 'var(--color-error)', padding: '10px 14px', borderRadius: '6px', fontSize: '13px' }}>
                {generalError}
              </div>
            )}

            {/* Thông tin tóm tắt hợp đồng */}
            <div style={{ background: 'var(--color-paper-2)', border: '1px solid var(--color-rule)', borderRadius: '8px', padding: '14px 16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '13px' }}>
                <div>
                  <span style={{ color: 'var(--color-muted)', display: 'block', marginBottom: '2px' }}>Mã hợp đồng:</span>
                  <strong style={{ color: 'var(--color-ink)' }}>{contract.contractNumber}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted)', display: 'block', marginBottom: '2px' }}>Khách thuê đại diện:</span>
                  <strong style={{ color: 'var(--color-ink)' }}>{contract.partySnapshot?.customerName || contract.customerName || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted)', display: 'block', marginBottom: '2px' }}>Phòng đặt cọc:</span>
                  <strong style={{ color: 'var(--color-ink)' }}>{contract.roomCode} ({contract.buildingName})</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted)', display: 'block', marginBottom: '2px' }}>Số tiền cọc:</span>
                  <strong style={{ color: 'var(--color-error)' }}>{Number(contract.amountRequired).toLocaleString('vi-VN')} đ</strong>
                </div>
              </div>
            </div>

            {/* Hộp cảnh báo */}
            <div style={{ background: 'var(--color-status-warn-wash)', border: '1px solid var(--color-status-warn-rule)', borderRadius: '8px', padding: '12px 14px', display: 'flex', gap: '10px' }}>
              <div style={{ fontSize: '13px', color: 'var(--color-status-warn-ink)', lineHeight: 1.5 }}>
                {isReserved ? (
                  <>
                    <strong>Lưu ý:</strong> Hợp đồng sẽ chuyển sang trạng thái <strong>ĐÃ HỦY</strong> và phòng <strong>{contract.roomCode}</strong> sẽ được tự động hoàn trả về trạng thái <strong>ĐANG TRỐNG</strong> để sẵn sàng cho khách khác cọc hoặc thuê.
                  </>
                ) : (
                  <>
                    <strong>Lưu ý:</strong> Hợp đồng nháp sẽ được chuyển sang trạng thái <strong>ĐÃ HỦY</strong>.
                  </>
                )}
              </div>
            </div>

            {/* Ô nhập lý do hủy */}
            <div>
              <label htmlFor="cancel-reason-input" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-ink-2)', marginBottom: '6px' }}>
                Lý do hủy đặt cọc (*)
              </label>
              <textarea
                id="cancel-reason-input"
                rows={3}
                placeholder="Nhập lý do khách hủy hoặc không đến nhận phòng..."
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                disabled={submitting}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  fontSize: '13px',
                  borderRadius: '6px',
                  border: validationError ? '1px solid var(--color-error)' : '1px solid var(--color-rule-2)',
                  outline: 'none',
                  backgroundColor: submitting ? 'var(--color-paper-2)' : 'var(--color-white)',
                  boxShadow: validationError ? '0 0 0 1px var(--color-error)' : 'none',
                  resize: 'vertical',
                }}
                autoFocus
              />
              {validationError && (
                <div style={{ color: 'var(--color-error)', fontSize: '12px', marginTop: '4px', fontWeight: 500 }}>
                  {validationError}
                </div>
              )}
            </div>

            {refundLimit !== 0 && <div className="uc59-toggle-box">
              <label className="uc59-toggle-label">
                <input
                  type="checkbox"
                  checked={recordRefundNow}
                  onChange={(e) => setRecordRefundNow(e.target.checked)}
                  disabled={submitting}
                />
                Ghi nhận hoàn trả tiền cọc vào sổ thu chi
              </label>
              {recordRefundNow && <DepositCashFields form={cashForm} isRefund disabled={submitting} />}
            </div>}
          </div>

          <div
            className="contract-modal-footer"
            style={{
              padding: '14px 20px',
              borderTop: '1px solid var(--color-rule)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
              background: 'var(--color-paper-2)',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: 500,
                cursor: submitting ? 'not-allowed' : 'pointer',
                background: 'var(--color-white)',
                border: '1px solid var(--color-rule-2)',
                color: 'var(--color-muted)',
              }}
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '8px 18px',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: submitting ? 'not-allowed' : 'pointer',
                background: 'var(--color-error)',
                border: 'none',
                color: 'var(--color-white)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {submitting ? (
                <>
                  <span className="spinner" style={{ width: '14px', height: '14px', border: '2px solid var(--color-white)', borderTopColor: 'transparent', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.6s linear infinite' }} />
                  Đang xử lý...
                </>
              ) : (
                'Xác nhận hủy đặt cọc'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

