import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  RentalContract,
  TerminateRentalContractInput,
  TerminationRecord,
} from '../../types/rentalContract';
import {
  rentalContractApi,
  RentalContractApiError,
} from '../../services/rentalContractApi';
import { useDepositCashForm } from '../../hooks/useDepositCashForm';
import { DepositCashFields } from './DepositCashFields';
import { VndMoneyInput } from './VndMoneyInput';
import { ContractDateInput } from './ContractDateInput';
import { formatDateDisplay } from '../../utils/customerValidation';
import { dateInputError, toIsoDate } from '../../utils/contractDate';
import { formatVndInput, MAX_ROOM_PRICE, parseVndNumber } from '../../utils/vndInput';
import './contracts.css';

interface TerminateRentalContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (record: TerminationRecord) => void;
  contract: RentalContract | null;
  depositBalance?: { received: number; refunded: number };
  onSessionExpired?: () => void;
  initialDeductionReason?: string;
}

interface DeductionLineItem {
  id: string;
  label: string;
  amountDigits: string;
}

const DEDUCTION_REASON_CHIPS = [
  'Sửa chữa hư hỏng thiết bị',
  'Vệ sinh phòng',
  'Điện nước phát sinh cuối kỳ',
  'Mất chìa khóa / thẻ từ',
];

const TERMINATION_REASON_CHIPS = [
  'Hết hạn hợp đồng, khách không gia hạn',
  'Chấm dứt trước hạn theo thỏa thuận',
  'Khách chuyển công tác',
  'Kết thúc hợp đồng và hoàn tất bàn giao phòng',
];

const formatCurrency = (val?: number | null): string => {
  if (val === undefined || val === null || !Number.isFinite(val)) return '0 đ';
  return `${formatVndInput(Math.round(val))} đ`;
};

