import type { InvoiceTransferInfo } from '../types/invoiceQuery';
import { invoiceRequest, publicInvoiceRequest } from './invoiceApi';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function vnd(value: string | null | undefined): bigint {
  const integer = /^(\d+)(?:\.0+)?$/.exec(value ?? '')?.[1];
  return integer ? BigInt(integer) : 0n;
}

export function formatVietQrAmount(value: string): string {
  return currency.format(vnd(value));
}

export type PaymentEntry = { invoiceId: string } | { token: string };

export type PublicPaymentInvoice = {
  invoiceNumber: string;
  roomCode: string;
  buildingName: string;
  maskedCustomerName: string | null;
  dueDate: string | null;
  remaining: string;
  displayStatus: string;
  pendingProofNotice: string | null;
  pendingProofAmount: string | null;
  transfer: InvoiceTransferInfo;
};

export type ReceiptResult = {
  status: 'MISMATCH_WARNING' | 'SUBMITTED';
  requiresConfirmation: boolean;
  message: string;
  proofId: string | null;
  matchStatus: 'EXACT_MATCH' | 'NEEDS_REVIEW' | 'NEEDS_MANUAL_CHECK';
  mismatchWarning: string | null;
};

const publicPath = (token: string) => '/public/pay/' + encodeURIComponent(token);

export function readPaymentToken(pathname: string): string | undefined {
  return /^\/pay\/([A-Za-z0-9_-]+)\/?$/.exec(pathname)?.[1];
}

export function fetchPublicPaymentInvoice(token: string, signal: AbortSignal) {
  return publicInvoiceRequest<PublicPaymentInvoice>(publicPath(token), signal);
}

function paymentRequest<T>(entry: PaymentEntry, suffix: string, signal: AbortSignal, body?: FormData) {
  if ('token' in entry) return publicInvoiceRequest<T>(publicPath(entry.token) + suffix, signal, body);
  return invoiceRequest<T>('/invoices/customer/' + encodeURIComponent(entry.invoiceId) + suffix, signal, body);
}

export function fetchVietQr(entry: PaymentEntry, amount: string | undefined, signal: AbortSignal) {
  const query = amount ? '?' + new URLSearchParams({ amount }) : '';
  return paymentRequest<InvoiceTransferInfo>(entry, '/vietqr' + query, signal);
}

export function submitReceipt(
  entry: PaymentEntry,
  receipt: { file: File; amount: string; replacePending: boolean; confirmMismatch: boolean },
  signal: AbortSignal,
) {
  const body = new FormData();
  body.set('file', receipt.file);
  body.set('amount', receipt.amount);
  if (receipt.replacePending) body.set('replacePending', 'true');
  if (receipt.confirmMismatch) body.set('confirmMismatch', 'true');
  return paymentRequest<ReceiptResult>(entry, 'token' in entry ? '/proofs' : '/payment-proofs', signal, body);
}
