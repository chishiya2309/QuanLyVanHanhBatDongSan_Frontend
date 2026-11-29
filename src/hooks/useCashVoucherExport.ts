import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CashLedgerApiError,
  exportCashVoucher,
  fetchCashVoucherBlob,
  fetchCashVoucherExportOptions,
  fetchCashVoucherPreviewBlob,
  previewCashVoucher,
} from '../services/cashLedgerApi';
import type {
  CashLedgerDirection,
  CashVoucherExportOptions,
  CashVoucherExportResult,
  CashVoucherFormat,
  CashVoucherTemplateType,
} from '../types/cashLedger';

export interface VoucherTargetEntry {
  id: string;
  direction: CashLedgerDirection;
  voucherCode?: string;
  origin?: string;
  transferId?: string;
  fromSourceName?: string;
  toSourceName?: string;
}

export interface UseCashVoucherExportState {
  target: VoucherTargetEntry | null;
  options: CashVoucherExportOptions | null;
  selectedVersionId: string;
  selectedFormat: CashVoucherFormat;
  loadingOptions: boolean;
  previewBusy: boolean;
  exportBusy: boolean;
  missingTemplate: boolean;
  error: string | null;
  previewObjectUrl: string | null;
  exportedResult: CashVoucherExportResult | null;
  exportedPdfObjectUrl: string | null;
}

export function useCashVoucherExport(
  onSessionExpired?: (message?: string) => void,
  onExportSuccess?: (result: CashVoucherExportResult) => void,
) {
  const [target, setTarget] = useState<VoucherTargetEntry | null>(null);
  const [options, setOptions] = useState<CashVoucherExportOptions | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<CashVoucherFormat>('PDF');
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [missingTemplate, setMissingTemplate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [exportedResult, setExportedResult] = useState<CashVoucherExportResult | null>(null);
  const [exportedPdfObjectUrl, setExportedPdfObjectUrl] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const urlsRef = useRef<string[]>([]);

  const revokeAllUrls = useCallback(() => {
    for (const url of urlsRef.current) {
      URL.revokeObjectURL(url);
    }
    urlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokeAllUrls();
    };
  }, [revokeAllUrls]);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (err instanceof CashLedgerApiError) {
        if (err.status === 401) {
          onSessionExpired?.(err.message);
          return;
        }
        if (err.status === 400 && err.message.includes('Chưa thiết lập mẫu biểu')) {
          setMissingTemplate(true);
        }
        setError(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : fallback);
    },
    [onSessionExpired],
  );

  const close = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    revokeAllUrls();
    setTarget(null);
    setOptions(null);
    setSelectedVersionId('');
    setSelectedFormat('PDF');
    setLoadingOptions(false);
    setPreviewBusy(false);
    setExportBusy(false);
    setMissingTemplate(false);
    setError(null);
    setPreviewObjectUrl(null);
    setExportedResult(null);
    setExportedPdfObjectUrl(null);
  }, [revokeAllUrls]);

  const open = useCallback(
    async (entry: VoucherTargetEntry) => {
      abortRef.current?.abort();
      revokeAllUrls();
      const controller = new AbortController();
      abortRef.current = controller;

      setTarget(entry);
      setOptions(null);
      setSelectedVersionId('');
      setSelectedFormat('PDF');
      setLoadingOptions(true);
      setPreviewBusy(false);
      setExportBusy(false);
      setMissingTemplate(false);
      setError(null);
      setPreviewObjectUrl(null);
      setExportedResult(null);
      setExportedPdfObjectUrl(null);

      try {
        const res = await fetchCashVoucherExportOptions(entry.id, controller.signal);
        if (controller.signal.aborted) return;
        setOptions(res);
        if (res.templates.length === 0) {
          setMissingTemplate(true);
          setError('Chưa thiết lập mẫu biểu tương ứng. Vui lòng kiểm tra cấu hình mẫu biểu trước khi xuất');
        } else {
          const initialVersion = res.defaultTemplateVersionId || res.templates[0].templateVersionId;
          setSelectedVersionId(initialVersion);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        handleApiError(err, 'Không thể tải danh sách mẫu biểu.');
      } finally {
        if (!controller.signal.aborted) {
          setLoadingOptions(false);
        }
      }
    },
    [handleApiError, revokeAllUrls],
  );

  const preview = useCallback(async () => {
    if (!target || previewBusy || exportBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPreviewBusy(true);
    setError(null);
    try {
      const previewRes = await previewCashVoucher(
        target.id,
        { templateVersionId: selectedVersionId || undefined },
        controller.signal,
      );
      const objectUrl = await fetchCashVoucherPreviewBlob(previewRes.previewUrl, controller.signal);
      if (controller.signal.aborted) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      urlsRef.current.push(objectUrl);
      setPreviewObjectUrl(objectUrl);
      setExportedResult(null);
      setExportedPdfObjectUrl(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      handleApiError(err, 'Không thể xem trước chứng từ.');
    } finally {
      if (!controller.signal.aborted) {
        setPreviewBusy(false);
      }
    }
  }, [target, previewBusy, exportBusy, selectedVersionId, handleApiError]);

  const exportOfficial = useCallback(async () => {
    if (!target || previewBusy || exportBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setExportBusy(true);
    setError(null);
    try {
      const result = await exportCashVoucher(
        target.id,
        {
          templateVersionId: selectedVersionId || undefined,
          format: selectedFormat,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setExportedResult(result);
      setPreviewObjectUrl(null);

      if (result.format === 'PDF') {
        const blobRes = await fetchCashVoucherBlob(result.downloadUrl, true, controller.signal);
        if (controller.signal.aborted) {
          URL.revokeObjectURL(blobRes.objectUrl);
          return;
        }
        urlsRef.current.push(blobRes.objectUrl);
        setExportedPdfObjectUrl(blobRes.objectUrl);
      } else {
        setExportedPdfObjectUrl(null);
      }

      onExportSuccess?.(result);
    } catch (err) {
      if (controller.signal.aborted) return;
      handleApiError(err, 'Không thể xuất chứng từ.');
    } finally {
      if (!controller.signal.aborted) {
        setExportBusy(false);
      }
    }
  }, [target, previewBusy, exportBusy, selectedVersionId, selectedFormat, handleApiError, onExportSuccess]);

  const download = useCallback(async () => {
    if (!exportedResult) return;
    setError(null);
    try {
      const blobRes = await fetchCashVoucherBlob(exportedResult.downloadUrl, false);
      urlsRef.current.push(blobRes.objectUrl);
      const anchor = document.createElement('a');
      anchor.href = blobRes.objectUrl;
      anchor.download = exportedResult.fileName || blobRes.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      handleApiError(err, 'Không thể tải tệp chứng từ.');
    }
  }, [exportedResult, handleApiError]);

  const expectedTemplateType: CashVoucherTemplateType =
    options?.templateType ?? (target?.direction === 'IN' ? 'RECEIPT' : 'DISBURSEMENT');

  return {
    target,
    options,
    expectedTemplateType,
    selectedVersionId,
    setSelectedVersionId,
    selectedFormat,
    setSelectedFormat,
    loadingOptions,
    previewBusy,
    exportBusy,
    missingTemplate,
    error,
    previewObjectUrl,
    exportedResult,
    exportedPdfObjectUrl,
    open,
    close,
    preview,
    exportOfficial,
    download,
  };
}
