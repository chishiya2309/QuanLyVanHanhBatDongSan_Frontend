import { useCallback, useEffect, useState } from 'react';
import {
  InvoiceDispatchApiError,
  previewBatchSendInvoices,
  sendInvoicesBatch,
} from '../services/invoiceDispatchApi';
import {
  CUSTOM_MESSAGE_MAX_LENGTH,
  INVOICE_BATCH_SEND_LIMIT,
  type BatchSendPreview,
  type BatchSendResult,
} from '../types/invoiceDispatch';

function extractMessage(err: unknown, fallback: string): string {
  if (err instanceof InvoiceDispatchApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

export function useBatchSendInvoices(invoiceIds: string[], open: boolean) {
  const [loadedKey, setLoadedKey] = useState('');
  const [preview, setPreview] = useState<BatchSendPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState<BatchSendResult | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const idsKey = invoiceIds.slice(0, INVOICE_BATCH_SEND_LIMIT).join(',');

  useEffect(() => {
    if (!open || !idsKey) return;
    const ids = idsKey.split(',').filter(Boolean);
    const controller = new AbortController();

    async function run() {
      setLoading(true);
      setLoadError('');
      setSubmitError('');
      setResult(null);
      setCustomMessage('');
      setLoadedKey(idsKey);
      try {
        const data = await previewBatchSendInvoices(ids, controller.signal);
        if (controller.signal.aborted) return;
        setPreview(data);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
        setPreview(null);
        setLoadError(extractMessage(err, 'Không thể kiểm tra danh sách hóa đơn gửi hàng loạt.'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void run();
    return () => controller.abort();
  }, [open, idsKey, reloadToken]);

  const active = Boolean(open && idsKey && loadedKey === idsKey);
  const effectivePreview = active ? preview : null;
  const effectiveLoading = Boolean(open && idsKey && (!active || loading));

  const updateCustomMessage = useCallback(
    (value: string) => {
      const limit = effectivePreview?.maxCustomMessageLength ?? CUSTOM_MESSAGE_MAX_LENGTH;
      setCustomMessage(value.slice(0, limit));
      setSubmitError('');
    },
    [effectivePreview?.maxCustomMessageLength],
  );

  const submit = useCallback(async (): Promise<BatchSendResult | null> => {
    if (!effectivePreview || effectivePreview.eligibleCount === 0 || submitting) return null;
    setSubmitting(true);
    setSubmitError('');
    try {
      const trimmed = customMessage.trim();
      const targetIds = effectivePreview.eligibleItems.map(item => item.invoiceId);
      const response = await sendInvoicesBatch({
        invoiceIds: targetIds,
        customMessage: trimmed ? trimmed : undefined,
        includePaidInvoices: false,
      });
      setResult(response);
      return response;
    } catch (err) {
      setSubmitError(extractMessage(err, 'Không thể thực hiện gửi hóa đơn hàng loạt.'));
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [effectivePreview, submitting, customMessage]);

  const retryLoad = useCallback(() => {
    if (!idsKey) return;
    setReloadToken(prev => prev + 1);
  }, [idsKey]);

  return {
    preview: effectivePreview,
    loading: effectiveLoading,
    loadError: active ? loadError : '',
    customMessage,
    submitting,
    submitError: active ? submitError : '',
    result: active ? result : null,
    updateCustomMessage,
    submit,
    retryLoad,
  };
}
