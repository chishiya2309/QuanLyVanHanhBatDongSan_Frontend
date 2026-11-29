import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CashLedgerApiError,
  fetchManualCashInit,
  receiveDepositCash,
  receiveRentalDepositCash,
  refundCancelledDepositCash,
  refundSettlementDepositCash,
} from '../services/cashLedgerApi';
import type {
  DepositLedgerMethod,
  DepositLedgerMode,
  DepositPaymentPayload,
  ManualCashFundingSourceOption,
} from '../types/cashLedger';

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface UseDepositCashFormOptions {
  active: boolean;
  mode: DepositLedgerMode;
  defaultAmount?: number;
  maxAmount?: number;
}

export interface DepositCashFormState {
  sources: ManualCashFundingSourceOption[];
  loadingSources: boolean;
  sourcesError: string | null;
  sourceId: string;
  setSourceId: (id: string) => void;
  amountInput: string;
  setAmountInput: (value: string) => void;
  method: DepositLedgerMethod;
  setMethod: (method: DepositLedgerMethod) => void;
  occurredAt: string;
  setOccurredAt: (value: string) => void;
  note: string;
  setNote: (value: string) => void;
  allowedMethods: DepositLedgerMethod[];
  selectedSource: ManualCashFundingSourceOption | undefined;
  fieldError: string | null;
  submitError: string | null;
  submitting: boolean;
  maxDateTimeLocal: string;
  reset: (nextAmount?: number) => void;
  buildPayload: () => DepositPaymentPayload | null;
  submitStandalone: (targetId: string) => Promise<string | null>;
}

