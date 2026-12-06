import { AuthApiError } from './authErrors';
import { invoiceRequest } from './invoiceApi';
import type {
  BatchSendPayload,
  BatchSendPreview,
  BatchSendResult,
  InvoiceDispatchHistoryItem,
  SendInvoiceDispatchResult,
  SendInvoicePayload,
  SendInvoicePreview,
} from '../types/invoiceDispatch';

export class InvoiceDispatchApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'InvoiceDispatchApiError';
    this.status = status;
    this.code = code;
  }
}

async function runDispatchRequest<T>(
  path: string,
  method: 'GET' | 'POST',
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  try {
    return await invoiceRequest<T>(path, signal, body, undefined, method);
  } catch (err) {
    if (err instanceof AuthApiError) {
      throw new InvoiceDispatchApiError(err.status, err.message, err.code);
    }
    throw err;
  }
}

export function fetchSendInvoicePreview(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<SendInvoicePreview> {
  return runDispatchRequest<SendInvoicePreview>(
    `/invoices/host/${encodeURIComponent(invoiceId)}/send-preview`,
    'GET',
    undefined,
    signal,
  );
}

export function sendInvoiceToCustomer(
  invoiceId: string,
  payload: SendInvoicePayload,
  signal?: AbortSignal,
): Promise<SendInvoiceDispatchResult> {
  return runDispatchRequest<SendInvoiceDispatchResult>(
    `/invoices/host/${encodeURIComponent(invoiceId)}/send`,
    'POST',
    payload,
    signal,
  );
}

export function previewBatchSendInvoices(
  invoiceIds: string[],
  signal?: AbortSignal,
): Promise<BatchSendPreview> {
  return runDispatchRequest<BatchSendPreview>(
    '/invoices/host/send/batch-preview',
    'POST',
    { invoiceIds },
    signal,
  );
}

export function sendInvoicesBatch(
  payload: BatchSendPayload,
  signal?: AbortSignal,
): Promise<BatchSendResult> {
  return runDispatchRequest<BatchSendResult>(
    '/invoices/host/send/batch',
    'POST',
    payload,
    signal,
  );
}

export async function fetchInvoiceDispatchHistory(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceDispatchHistoryItem[]> {
  const data = await runDispatchRequest<InvoiceDispatchHistoryItem[]>(
    `/invoices/host/${encodeURIComponent(invoiceId)}/dispatch-history`,
    'GET',
    undefined,
    signal,
  );
  return Array.isArray(data) ? data : [];
}