const getTodayIso = (): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const diffDaysIso = (fromIso: string, toIso: string): number => {
  const from = new Date(`${fromIso}T00:00:00`);
  const to = new Date(`${toIso}T00:00:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
};

const createLineItemId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `ded-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const composeDeductionSummary = (items: DeductionLineItem[]): string =>
  items
    .filter((item) => item.label.trim() || parseVndNumber(item.amountDigits) > 0)
    .map((item) => {
      const label = item.label.trim() || 'Khoản khấu trừ';
      const amount = parseVndNumber(item.amountDigits);
      return amount > 0 ? `${label} (${formatCurrency(amount)})` : label;
    })
    .join('; ');

const appendChipText = (current: string, chip: string): string => {
  const trimmed = current.trim();
  if (!trimmed) return chip;
  if (trimmed.toLowerCase().includes(chip.toLowerCase())) return trimmed;
  return `${trimmed}, ${chip}`;
};

export const TerminateRentalContractModal: React.FC<TerminateRentalContractModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  contract,
  depositBalance,
  onSessionExpired,
  initialDeductionReason,
}) => {
  const [endedAtDisplay, setEndedAtDisplay] = useState('');
  const [debtDigits, setDebtDigits] = useState('');
  const [deductionDigits, setDeductionDigits] = useState('');
  const [useDeductionItems, setUseDeductionItems] = useState(false);
  const [deductionItems, setDeductionItems] = useState<DeductionLineItem[]>([]);
  const [deductionReason, setDeductionReason] = useState('');
  const [deductionReasonEdited, setDeductionReasonEdited] = useState(false);
  const [reason, setReason] = useState('');

  const [recordRefundNow, setRecordRefundNow] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const copyTimerRef = useRef<number | null>(null);

  const currentTenancy = useMemo(() => {
    if (!contract || !contract.tenancies || contract.tenancies.length === 0) return null;
    return (
      contract.tenancies.find((t) => !t.toDate || t.toDate === contract.endDate) ||
      contract.tenancies[contract.tenancies.length - 1]
    );
  }, [contract]);

  const minEndedDate = useMemo(
    () => currentTenancy?.fromDate || contract?.startDate || '',
    [currentTenancy, contract],
  );

  const maxEndedDate = useMemo(() => getTodayIso(), []);
  const contractNotStartedYet = Boolean(minEndedDate && maxEndedDate < minEndedDate);

  const depositRequired = contract?.depositRequired || 0;
  const invoiceDebt = Math.max(0, Math.round(Number(contract?.outstandingDebt ?? 0)));
  const unpaidInvoices = useMemo(
    () => contract?.unpaidInvoices ?? [],
    [contract],
  );
  const actualDepositHeld =
    contract?.depositHeld !== undefined && contract?.depositHeld !== null
      ? Math.max(0, Number(contract.depositHeld))
      : depositBalance
        ? Math.max(0, depositBalance.received - depositBalance.refunded)
        : null;
  const depositHeld = actualDepositHeld !== null ? actualDepositHeld : depositRequired;
  const hasDepositShortfall =
    actualDepositHeld !== null && depositRequired > 0 && actualDepositHeld < depositRequired;

  const debt = parseVndNumber(debtDigits);
  const deduction = useMemo(() => {
    if (!useDeductionItems) return parseVndNumber(deductionDigits);
    return deductionItems.reduce((sum, item) => sum + parseVndNumber(item.amountDigits), 0);
  }, [useDeductionItems, deductionDigits, deductionItems]);

  const refundDue = depositHeld - debt - deduction;
  const endedAtIso = toIsoDate(endedAtDisplay);

  const earlyTerminationDays = useMemo(() => {
    if (!endedAtIso || !contract?.endDate) return 0;
    if (endedAtIso >= contract.endDate) return 0;
    return diffDaysIso(endedAtIso, contract.endDate);
  }, [endedAtIso, contract]);

  const cashForm = useDepositCashForm({
    active: isOpen && recordRefundNow && refundDue > 0,
    mode: 'SETTLEMENT_REFUND',
    defaultAmount: refundDue > 0 ? refundDue : undefined,
    maxAmount: refundDue > 0 ? refundDue : undefined,
  });

  const { reset: resetCashForm, setAmountInput: setCashAmountInput, amountInput: cashAmountInput } = cashForm;

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (!isOpen || !contract) {
        setEndedAtDisplay('');
        setDebtDigits('');
        setDeductionDigits('');
        setUseDeductionItems(false);
        setDeductionItems([]);
        setDeductionReason('');
        setDeductionReasonEdited(false);
        setReason('');
        setRecordRefundNow(false);
        setConfirming(false);
        setCopiedSummary(false);
        setErrorMessage(null);
        setFieldErrors({});
        setSubmitting(false);
        resetCashForm();
        return;
      }

      const initialDebt = Math.max(0, Math.round(Number(contract.outstandingDebt ?? 0)));
      setDebtDigits(initialDebt > 0 ? String(initialDebt) : '');
      setDeductionDigits('');
      setUseDeductionItems(false);
      setDeductionItems([]);
      setDeductionReason(initialDeductionReason || '');
      setDeductionReasonEdited(Boolean(initialDeductionReason));
      setReason('');
      setRecordRefundNow(false);
      setConfirming(false);
      setCopiedSummary(false);
      setErrorMessage(null);
      setFieldErrors({});
      resetCashForm();

      const today = getTodayIso();
      setEndedAtDisplay(formatDateDisplay(today));
    });
    return () => {
      active = false;
    };
  }, [isOpen, contract, initialDeductionReason, resetCashForm]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active || !isOpen) return;
      if (refundDue <= 0 && recordRefundNow) {
        setRecordRefundNow(false);
        return;
      }
      if (recordRefundNow && refundDue > 0) {
        const currentCashAmount = parseVndNumber(cashAmountInput);
        if (currentCashAmount <= 0 || currentCashAmount > refundDue) {
          setCashAmountInput(String(Math.round(refundDue)));
        }
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, refundDue, recordRefundNow, cashAmountInput, setCashAmountInput]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!isOpen || !contract) return null;

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleToggleBreakdown = () => {
    setConfirming(false);
    if (!useDeductionItems) {
      const seeded: DeductionLineItem[] = [
        {
          id: createLineItemId(),
          label: deductionReason.trim() || '',
          amountDigits: deductionDigits,
        },
      ];
      setDeductionItems(seeded);
      setUseDeductionItems(true);
    } else {
      const total = deductionItems.reduce((sum, item) => sum + parseVndNumber(item.amountDigits), 0);
      setDeductionDigits(total > 0 ? String(Math.min(total, MAX_ROOM_PRICE)) : '');
      setUseDeductionItems(false);
    }
  };

  const updateBreakdownItems = (nextItems: DeductionLineItem[]) => {
    setDeductionItems(nextItems);
    setConfirming(false);
    clearFieldError('deductionAmount');
    if (!deductionReasonEdited) {
      setDeductionReason(composeDeductionSummary(nextItems));
      clearFieldError('deductionReason');
    }
  };

  const handleAddLineItem = () => {
    updateBreakdownItems([
      ...deductionItems,
      { id: createLineItemId(), label: '', amountDigits: '' },
    ]);
  };

  const handleRemoveLineItem = (id: string) => {
    const next = deductionItems.filter((item) => item.id !== id);
    if (next.length === 0) {
      setDeductionDigits('');
      setUseDeductionItems(false);
      if (!deductionReasonEdited) setDeductionReason('');
      return;
    }
    updateBreakdownItems(next);
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (contractNotStartedYet) {
      errors.endedAt = `Hợp đồng bắt đầu từ ${formatDateDisplay(minEndedDate)}, chưa thể thanh lý trước ngày nhận phòng`;
    } else {
      const formatErr = dateInputError(endedAtDisplay, 'Ngày kết thúc thực tế');
      if (formatErr) {
        errors.endedAt = formatErr;
      } else if (endedAtIso) {
        if (minEndedDate && endedAtIso < minEndedDate) {
          errors.endedAt = `Ngày kết thúc không được trước ngày nhận phòng (${formatDateDisplay(minEndedDate)})`;
        } else if (endedAtIso > maxEndedDate) {
          errors.endedAt = 'Ngày kết thúc thực tế không được vượt quá ngày hiện tại';
        }
      }
    }

    if (debt < 0) {
      errors.debtRemaining = 'Công nợ còn lại không được là số âm';
    } else if (debt > MAX_ROOM_PRICE) {
      errors.debtRemaining = 'Công nợ còn lại không được vượt quá 999.999.999.999 VNĐ';
    }

    if (deduction < 0) {
      errors.deductionAmount = 'Chi phí khấu trừ không được là số âm';
    } else if (deduction > MAX_ROOM_PRICE) {
      errors.deductionAmount = 'Chi phí khấu trừ không được vượt quá 999.999.999.999 VNĐ';
    }

    if (deduction > 0 && !deductionReason.trim()) {
      errors.deductionReason = 'Vui lòng nhập diễn giải lý do khấu trừ hoặc bồi thường';
    }

    if (!reason.trim()) {
      errors.reason = 'Vui lòng nhập lý do thanh lý hợp đồng';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const executeTermination = async () => {
    if (!validate()) {
      setConfirming(false);
      return;
    }

    const refundPayment = recordRefundNow && refundDue > 0 ? cashForm.buildPayload() : undefined;
    if (recordRefundNow && refundDue > 0 && !refundPayment) {
      setConfirming(false);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    const payload: TerminateRentalContractInput = {
      endedAt: endedAtIso,
      debtRemaining: debt,
      deductionAmount: deduction,
      deductionReason: deduction > 0 ? deductionReason.trim() : undefined,
      reason: reason.trim(),
      ...(refundPayment ? { refundPayment } : {}),
    };

    try {
      const record = await rentalContractApi.terminateRentalContract(contract.id, payload);
      onSuccess(record);
      onClose();
    } catch (err) {
      setConfirming(false);
      if (err instanceof RentalContractApiError) {
        if (err.status === 401 && onSessionExpired) {
          onSessionExpired();
          return;
        }
        setErrorMessage(err.message);
        if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        }
      } else {
        setErrorMessage('Không thể thực hiện thanh lý hợp đồng. Vui lòng thử lại sau.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrimaryClick = () => {
    if (submitting) return;
    if (!validate()) return;
    if (recordRefundNow && refundDue > 0 && !cashForm.buildPayload()) return;
    setConfirming(true);
  };

  const handleCopySummary = async () => {
    const roomCode = currentTenancy ? currentTenancy.roomCode : contract.currentRoomCode || '---';
    const settlementLine =
      refundDue > 0
        ? `Số tiền hoàn lại cho khách: +${formatCurrency(refundDue)}`
        : refundDue < 0
          ? `Số tiền khách cần thanh toán thêm: ${formatCurrency(Math.abs(refundDue))}`
          : 'Kết quả quyết toán: Cân bằng (0 đ)';

    const lines = [
      `BIÊN BẢN TÓM TẮT QUYẾT TOÁN THANH LÝ`,
      `Hợp đồng: ${contract.contractNumber} | Phòng: ${roomCode}`,
      `Khách thuê: ${contract.customerName}`,
      `Ngày kết thúc thực tế: ${endedAtDisplay || '---'}`,
      `---`,
      `• Tiền cọc đang giữ: ${formatCurrency(depositHeld)}`,
      `• Công nợ tồn đọng: - ${formatCurrency(debt)}`,
      `• Khấu trừ / bồi thường: - ${formatCurrency(deduction)}`,
      ...(deduction > 0 && deductionReason.trim()
        ? [`  (Chi tiết: ${deductionReason.trim()})`]
        : []),
      `---`,
      settlementLine,
    ];

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(lines.join('\n'));
      }
      setCopiedSummary(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(false);
    }
  };

  const roomDisplay = currentTenancy ? currentTenancy.roomCode : contract.currentRoomCode || '---';

  return (
    <div
      className="contract-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="terminate-modal-title"
    >
      <div className="contract-modal terminate-modal">
        {/* Modal Header */}
        <div className="terminate-modal-header">
          <div>
            <h2
              id="terminate-modal-title"
              style={{ fontSize: '18px', fontWeight: 600, color: '#111827', margin: 0 }}
            >
              Thanh lý &amp; Quyết toán hợp đồng thuê
            </h2>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                marginTop: '4px',
                fontSize: '12.5px',
                color: '#64748b',
              }}
            >
              <span>Mã HĐ:</span>
              <strong style={{ color: '#0f172a' }}>{contract.contractNumber}</strong>
              <span className="badge-status-active" style={{ fontSize: '11px', padding: '1px 7px' }}>
                Đang hiệu lực
              </span>
              {earlyTerminationDays > 0 && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    padding: '1px 8px',
                    borderRadius: '999px',
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#92400e',
                  }}
                >
                  Chấm dứt trước hạn {earlyTerminationDays} ngày
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="contract-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            style={{ fontSize: '24px', lineHeight: 1, padding: '4px' }}
          >
            &times;
          </button>
        </div>

        {/* Modal Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (confirming) {
              void executeTermination();
            }
          }}
          noValidate
          style={{ display: 'flex', flexDirection: 'column' }}
        >
          <div className="terminate-modal-body">
            {errorMessage && (
              <div className="error-banner" role="alert" style={{ marginBottom: '14px' }}>
                {errorMessage}
              </div>
            )}

            {contractNotStartedYet && (
              <div
                className="terminate-callout terminate-callout-warning"
                role="alert"
                style={{ marginBottom: '14px' }}
              >
                Hợp đồng này có ngày nhận phòng là{' '}
                <strong>{formatDateDisplay(minEndedDate)}</strong> (chưa đến thời điểm hiệu lực).
                Hệ thống chưa cho phép thanh lý trước ngày nhận phòng.
              </div>
            )}

            <div className="terminate-layout">
              {/* LEFT COLUMN: Form inputs */}
              <div className="terminate-form-col">
                {/* Row 1: Ngày kết thúc thực tế + Tiền cọc đang giữ */}
                <div className="terminate-row-2">
                  <div>
                    <ContractDateInput
                      id="terminate-ended-at"
                      label="Ngày kết thúc thực tế"
                      value={endedAtDisplay}
                      required
                      requiredMark=" *"
                      min={minEndedDate}
                      disabled={submitting || contractNotStartedYet}
                      error={fieldErrors.endedAt}
                      onChange={(val) => {
                        setEndedAtDisplay(val);
                        setConfirming(false);
                        clearFieldError('endedAt');
                      }}
                    />
                    {!fieldErrors.endedAt && (
                      <span className="terminate-hint">
                        Từ {formatDateDisplay(minEndedDate)} đến hôm nay ({formatDateDisplay(maxEndedDate)})
                      </span>
                    )}
                  </div>

                  <div className="terminate-field">
                    <label className="terminate-label" htmlFor="terminate-deposit-held">
                      Tiền cọc thực tế đang giữ
                    </label>
                    <input
                      id="terminate-deposit-held"
                      type="text"
                      disabled
                      value={formatCurrency(depositHeld)}
                      className="terminate-input terminate-input-readonly"
                      style={{ fontWeight: 700, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
                    />
                    <span className="terminate-hint">
                      {depositHeld !== depositRequired
                        ? `Cọc cam kết trên HĐ: ${formatCurrency(depositRequired)}`
                        : 'Tiền cọc thực tế đã thu theo hợp đồng'}
                    </span>
                  </div>
                </div>

                {hasDepositShortfall && actualDepositHeld !== null && (
                  <div className="terminate-callout terminate-callout-warning" role="note">
                    <strong>Lưu ý đối chiếu cọc thực thu:</strong> Sổ thu chi hiện ghi nhận đã thu{' '}
                    <strong>{formatCurrency(actualDepositHeld)}</strong> (thấp hơn tiền cọc cam kết{' '}
                    <strong>{formatCurrency(depositRequired)}</strong>). Hệ thống tính quyết toán theo số tiền cọc thực tế đang giữ.
                  </div>
                )}

                {/* Row 2: Công nợ + Khấu trừ */}
                <div className="terminate-row-2">
                  <div className="terminate-field">
                    <div className="terminate-label-row">
                      <label className="terminate-label" htmlFor="terminate-debt-remaining">
                        Nợ tiền thuê / dịch vụ còn lại
                      </label>
                    </div>
                    <div className="terminate-money-wrap">
                      <VndMoneyInput
                        id="terminate-debt-remaining"
                        value={debtDigits}
                        placeholder="0"
                        allowNegative={false}
                        max={MAX_ROOM_PRICE}
                        disabled={submitting}
                        error={fieldErrors.debtRemaining}
                        className="terminate-input terminate-input-money"
                        onChange={(digits) => {
                          setDebtDigits(digits);
                          setConfirming(false);
                          clearFieldError('debtRemaining');
                        }}
                      />
                      <span className="terminate-money-suffix">đ</span>
                    </div>
                    {fieldErrors.debtRemaining ? (
                      <span id="terminate-debt-remaining-error" className="field-error-text">
                        {fieldErrors.debtRemaining}
                      </span>
                    ) : invoiceDebt > 0 && debt !== invoiceDebt ? (
                      <button
                        type="button"
                        className="terminate-link-btn"
                        style={{ alignSelf: 'flex-start' }}
                        disabled={submitting}
                        onClick={() => {
                          setDebtDigits(String(invoiceDebt));
                          setConfirming(false);
                          clearFieldError('debtRemaining');
                        }}
                      >
                        Đặt lại theo hóa đơn ({formatCurrency(invoiceDebt)})
                      </button>
                    ) : (
                      <span className="terminate-hint">
                        {invoiceDebt > 0
                          ? `Tổng hợp từ ${unpaidInvoices.length > 0 ? `${unpaidInvoices.length} hóa đơn chưa thu đủ` : 'hóa đơn chưa thanh toán'}`
                          : 'Tiền phòng, điện, nước, dịch vụ chưa thanh toán'}
                      </span>
                    )}
                  </div>

                  <div className="terminate-field">
                    <div className="terminate-label-row">
                      <label className="terminate-label" htmlFor="terminate-deduction-amount">
                        Khấu trừ / Bồi thường
                      </label>
                      <button
                        type="button"
                        className="terminate-link-btn"
                        onClick={handleToggleBreakdown}
                        disabled={submitting}
                      >
                        {useDeductionItems ? 'Nhập tổng nhanh' : '+ Chia chi tiết'}
                      </button>
                    </div>

                    {!useDeductionItems ? (
                      <div className="terminate-money-wrap">
                        <VndMoneyInput
                          id="terminate-deduction-amount"
                          value={deductionDigits}
                          placeholder="0"
                          allowNegative={false}
                          max={MAX_ROOM_PRICE}
                          disabled={submitting}
                          error={fieldErrors.deductionAmount}
                          className="terminate-input terminate-input-money"
                          onChange={(digits) => {
                            setDeductionDigits(digits);
                            setConfirming(false);
                            clearFieldError('deductionAmount');
                          }}
                        />
                        <span className="terminate-money-suffix">đ</span>
                      </div>
                    ) : (
                      <input
                        id="terminate-deduction-amount"
                        type="text"
                        disabled
                        value={formatCurrency(deduction)}
                        className="terminate-input terminate-input-readonly"
                        style={{ fontWeight: 700, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
                      />
                    )}
                    {fieldErrors.deductionAmount ? (
                      <span id="terminate-deduction-amount-error" className="field-error-text">
                        {fieldErrors.deductionAmount}
                      </span>
                    ) : useDeductionItems ? (
                      <span className="terminate-hint">
                        Tự động cộng tổng từ các hạng mục bên dưới
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Chi tiết các hóa đơn chưa thanh toán / thanh toán một phần */}
                {unpaidInvoices.length > 0 && (
                  <div className="terminate-unpaid-box" role="note">
                    <div className="terminate-label-row">
                      <span className="terminate-label" style={{ fontSize: '12.5px', color: '#92400e' }}>
                        Công nợ trích xuất từ hóa đơn ({unpaidInvoices.length})
                      </span>
                      <strong style={{ fontSize: '12.5px', color: '#b45309', fontVariantNumeric: 'tabular-nums' }}>
                        {formatCurrency(invoiceDebt)}
                      </strong>
                    </div>
                    <div className="terminate-unpaid-list">
                      {unpaidInvoices.map((inv) => (
                        <div key={inv.invoiceId} className="terminate-unpaid-item">
                          <div style={{ minWidth: 0 }}>
                            <strong style={{ color: '#0f172a' }}>
                              {inv.invoiceNumber || 'Hóa đơn'}
                            </strong>
                            {inv.periodFrom && inv.periodTo && (
                              <span style={{ color: '#64748b', marginLeft: '6px' }}>
                                ({formatDateDisplay(inv.periodFrom)} – {formatDateDisplay(inv.periodTo)})
                              </span>
                            )}
                            <span
                              className={`terminate-unpaid-badge ${
                                inv.paymentStatus === 'PARTIALLY_PAID' ? 'is-partial' : 'is-unpaid'
                              }`}
                            >
                              {inv.paymentStatus === 'PARTIALLY_PAID'
                                ? `Đã trả ${formatCurrency(inv.paidAmount)}`
                                : 'Chưa thanh toán'}
                            </span>
                          </div>
                          <strong style={{ color: '#b45309', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {formatCurrency(inv.remainingAmount)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Chế độ chia chi tiết hạng mục khấu trừ */}
                {useDeductionItems && (
                  <div className="terminate-breakdown">
                    <div className="terminate-label-row">
                      <span className="terminate-label" style={{ fontSize: '12.5px' }}>
                        Chi tiết các khoản khấu trừ
                      </span>
                      <button
                        type="button"
                        className="terminate-link-btn"
                        onClick={handleAddLineItem}
                        disabled={submitting}
                      >
                        + Thêm khoản
                      </button>
                    </div>

                    {deductionItems.map((item, idx) => (
                      <div key={item.id} className="terminate-breakdown-row">
                        <input
                          type="text"
                          className="terminate-input"
                          placeholder={`Khoản ${idx + 1} (VD: Sửa khóa cửa)`}
                          value={item.label}
                          disabled={submitting}
                          onChange={(e) => {
                            const next = deductionItems.map((row) =>
                              row.id === item.id ? { ...row, label: e.target.value } : row,
                            );
                            updateBreakdownItems(next);
                          }}
                        />
                        <div className="terminate-money-wrap">
                          <VndMoneyInput
                            id={`deduction-item-amount-${item.id}`}
                            value={item.amountDigits}
                            placeholder="0"
                            allowNegative={false}
                            max={MAX_ROOM_PRICE}
                            disabled={submitting}
                            ariaLabel={`Số tiền khoản khấu trừ ${idx + 1}`}
                            className="terminate-input terminate-input-money"
                            onChange={(digits) => {
                              const next = deductionItems.map((row) =>
                                row.id === item.id ? { ...row, amountDigits: digits } : row,
                              );
                              updateBreakdownItems(next);
                            }}
                          />
                          <span className="terminate-money-suffix">đ</span>
                        </div>
                        <button
                          type="button"
                          className="terminate-breakdown-remove"
                          onClick={() => handleRemoveLineItem(item.id)}
                          disabled={submitting}
                          aria-label={`Xóa khoản khấu trừ ${idx + 1}`}
                          title="Xóa khoản này"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Diễn giải lý do khấu trừ (khi deduction > 0) */}
                {deduction > 0 && (
                  <div className="terminate-field">
                    <label className="terminate-label" htmlFor="terminate-deduction-reason">
                      Lý do khấu trừ / bồi thường <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <input
                      id="terminate-deduction-reason"
                      type="text"
                      value={deductionReason}
                      onChange={(e) => {
                        setDeductionReason(e.target.value);
                        setDeductionReasonEdited(true);
                        setConfirming(false);
                        clearFieldError('deductionReason');
                      }}
                      placeholder="Ví dụ: Bồi thường hỏng thiết bị phòng, sửa khóa cửa, vệ sinh..."
                      disabled={submitting}
                      aria-invalid={!!fieldErrors.deductionReason}
                      className="terminate-input"
                    />
                    <div className="terminate-chips">
                      {DEDUCTION_REASON_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          className="terminate-chip"
                          disabled={submitting}
                          onClick={() => {
                            setDeductionReason((prev) => appendChipText(prev, chip));
                            setDeductionReasonEdited(true);
                            setConfirming(false);
                            clearFieldError('deductionReason');
                          }}
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                    {fieldErrors.deductionReason && (
                      <span className="field-error-text">{fieldErrors.deductionReason}</span>
                    )}
                  </div>
                )}

                {/* Lý do thanh lý hợp đồng */}
                <div className="terminate-field">
                  <label className="terminate-label" htmlFor="terminate-reason">
                    Lý do thanh lý hợp đồng <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <textarea
                    id="terminate-reason"
                    rows={2}
                    placeholder="Ví dụ: Hết hạn hợp đồng khách không gia hạn, chuyển công tác, chấm dứt trước hạn..."
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setConfirming(false);
                      clearFieldError('reason');
                    }}
                    disabled={submitting}
                    aria-invalid={!!fieldErrors.reason}
                    className="terminate-input"
                  />
                  <div className="terminate-chips">
                    {TERMINATION_REASON_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        className="terminate-chip"
                        disabled={submitting}
                        onClick={() => {
                          setReason(chip);
                          setConfirming(false);
                          clearFieldError('reason');
                        }}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                  {fieldErrors.reason && (
                    <span className="field-error-text">{fieldErrors.reason}</span>
                  )}
                </div>

                {/* Ghi nhận hoàn trả tiền cọc ngay vào Sổ thu chi (khi refundDue > 0) */}
                {refundDue > 0 && (
                  <div className="uc59-toggle-box">
                    <label className="uc59-toggle-label">
                      <input
                        type="checkbox"
                        checked={recordRefundNow}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRecordRefundNow(checked);
                          setConfirming(false);
                          if (checked) {
                            cashForm.setAmountInput(String(Math.round(refundDue)));
                          }
                        }}
                        disabled={submitting}
                      />
                      Ghi nhận hoàn trả tiền cọc ngay vào Sổ thu chi
                    </label>
                    {recordRefundNow && (
                      <DepositCashFields
                        form={cashForm}
                        isRefund
                        showDeductionHint={deduction > 0}
                        disabled={submitting}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: Sticky Contract Summary & Live Settlement Card */}
              <div className="terminate-summary-col">
                {/* Contract Snapshot */}
                <div className="terminate-contract-card">
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '11.5px' }}>
                      Khách thuê
                    </span>
                    <strong style={{ color: '#0f172a' }}>{contract.customerName}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '11.5px' }}>
                      Phòng hiện tại
                    </span>
                    <strong style={{ color: '#0369a1' }}>{roomDisplay}</strong>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '11.5px' }}>
                      Thời hạn hợp đồng
                    </span>
                    <span style={{ color: '#334155', fontWeight: 500 }}>
                      {formatDateDisplay(contract.startDate)} &rarr; {formatDateDisplay(contract.endDate)}
                    </span>
                  </div>
                </div>

                {/* Bảng Quyết toán tài chính (luôn hiển thị tức thì) */}
                <div className="terminate-settlement-card" aria-live="polite">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: '12px',
                        textTransform: 'uppercase',
                        color: '#475569',
                        letterSpacing: '0.04em',
                      }}
                    >
                      Bảng quyết toán tài chính
                    </span>
                    <span style={{ fontSize: '11px', color: '#94a3b8' }}>Cọc - Nợ - Khấu trừ</span>
                  </div>

                  <div className="terminate-settlement-line">
                    <span>Tiền cọc giữ:</span>
                    <strong style={{ color: '#0f172a' }}>{formatCurrency(depositHeld)}</strong>
                  </div>
                  <div className="terminate-settlement-line">
                    <span>Trừ Công nợ tồn đọng:</span>
                    <strong style={{ color: debt > 0 ? '#b45309' : '#64748b' }}>
                      - {formatCurrency(debt)}
                    </strong>
                  </div>
                  <div className="terminate-settlement-line">
                    <span>Trừ Khấu trừ / bồi thường:</span>
                    <strong style={{ color: deduction > 0 ? '#b45309' : '#64748b' }}>
                      - {formatCurrency(deduction)}
                    </strong>
                  </div>

                  <div className="terminate-settlement-total">
                    <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '13.5px' }}>
                      {refundDue > 0
                        ? 'Số tiền hoàn lại cho khách:'
                        : refundDue < 0
                          ? 'Số tiền khách cần thanh toán thêm:'
                          : 'Số tiền chênh lệch (tất toán đủ):'}
                    </span>
                    <span
                      data-testid="settlement-result-amount"
                      style={{
                        fontSize: '17px',
                        fontWeight: 800,
                        fontVariantNumeric: 'tabular-nums',
                        color: refundDue > 0 ? '#15803d' : refundDue < 0 ? '#dc2626' : '#475569',
                      }}
                    >
                      {refundDue > 0
                        ? `+ ${formatCurrency(refundDue)}`
                        : refundDue < 0
                          ? formatCurrency(Math.abs(refundDue))
                          : formatCurrency(0)}
                    </span>
                  </div>

                  {refundDue > 0 && (
                    <div className="terminate-callout terminate-callout-success">
                      ✓ Chủ nhà cần hoàn lại <strong>{formatCurrency(refundDue)}</strong> cho khách thuê sau khi chốt bàn giao.
                    </div>
                  )}
                  {refundDue < 0 && (
                    <div className="terminate-callout terminate-callout-danger">
                      ⚠️ Tổng công nợ &amp; khấu trừ vượt tiền cọc. Khách thuê cần thanh toán thêm{' '}
                      <strong>{formatCurrency(Math.abs(refundDue))}</strong> để hoàn tất tất toán.
                    </div>
                  )}
                  {refundDue === 0 && (
                    <div className="terminate-callout terminate-callout-info">
                      Hai bên không phát sinh khoản hoàn trả hay thu bù thêm.
                    </div>
                  )}

                  <button
                    type="button"
                    className="terminate-copy-btn"
                    onClick={() => void handleCopySummary()}
                    disabled={submitting}
                  >
                    {copiedSummary ? '✓ Đã sao chép tóm tắt quyết toán' : 'Sao chép tóm tắt gửi khách'}
                  </button>
                </div>

                {/* Irreversible Warning Banner */}
                <div className="terminate-callout terminate-callout-warning">
                  <strong>Lưu ý:</strong> Sau khi xác nhận thanh lý, hợp đồng chuyển sang{' '}
                  <strong>ĐÃ THANH LÝ (TERMINATED)</strong>, phòng <strong>{roomDisplay}</strong> tự động
                  chuyển về <strong>TRỐNG (VACANT)</strong> và không thể hoàn tác.
                </div>

                {/* Inline 2-step Confirmation Box */}
                {confirming && (
                  <div className="terminate-confirm-bar" role="alert">
                    <strong>Xác nhận lần cuối trước khi khóa hợp đồng:</strong>
                    <span>
                      Thanh lý <strong>{contract.contractNumber}</strong> (Phòng{' '}
                      <strong>{roomDisplay}</strong>) ngày <strong>{endedAtDisplay}</strong>.{' '}
                      {refundDue > 0
                        ? `Hoàn trả khách ${formatCurrency(refundDue)}.`
                        : refundDue < 0
                          ? `Khách cần thanh toán thêm ${formatCurrency(Math.abs(refundDue))}.`
                          : 'Tất toán cân bằng 0 đ.'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="contract-modal-footer">
            {confirming ? (
              <>
                <button
                  type="button"
                  className="contract-action-btn"
                  onClick={() => setConfirming(false)}
                  disabled={submitting}
                >
                  Quay lại chỉnh sửa
                </button>
                <button
                  type="submit"
                  className="contract-action-btn"
                  disabled={submitting || contractNotStartedYet}
                  style={{
                    background: '#dc2626',
                    borderColor: '#b91c1c',
                    color: 'white',
                    minWidth: '185px',
                    justifyContent: 'center',
                    fontWeight: 600,
                  }}
                >
                  {submitting ? 'Đang xử lý...' : '✓ Xác nhận thanh lý ngay'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="contract-action-btn"
                  onClick={onClose}
                  disabled={submitting}
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  className="contract-action-btn"
                  onClick={handlePrimaryClick}
                  disabled={submitting || contractNotStartedYet}
                  style={{
                    background: '#dc2626',
                    borderColor: '#b91c1c',
                    color: 'white',
                    minWidth: '170px',
                    justifyContent: 'center',
                    fontWeight: 600,
                  }}
                >
                  ✓ Xác nhận thanh lý
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