export function useDepositCashForm({
  active,
  mode,
  defaultAmount,
  maxAmount,
}: UseDepositCashFormOptions): DepositCashFormState {
  const [sources, setSources] = useState<ManualCashFundingSourceOption[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [sourcesError, setSourcesError] = useState<string | null>(null);

  const [sourceId, setSourceIdState] = useState('');
  const [amountInput, setAmountInput] = useState(defaultAmount && defaultAmount > 0 ? String(Math.round(defaultAmount)) : '');
  const [method, setMethod] = useState<DepositLedgerMethod>('CASH');
  const [occurredAt, setOccurredAt] = useState(() => toLocalDateTimeInput(new Date()));
  const [note, setNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const reset = useCallback((nextAmount?: number) => {
    setAmountInput(nextAmount && nextAmount > 0 ? String(Math.round(nextAmount)) : '');
    setOccurredAt(toLocalDateTimeInput(new Date()));
    setNote('');
    setFieldError(null);
    setSubmitError(null);
    setSubmitting(false);
    setIdempotencyKey(crypto.randomUUID());
  }, []);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingSources(true);
      setSourcesError(null);
      try {
        const init = await fetchManualCashInit(controller.signal);
        if (cancelled) return;
        setSources(init.fundingSources);
        if (init.fundingSources.length > 0) {
          setSourceIdState((prev) => {
            const exists = init.fundingSources.some((s) => s.id === prev);
            if (exists) return prev;
            const first = init.fundingSources[0];
            setMethod(first.type === 'BANK' ? 'BANK_TRANSFER' : 'CASH');
            return first.id;
          });
        }
      } catch (err: unknown) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setSourcesError(err instanceof Error ? err.message : 'Không thể tải danh sách nguồn tiền.');
      } finally {
        if (!cancelled) setLoadingSources(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [active]);

  const selectedSource = useMemo(
    () => sources.find((s) => s.id === sourceId),
    [sources, sourceId],
  );

  const allowedMethods = useMemo<DepositLedgerMethod[]>(() => {
    if (!selectedSource) return ['CASH', 'BANK_TRANSFER'];
    return selectedSource.type === 'CASH' ? ['CASH'] : ['BANK_TRANSFER', 'PAYOS'];
  }, [selectedSource]);

  const setSourceId = useCallback(
    (nextId: string) => {
      setSourceIdState(nextId);
      setFieldError(null);
      setSubmitError(null);
      const nextSource = sources.find((s) => s.id === nextId);
      if (nextSource) {
        setMethod(nextSource.type === 'CASH' ? 'CASH' : 'BANK_TRANSFER');
      }
    },
    [sources],
  );

  const buildPayload = useCallback((): DepositPaymentPayload | null => {
    setFieldError(null);
    setSubmitError(null);

    if (!sourceId) {
      setFieldError('Vui lòng chọn nguồn tiền đang hoạt động.');
      return null;
    }

    const parsedAmount = Number(amountInput.replace(/[^\d]/g, ''));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFieldError('Số tiền giao dịch phải lớn hơn 0 VND.');
      return null;
    }

    if (maxAmount !== undefined && maxAmount > 0 && parsedAmount > maxAmount) {
      setFieldError(
        mode === 'SETTLEMENT_REFUND' || mode === 'CANCELLED_DEPOSIT_REFUND'
          ? 'Số tiền hoàn trả vượt quá hạn mức cho phép.'
          : 'Số tiền thu cọc vượt quá hạn mức cọc của hợp đồng.',
      );
      return null;
    }

    if (!occurredAt) {
      setFieldError('Vui lòng chọn thời điểm giao dịch.');
      return null;
    }

    const occurredDate = new Date(occurredAt);
    if (Number.isNaN(occurredDate.getTime()) || occurredDate.getTime() > Date.now()) {
      setFieldError('Thời điểm giao dịch không hợp lệ (không được nằm trong tương lai).');
      return null;
    }

    if (selectedSource) {
      const mismatch =
        (selectedSource.type === 'CASH' && method !== 'CASH') ||
        (selectedSource.type === 'BANK' && method === 'CASH');
      if (mismatch) {
        setFieldError('Phương thức thanh toán không khớp với loại nguồn tiền đã chọn.');
        return null;
      }
    }

    const trimmedNote = note.trim();
    return {
      sourceId,
      amount: parsedAmount,
      method,
      occurredAt: occurredDate.toISOString(),
      ...(trimmedNote ? { note: trimmedNote } : {}),
      idempotencyKey,
    };
  }, [sourceId, amountInput, maxAmount, mode, occurredAt, selectedSource, method, note, idempotencyKey]);

  const submitStandalone = useCallback(
    async (targetId: string): Promise<string | null> => {
      if (submitting) return null;
      const payload = buildPayload();
      if (!payload) return null;

      setSubmitting(true);
      setSubmitError(null);
      try {
        const { idempotencyKey: key, ...body } = payload;
        const requestKey = key || idempotencyKey;
        const result =
          mode === 'DEPOSIT_RECEIPT'
            ? await receiveDepositCash(targetId, requestKey, body)
            : mode === 'RENTAL_RECEIPT'
              ? await receiveRentalDepositCash(targetId, requestKey, body)
              : mode === 'SETTLEMENT_REFUND'
                ? await refundSettlementDepositCash(targetId, requestKey, body)
                : await refundCancelledDepositCash(targetId, requestKey, body);
        return result.entryId;
      } catch (err: unknown) {
        if (err instanceof CashLedgerApiError) {
          setSubmitError(err.message);
        } else {
          setSubmitError('Không thể hoàn tất hạch toán tiền cọc. Vui lòng thử lại.');
        }
        return null;
      } finally {
        setSubmitting(false);
      }
    },
    [submitting, buildPayload, idempotencyKey, mode],
  );

  return {
    sources,
    loadingSources,
    sourcesError,
    sourceId,
    setSourceId,
    amountInput,
    setAmountInput,
    method,
    setMethod,
    occurredAt,
    setOccurredAt,
    note,
    setNote,
    allowedMethods,
    selectedSource,
    fieldError,
    submitError,
    submitting,
    maxDateTimeLocal: toLocalDateTimeInput(new Date()),
    reset,
    buildPayload,
    submitStandalone,
  };
}
