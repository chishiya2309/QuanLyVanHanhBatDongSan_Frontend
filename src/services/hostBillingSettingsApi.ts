import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export type ProrateMode = 'ACTUAL_MONTH_DAYS' | 'THIRTY_DAY_MONTH';

export interface HostBillingSettings {
  invoiceDueDays: number;
  prorateMode: ProrateMode;
  autoDraft: boolean;
  updatedAt: string | null;
}

export interface UpdateHostBillingPayload {
  invoiceDueDays: number;
  prorateMode: ProrateMode;
  autoDraft: boolean;
}

export interface ProratePreview {
  monthlyRent: number;
  stayedDays: number;
  year: number;
  month: number;
  daysInMonth: number;
  actualMonthDaysAmount: number;
  thirtyDayMonthAmount: number;
}

export const BILLING_SETTINGS_ERRORS: Record<string, string> = {
  BILLING_DUE_DAYS_INVALID: 'Hạn thanh toán hóa đơn phải là số nguyên dương từ 1 đến 90 ngày.',
  BILLING_PRORATE_MODE_INVALID: 'Phương thức tính tiền ngày lẻ không hợp lệ.',
  BILLING_PRORATE_PREVIEW_INVALID: 'Tham số ví dụ tính ngày lẻ không hợp lệ.',
  FORBIDDEN: 'Bạn không có quyền truy cập chức năng cấu hình hệ thống.',
};

function translateError(code: string | undefined): string {
  if (!code) return 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';
  return BILLING_SETTINGS_ERRORS[code] || code;
}

export async function fetchHostBillingSettings(signal?: AbortSignal): Promise<HostBillingSettings> {
  const current = sessionGuard(() => !signal?.aborted);
  const response = await authenticatedFetch(
    `${base}/host/settings/billing`,
    { method: 'GET', headers: { Accept: 'application/json' }, signal, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return json.data as HostBillingSettings;
}

export async function updateHostBillingSettings(
  payload: UpdateHostBillingPayload,
): Promise<{ data: HostBillingSettings; message: string }> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/billing`,
    { method: 'PUT', headers, body: JSON.stringify(payload), cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return {
    data: json.data as HostBillingSettings,
    message: typeof json.message === 'string' ? json.message : 'Cập nhật cấu hình hóa đơn thành công',
  };
}

export async function resetHostBillingSettings(): Promise<{
  data: HostBillingSettings;
  message: string;
}> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({ Accept: 'application/json' });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/billing/reset`,
    { method: 'POST', headers, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return {
    data: json.data as HostBillingSettings,
    message: typeof json.message === 'string' ? json.message : 'Đã khôi phục cấu hình hóa đơn mặc định',
  };
}

export async function fetchProratePreview(
  monthlyRent: number,
  stayedDays: number,
  year: number,
  month: number,
): Promise<ProratePreview> {
  const current = sessionGuard();
  const params = new URLSearchParams({
    monthlyRent: String(monthlyRent),
    stayedDays: String(stayedDays),
    year: String(year),
    month: String(month),
  });
  const response = await authenticatedFetch(
    `${base}/host/settings/billing/prorate-preview?${params.toString()}`,
    { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return json.data as ProratePreview;
}
