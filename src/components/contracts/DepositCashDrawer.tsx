import React, { useEffect } from 'react';
import { useDepositCashForm } from '../../hooks/useDepositCashForm';
import type { DepositLedgerMode } from '../../types/cashLedger';
import { DepositCashFields } from './DepositCashFields';

interface DepositCashDrawerProps {
  isOpen: boolean;
  mode: DepositLedgerMode;
  targetId: string | null;
  contractNumber: string;
  roomLabel?: string;
  defaultAmount?: number;
  maxAmount?: number;
  onClose: () => void;
  onSuccess: (entryId: string) => void;
}

const TITLES: Record<DepositLedgerMode, string> = {
  DEPOSIT_RECEIPT: 'Hạch toán thu tiền cọc (Đặt cọc)',
  RENTAL_RECEIPT: 'Hạch toán thu tiền cọc (Hợp đồng thuê)',
  SETTLEMENT_REFUND: 'Hạch toán hoàn trả tiền cọc thanh lý',
  CANCELLED_DEPOSIT_REFUND: 'Hạch toán hoàn trả tiền cọc hủy giữ chỗ',
};

export const DepositCashDrawer: React.FC<DepositCashDrawerProps> = ({
  isOpen,
  mode,
  targetId,
  contractNumber,
  roomLabel,
  defaultAmount,
  maxAmount,
  onClose,
  onSuccess,
}) => {
  const isRefund = mode === 'SETTLEMENT_REFUND' || mode === 'CANCELLED_DEPOSIT_REFUND';
  const form = useDepositCashForm({
    active: isOpen,
    mode,
    defaultAmount,
    maxAmount,
  });

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      form.reset(defaultAmount);
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, targetId, mode, defaultAmount]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !form.submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, form.submitting, onClose]);

  if (!isOpen || !targetId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const entryId = await form.submitStandalone(targetId);
    if (entryId) {
      onSuccess(entryId);
      onClose();
    }
  };

  return (
    <div
      className="contract-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !form.submitting) onClose();
      }}
    >
      <div
        className="uc59-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="uc59-drawer-title"
      >
        <div className="uc59-drawer-header">
          <div>
            <h2 id="uc59-drawer-title" className="uc59-drawer-title">
              {TITLES[mode]}
            </h2>
            <p className="uc59-drawer-subtitle">
              Hợp đồng {contractNumber}
              {roomLabel ? ` — ${roomLabel}` : ''}
            </p>
          </div>
          <button
            type="button"
            className="uc59-close-btn"
            onClick={onClose}
            disabled={form.submitting}
            aria-label="Đóng"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="uc59-drawer-form">
          <div className="uc59-drawer-body">
            <DepositCashFields
              form={form}
              isRefund={isRefund}
              showDeductionHint={mode === 'SETTLEMENT_REFUND'}
            />
          </div>

          <div className="uc59-drawer-footer">
            <button
              type="button"
              className="uc59-btn-secondary"
              onClick={onClose}
              disabled={form.submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="uc59-btn-primary"
              disabled={form.submitting || form.loadingSources}
            >
              {form.submitting
                ? 'Đang hạch toán...'
                : isRefund
                  ? 'Xác nhận hoàn cọc'
                  : 'Xác nhận thu cọc'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
