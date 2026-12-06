import { useCallback, useEffect, useState } from 'react';
import {
  fetchInvoiceDispatchHistory,
  InvoiceDispatchApiError,
} from '../services/invoiceDispatchApi';
import type { InvoiceDispatchHistoryItem } from '../types/invoiceDispatch';

const POLL_INTERVAL_MS = 4000;
const POLL_MAX_ATTEMPTS = 7;

function hasInProgressItems(items: InvoiceDispatchHistoryItem[]): boolean {
  return items.some(item => item.status === 'PENDING' || item.status === 'PROCESSING');
}

export function useInvoiceDispatchHistory(invoiceId: string | null, enabled: boolean) {
  const [loadedInvoiceId, setLoadedInvoiceId] = useState<string | null>(null);
  const [items, setItems] = useState<InvoiceDispatchHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [pollRunId, setPollRunId] = useState(0);
  const [polling, setPolling] = useState(false);

  useEffect(() => {
    if (!invoiceId || !enabled) return;
    const controller = new AbortController();

    async function run() {
      setLoading(true);
      setError('');
      setLoadedInvoiceId(invoiceId);
      try {
        const data = await fetchInvoiceDispatchHistory(invoiceId as string, controller.signal);
        if (controller.signal.aborted) return;
        setItems(data);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
        const msg =
          err instanceof InvoiceDispatchApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Không thể tải lịch sử gửi hóa đơn.';
        setError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void run();
    return () => controller.abort();
  }, [invoiceId, enabled, reloadToken]);

  useEffect(() => {
    if (!invoiceId || !enabled || pollRunId === 0) return;
    let cancelled = false;
    let attempts = 0;
    let timerId: number | null = null;
    const controller = new AbortController();

    async function tick() {
      if (cancelled || attempts >= POLL_MAX_ATTEMPTS) {
        setPolling(false);
        return;
      }
      attempts += 1;
      try {
        const data = await fetchInvoiceDispatchHistory(invoiceId as string, controller.signal);
        if (cancelled || controller.signal.aborted) return;
        setItems(data);
        setError('');
        if (!hasInProgressItems(data) && attempts > 1) {
          setPolling(false);
          return;
        }
      } catch {
        if (cancelled) return;
      }
      if (!cancelled && attempts < POLL_MAX_ATTEMPTS) {
        timerId = window.setTimeout(() => {
          void tick();
        }, POLL_INTERVAL_MS);
      } else {
        setPolling(false);
      }
    }

    timerId = window.setTimeout(() => {
      void tick();
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      controller.abort();
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [invoiceId, enabled, pollRunId]);

  const refresh = useCallback(() => {
    if (!invoiceId || !enabled) return;
    setReloadToken(prev => prev + 1);
  }, [invoiceId, enabled]);

  const startPostSendPolling = useCallback(() => {
    if (!invoiceId || !enabled) return;
    setReloadToken(prev => prev + 1);
    setPolling(true);
    setPollRunId(prev => prev + 1);
  }, [invoiceId, enabled]);

  const active = Boolean(invoiceId && enabled && loadedInvoiceId === invoiceId);

  return {
    items: active ? items : [],
    loading: active ? loading : false,
    error: active ? error : '',
    polling: active ? polling : false,
    refresh,
    startPostSendPolling,
  };
}
