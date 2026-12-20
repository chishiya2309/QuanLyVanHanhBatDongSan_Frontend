export const MIN_BILLING_CYCLE_MONTHS = 1;
export const MAX_BILLING_CYCLE_MONTHS = 60;
export const BILLING_CYCLE_PRESETS = [1, 3, 6, 12] as const;

export const BILLING_CYCLE_ERROR =
  'Chu kỳ thanh toán phải là số nguyên từ 1 đến 60 tháng';

export function parseBillingCycle(raw: string): { value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, error: 'Vui lòng nhập chu kỳ thanh toán' };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: BILLING_CYCLE_ERROR };
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < MIN_BILLING_CYCLE_MONTHS || num > MAX_BILLING_CYCLE_MONTHS) {
    return { value: null, error: BILLING_CYCLE_ERROR };
  }
  return { value: num };
}
