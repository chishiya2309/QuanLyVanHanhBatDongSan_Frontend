import React from 'react';
import type { DepositCashFormState } from '../../hooks/useDepositCashForm';
import type { DepositLedgerMethod } from '../../types/cashLedger';
import { MAX_ROOM_PRICE } from '../../utils/vndInput';
import { VndMoneyInput } from './VndMoneyInput';

interface DepositCashFieldsProps {
  form: DepositCashFormState;
  isRefund: boolean;
  showDeductionHint?: boolean;
  disabled?: boolean;
}

const METHOD_LABELS: Record<DepositLedgerMethod, string> = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản ngân hàng',
  PAYOS: 'PayOS',
  OTHER: 'Khác',
};

const formatVnd = (value: bigint | number) =>
  new Intl.NumberFormat('vi-VN').format(typeof value === 'bigint' ? Number(value) : value) + ' đ';

export const DepositCashFields: React.FC<DepositCashFieldsProps> = ({
  form,
  isRefund,
  showDeductionHint = false,
  disabled = false,
}) => {
  return (
    <div className="uc59-fields">
      <div className="uc59-nonprofit-notice" role="note">
        Khoản tiền cọc {isRefund ? 'hoàn trả' : 'tiếp nhận'} được ghi nhận vào Sổ thu chi và không tính vào doanh thu hay lợi nhuận kinh doanh.
      </div>

      {showDeductionHint && (
        <div className="uc59-deduction-note" role="note">
          Phần tiền cọc khấu trừ bồi thường/nợ giữ lại không tự động hạch toán thành doanh thu tại bước này.
        </div>
      )}

      {form.sourcesError && (
        <div className="uc59-error-banner" role="alert">
          {form.sourcesError}
        </div>
      )}

      {form.fieldError && (
        <div className="uc59-error-banner" role="alert">
          {form.fieldError}
        </div>
      )}

      {form.submitError && (
        <div className="uc59-error-banner" role="alert">
          {form.submitError}
        </div>
      )}

      <div className="uc59-grid">
        <div className="uc59-field">
          <label className="uc59-label" htmlFor="uc59-amount">
            Số tiền {isRefund ? 'hoàn trả' : 'nhận cọc'} (VNĐ) <span className="uc59-req">*</span>
          </label>
          <VndMoneyInput
            id="uc59-amount"
            className="uc59-input uc59-num"
            value={form.amountInput}
            onChange={(digits) => form.setAmountInput(digits)}
            allowNegative={false}
            max={MAX_ROOM_PRICE}
            disabled={disabled || form.submitting}
            placeholder="Ví dụ: 500.000"
          />
        </div>

        <div className="uc59-field">
          <label className="uc59-label" htmlFor="uc59-occurred">
            Thời điểm giao dịch <span className="uc59-req">*</span>
          </label>
          <input
            id="uc59-occurred"
            type="datetime-local"
            max={form.maxDateTimeLocal}
            className="uc59-input"
            value={form.occurredAt}
            onChange={(e) => form.setOccurredAt(e.target.value)}
            disabled={disabled || form.submitting}
          />
        </div>
      </div>

      <div className="uc59-grid">
        <div className="uc59-field">
          <label className="uc59-label" htmlFor="uc59-source">
            Nguồn tiền {isRefund ? 'chi trả' : 'tiếp nhận'} <span className="uc59-req">*</span>
          </label>
          <select
            id="uc59-source"
            className="uc59-input"
            value={form.sourceId}
            onChange={(e) => form.setSourceId(e.target.value)}
            disabled={disabled || form.submitting || form.loadingSources}
          >
            {form.loadingSources && <option value="">Đang tải nguồn tiền...</option>}
            {!form.loadingSources && form.sources.length === 0 && (
              <option value="">Không có nguồn tiền đang hoạt động</option>
            )}
            {form.sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.type === 'CASH' ? 'Tiền mặt' : 'Ngân hàng'} · {formatVnd(s.availableBalance)})
              </option>
            ))}
          </select>
        </div>

        <div className="uc59-field">
          <label className="uc59-label" htmlFor="uc59-method">
            Phương thức thanh toán <span className="uc59-req">*</span>
          </label>
          <select
            id="uc59-method"
            className="uc59-input"
            value={form.method}
            onChange={(e) => form.setMethod(e.target.value as DepositLedgerMethod)}
            disabled={disabled || form.submitting}
          >
            {form.allowedMethods.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="uc59-field">
        <label className="uc59-label" htmlFor="uc59-note">
          Ghi chú bổ sung (tùy chọn)
        </label>
        <input
          id="uc59-note"
          type="text"
          maxLength={500}
          className="uc59-input"
          value={form.note}
          onChange={(e) => form.setNote(e.target.value)}
          disabled={disabled || form.submitting}
          placeholder="Ví dụ: Đợt 1 giữ phòng, chuyển khoản VCB..."
        />
      </div>
    </div>
  );
};
