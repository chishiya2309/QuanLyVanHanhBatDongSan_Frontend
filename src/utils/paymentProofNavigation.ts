export const paymentProofsPath = '/payment-proofs';

export interface PaymentProofRoute {
  proofId?: string;
}

export function parsePaymentProofRoute(pathname: string, search: string): PaymentProofRoute | null {
  const normalized = pathname.replace(/\/+$/, '');
  if (normalized !== paymentProofsPath) return null;
  const params = new URLSearchParams(search);
  const proofId = params.get('proofId')?.trim();
  return proofId ? { proofId } : {};
}

export function paymentProofUrl(proofId?: string): string {
  if (!proofId) return paymentProofsPath;
  return `${paymentProofsPath}?proofId=${encodeURIComponent(proofId)}`;
}

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export function formatVnd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  return vndFormatter.format(amount);
}

export function formatProofDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}
