import { useCallback, useEffect, useState } from 'react';
import {
  approvePaymentProof,
  fetchProofComparisonCard,
  PaymentProofApprovalApiError,
  rejectPaymentProof,
} from '../services/paymentProofApprovalApi';
import type {
  ApproveProofPayload,
  ApproveProofResult,
  OverpaymentHandling,
  ProofComparisonCard,
  RejectProofResult,
} from '../types/paymentProofApproval';

export interface UseProofComparisonOptions {
  proofId: string | null;
  onApproved: (result: ApproveProofResult) => void;
  onRejected: (result: RejectProofResult) => void;
  onConflictRefresh: (code: string, message: string, shouldClose: boolean) => void;
}

export function useProofComparison({
  proofId,
  onApproved,
  onRejected,
  onConflictRefresh,
}: UseProofComparisonOptions) {
  const [card, setCard] = useState<ProofComparisonCard | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Flow 3a: Partial Payment
  const [editingAmount, setEditingAmount] = useState(false);
  const [actualAmountInput, setActualAmountInput] = useState('');

  // Flow 3b: Overpayment
  const [overpaymentHandling, setOverpaymentHandling] = useState<OverpaymentHandling | null>(null);
  const [overpaymentNote, setOverpaymentNote] = useState('');

  // Bank funding source selection
  const [selectedBankSourceId, setSelectedBankSourceId] = useState<string>('');

  // Flow 3c: Reject dialog
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);

  // Lightbox
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const resetLocalState = useCallback((nextCard: ProofComparisonCard | null) => {
    setEditingAmount(false);
    setActualAmountInput(nextCard ? String(nextCard.submittedAmount) : '');
    setOverpaymentHandling(null);
    setOverpaymentNote('');
    setSelectedBankSourceId(
      nextCard?.defaultBankSourceId ?? nextCard?.availableBankSources[0]?.id ?? '',
    );
    setActionError(null);
    setRejectDialogOpen(false);
    setLightboxOpen(false);
  }, []);

  useEffect(() => {
    if (!proofId) {
      void Promise.resolve().then(() => {
        setCard(null);
        setLoadError(null);
        resetLocalState(null);
      });
      return;
    }

    const controller = new AbortController();
    let active = true;
    void (async () => {
      setLoading(true);
      setLoadError(null);
      setActionError(null);
      try {
        const fetched = await fetchProofComparisonCard(proofId, controller.signal);
        if (!active) return;
        setCard(fetched);
        resetLocalState(fetched);
      } catch (err) {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setCard(null);
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin đối chiếu biên lai.',
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [proofId, resetLocalState]);

  const parsedActualAmount = (() => {
    if (!editingAmount) return null;
    const digitsOnly = actualAmountInput.replace(/[^\d]/g, '');
    if (!digitsOnly) return NaN;
    return Number(digitsOnly);
  })();

  const effectiveAmount = (() => {
    if (!card) return 0;
    if (editingAmount) {
      return parsedActualAmount != null && Number.isFinite(parsedActualAmount)
        ? parsedActualAmount
        : 0;
    }
    return card.submittedAmount;
  })();

  const isPartialMode = !!card && editingAmount && effectiveAmount > 0 && effectiveAmount < card.remainingAmount;
  const computedOverpayment = card && card.remainingAmount > 0 && effectiveAmount > card.remainingAmount
    ? effectiveAmount - card.remainingAmount
    : (card && !editingAmount && card.overpaymentDetected ? card.overpaymentAmount : 0);
  const isOverpaymentMode = computedOverpayment > 0;
  const previewRemainingAfterApproval = card
    ? Math.max(0, card.remainingAmount - Math.min(effectiveAmount, card.remainingAmount))
    : 0;

  const isAlreadySettled = !!card && card.remainingAmount <= 0;
  const isAlreadyProcessed = !!card && card.status !== 'PENDING_HOST_APPROVAL';

  const submitApprove = useCallback(async () => {
    if (!card || submitting) return;
    setActionError(null);

    const payload: ApproveProofPayload = {};
    if (selectedBankSourceId) {
      payload.fundingSourceId = selectedBankSourceId;
    }

    if (editingAmount) {
      if (parsedActualAmount == null || !Number.isInteger(parsedActualAmount) || parsedActualAmount <= 0) {
        setActionError('Số tiền thực nhận phải là số nguyên dương (VND).');
        return;
      }
      payload.actualReceivedAmount = parsedActualAmount;
    }

    if (isOverpaymentMode) {
      if (!overpaymentHandling) {
        setActionError('Vui lòng chọn phương án xử lý khoản tiền thừa trước khi xác nhận tất toán.');
        return;
      }
      if (overpaymentNote.trim().length > 500) {
        setActionError('Ghi chú xử lý tiền thừa không được vượt quá 500 ký tự.');
        return;
      }
      payload.overpaymentHandling = overpaymentHandling;
      if (overpaymentNote.trim()) {
        payload.overpaymentNote = overpaymentNote.trim();
      }
    }

    setSubmitting(true);
    try {
      const result = await approvePaymentProof(card.proofId, payload);
      onApproved(result);
    } catch (err) {
      if (err instanceof PaymentProofApprovalApiError) {
        if (err.code === 'PROOF_ALREADY_PROCESSED') {
          onConflictRefresh(err.code, err.message, true);
        } else if (err.code === 'INVOICE_ALREADY_SETTLED') {
          setActionError(err.message);
          onConflictRefresh(err.code, err.message, false);
        } else {
          setActionError(err.message);
        }
      } else {
        setActionError('Không thể xử lý lúc này do lỗi hệ thống. Vui lòng thử lại sau');
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    card,
    submitting,
    selectedBankSourceId,
    editingAmount,
    parsedActualAmount,
    isOverpaymentMode,
    overpaymentHandling,
    overpaymentNote,
    onApproved,
    onConflictRefresh,
  ]);

  const submitReject = useCallback(async (reason: string) => {
    if (!card || submitting) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setActionError('Vui lòng chọn hoặc nhập lý do từ chối biên lai.');
      return;
    }
    if (trimmed.length > 500) {
      setActionError('Lý do từ chối không được vượt quá 500 ký tự.');
      return;
    }
    setActionError(null);
    setSubmitting(true);
    try {
      const result = await rejectPaymentProof(card.proofId, { reason: trimmed });
      setRejectDialogOpen(false);
      onRejected(result);
    } catch (err) {
      if (err instanceof PaymentProofApprovalApiError) {
        if (err.code === 'PROOF_ALREADY_PROCESSED') {
          setRejectDialogOpen(false);
          onConflictRefresh(err.code, err.message, true);
        } else {
          setActionError(err.message);
        }
      } else {
        setActionError('Không thể xử lý lúc này do lỗi hệ thống. Vui lòng thử lại sau');
      }
    } finally {
      setSubmitting(false);
    }
  }, [card, submitting, onRejected, onConflictRefresh]);

  return {
    card,
    loading,
    loadError,
    actionError,
    submitting,
    editingAmount,
    setEditingAmount,
    actualAmountInput,
    setActualAmountInput,
    overpaymentHandling,
    setOverpaymentHandling,
    overpaymentNote,
    setOverpaymentNote,
    selectedBankSourceId,
    setSelectedBankSourceId,
    rejectDialogOpen,
    setRejectDialogOpen,
    lightboxOpen,
    setLightboxOpen,
    isPartialMode,
    isOverpaymentMode,
    computedOverpayment,
    previewRemainingAfterApproval,
    isAlreadySettled,
    isAlreadyProcessed,
    submitApprove,
    submitReject,
  };
}
