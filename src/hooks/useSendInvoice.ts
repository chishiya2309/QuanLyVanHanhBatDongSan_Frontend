import { useCallback, useEffect, useState } from 'react';
import {
  fetchSendInvoicePreview,
  InvoiceDispatchApiError,
  sendInvoiceToCustomer,
} from '../services/invoiceDispatchApi';
import {
  CUSTOM_MESSAGE_MAX_LENGTH,
  type InvoiceDispatchChannel,
  type SendInvoiceDispatchResult,
  type SendInvoicePreview,
} from '../types/invoiceDispatch';

export interface SendInvoiceErrorState {
  message: string;
  code?: string;
  status?: number;
}

function toErrorState(err: unknown): SendInvoiceErrorState {
  if (err instanceof InvoiceDispatchApiError) {
    return { message: err.message, code: err.code, status: err.status };
  }
  if (err instanceof Error) {
    return { message: err.message };
  }
  return { message: 'Không thể tải thông tin gửi hóa đơn.' };
}

export function useSendInvoice(invoiceId: string | null) {
  const [loadedInvoiceId, setLoadedInvoiceId] = useState<string | null>(null);
  const [preview, setPreview] = useState<SendInvoicePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<SendInvoiceErrorState | null>(null);
  const [selectedChannels, setSelectedChannels] = useState<InvoiceDispatchChannel[]>([]);
  const [customMessage, setCustomMessage] = useState('');
  const [confirmPaidResend, setConfirmPaidResend] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<SendInvoiceErrorState | null>(null);
  const [channelError, setChannelError] = useState('');
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!invoiceId) return;
    const controller = new AbortController();

    async function run() {
      setLoading(true);
      setLoadError(null);
      setSubmitError(null);
      setChannelError('');
      setCustomMessage('');
      setConfirmPaidResend(false);
      setLoadedInvoiceId(invoiceId);
      try {
        const data = await fetchSendInvoicePreview(invoiceId as string, controller.signal);
        if (controller.signal.aborted) return;
        setPreview(data);
        const defaults: InvoiceDispatchChannel[] = [];
        if (data.channels.inApp.available && data.channels.inApp.defaultSelected) {
          defaults.push('IN_APP');
        }
        if (data.channels.email.available && data.channels.email.defaultSelected) {
          defaults.push('EMAIL');
        }
        setSelectedChannels(defaults);
        setCooldownSeconds(data.cooldownActive ? Math.max(0, Math.ceil(data.cooldownRemainingSeconds)) : 0);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
        setPreview(null);
        setLoadError(toErrorState(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void run();
    return () => controller.abort();
  }, [invoiceId, reloadToken]);

  useEffect(() => {
    if (!invoiceId || cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [invoiceId, cooldownSeconds]);

  const active = Boolean(invoiceId && loadedInvoiceId === invoiceId);
  const effectivePreview = active ? preview : null;
  const effectiveLoadError = active ? loadError : null;
  const effectiveSubmitError = active ? submitError : null;
  const effectiveCooldown = active ? cooldownSeconds : 0;
  const effectiveLoading = Boolean(invoiceId && (!active || loading));

  const toggleChannel = useCallback((channel: InvoiceDispatchChannel, checked: boolean) => {
    setChannelError('');
    setSubmitError(null);
    setSelectedChannels(current => {
      if (checked) {
        return current.includes(channel) ? current : [...current, channel];
      }
      return current.filter(item => item !== channel);
    });
  }, []);

  const updateCustomMessage = useCallback(
    (value: string) => {
      const limit = effectivePreview?.maxCustomMessageLength ?? CUSTOM_MESSAGE_MAX_LENGTH;
      setCustomMessage(value.slice(0, limit));
      setSubmitError(null);
    },
    [effectivePreview?.maxCustomMessageLength],
  );

  const submit = useCallback(async (): Promise<SendInvoiceDispatchResult | null> => {
    if (!invoiceId || !effectivePreview || submitting) return null;

    if (selectedChannels.length === 0) {
      setChannelError('Vui lòng chọn ít nhất một kênh gửi thông báo.');
      return null;
    }
    if (effectiveCooldown > 0) {
      setSubmitError({
        message: 'Vui lòng đợi tối thiểu 30 giây trước khi gửi lại hóa đơn này',
        code: 'INVOICE_SEND_RATE_LIMITED',
        status: 429,
      });
      return null;
    }
    if (effectivePreview.paidResendWarningRequired && !confirmPaidResend) {
      setSubmitError({
        message:
          effectivePreview.paidResendWarningMessage ??
          'Hóa đơn này đã thanh toán đầy đủ. Bạn có muốn gửi lại thông tin hóa đơn để khách đối chiếu không?',
        code: 'PAID_INVOICE_RESEND_CONFIRMATION_REQUIRED',
        status: 409,
      });
      return null;
    }

    setSubmitting(true);
    setSubmitError(null);
    setChannelError('');

    try {
      const trimmedMessage = customMessage.trim();
      const result = await sendInvoiceToCustomer(invoiceId, {
        channels: selectedChannels,
        customMessage: trimmedMessage ? trimmedMessage : undefined,
        confirmPaidResend: effectivePreview.paidResendWarningRequired ? confirmPaidResend : false,
      });
      return result;
    } catch (err) {
      const parsed = toErrorState(err);
      if (parsed.code === 'INVOICE_SEND_RATE_LIMITED') {
        setCooldownSeconds(prev => (prev > 0 ? prev : 30));
      }
      setSubmitError(parsed);
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [invoiceId, effectivePreview, submitting, selectedChannels, effectiveCooldown, confirmPaidResend, customMessage]);

  const retryLoad = useCallback(() => {
    if (!invoiceId) return;
    setReloadToken(prev => prev + 1);
  }, [invoiceId]);

  return {
    preview: effectivePreview,
    loading: effectiveLoading,
    loadError: effectiveLoadError,
    selectedChannels,
    customMessage,
    confirmPaidResend,
    cooldownSeconds: effectiveCooldown,
    submitting,
    submitError: effectiveSubmitError,
    channelError,
    toggleChannel,
    updateCustomMessage,
    setConfirmPaidResend,
    submit,
    retryLoad,
  };
}
