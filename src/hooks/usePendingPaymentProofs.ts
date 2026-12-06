import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approvePaymentProof,
  batchApprovePaymentProofs,
  fetchPendingPaymentProofs,
  PaymentProofApprovalApiError,
} from '../services/paymentProofApprovalApi';
import {
  MAX_BATCH_APPROVE_COUNT,
  type BatchApproveResult,
  type PendingProofFilters,
  type PendingProofItem,
  type PendingProofPage,
  type ProofMatchStatus,
} from '../types/paymentProofApproval';

export interface ToastNotice {
  id: string;
  kind: 'success' | 'error' | 'warning';
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const EMPTY_PAGE: PendingProofPage = {
  content: [],
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0,
};

export function usePendingPaymentProofs(externalRefreshSignal = 0) {
  const [filters, setFilters] = useState<PendingProofFilters>({ page: 0, size: 20 });
  const [data, setData] = useState<PendingProofPage>(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [quickApprovingId, setQuickApprovingId] = useState<string | null>(null);
  const [batchApproving, setBatchApproving] = useState(false);
  const [batchSummary, setBatchSummary] = useState<BatchApproveResult | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = useCallback((kind: ToastNotice['kind'], message: string) => {
    setToast({ id: `${Date.now()}-${Math.random()}`, kind, message });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);
  const dismissBatchSummary = useCallback(() => setBatchSummary(null), []);

  const refresh = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchPendingPaymentProofs(filters, controller.signal);
        if (!active) return;
        setData(result);
        const quickIds = new Set(
          result.content.filter((item) => item.canQuickApprove).map((item) => item.proofId),
        );
        setSelectedIds((prev) => prev.filter((id) => quickIds.has(id)));
      } catch (err) {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách biên lai chờ duyệt.',
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [filters, reloadNonce, externalRefreshSignal]);

  const quickApprovableItems = useMemo(
    () => data.content.filter((item) => item.canQuickApprove),
    [data.content],
  );

  const setMatchStatusFilter = useCallback((matchStatus?: ProofMatchStatus) => {
    setFilters((prev) => ({ ...prev, matchStatus, page: 0 }));
  }, []);

  const setBuildingFilter = useCallback((buildingId?: string) => {
    setFilters((prev) => ({ ...prev, buildingId, roomId: undefined, page: 0 }));
  }, []);

  const setRoomFilter = useCallback((roomId?: string) => {
    setFilters((prev) => ({ ...prev, roomId, page: 0 }));
  }, []);

  const setPage = useCallback((page: number) => {
    setFilters((prev) => ({ ...prev, page: Math.max(0, page) }));
  }, []);

  const toggleSelect = useCallback((item: PendingProofItem) => {
    if (!item.canQuickApprove) return;
    setSelectedIds((prev) => {
      if (prev.includes(item.proofId)) {
        return prev.filter((id) => id !== item.proofId);
      }
      if (prev.length >= MAX_BATCH_APPROVE_COUNT) {
        showToast('warning', `Chỉ được chọn tối đa ${MAX_BATCH_APPROVE_COUNT} biên lai mỗi lần duyệt nhanh.`);
        return prev;
      }
      return [...prev, item.proofId];
    });
  }, [showToast]);

  const toggleSelectAllQuickApprovable = useCallback(() => {
    const eligibleIds = quickApprovableItems
      .slice(0, MAX_BATCH_APPROVE_COUNT)
      .map((item) => item.proofId);
    setSelectedIds((prev) => (prev.length === eligibleIds.length && eligibleIds.length > 0 ? [] : eligibleIds));
  }, [quickApprovableItems]);

  const quickApproveSingle = useCallback(async (proofId: string) => {
    if (quickApprovingId || batchApproving) return;
    setQuickApprovingId(proofId);
    try {
      const result = await approvePaymentProof(proofId, {});
      showToast('success', result.message);
      refresh();
    } catch (err) {
      if (err instanceof PaymentProofApprovalApiError) {
        if (err.code === 'PROOF_ALREADY_PROCESSED' || err.code === 'INVOICE_ALREADY_SETTLED') {
          showToast('warning', err.message);
          refresh();
        } else {
          showToast('error', err.message);
        }
      } else {
        showToast('error', 'Không thể xử lý lúc này do lỗi hệ thống. Vui lòng thử lại sau');
      }
    } finally {
      setQuickApprovingId(null);
    }
  }, [quickApprovingId, batchApproving, showToast, refresh]);

  const batchApproveSelected = useCallback(async () => {
    if (selectedIds.length === 0 || batchApproving || quickApprovingId) return;
    setBatchApproving(true);
    try {
      const summary = await batchApprovePaymentProofs(selectedIds);
      setBatchSummary(summary);
      setSelectedIds([]);
      if (summary.failedCount === 0) {
        showToast('success', `Đã gạch nợ thành công ${summary.succeededCount} biên lai.`);
      } else if (summary.succeededCount > 0) {
        showToast(
          'warning',
          `Đã duyệt ${summary.succeededCount}/${summary.totalRequested} biên lai. Có ${summary.failedCount} biên lai cần kiểm tra lại.`,
        );
      } else {
        showToast('error', `Không có biên lai nào được duyệt (${summary.failedCount} mục gặp lỗi/xung đột).`);
      }
      refresh();
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'Không thể xử lý lúc này do lỗi hệ thống. Vui lòng thử lại sau',
      );
    } finally {
      setBatchApproving(false);
    }
  }, [selectedIds, batchApproving, quickApprovingId, showToast, refresh]);

  return {
    filters,
    data,
    loading,
    error,
    selectedIds,
    quickApprovableItems,
    quickApprovingId,
    batchApproving,
    batchSummary,
    toast,
    showToast,
    dismissToast,
    dismissBatchSummary,
    refresh,
    setMatchStatusFilter,
    setBuildingFilter,
    setRoomFilter,
    setPage,
    toggleSelect,
    toggleSelectAllQuickApprovable,
    quickApproveSingle,
    batchApproveSelected,
  };
}
