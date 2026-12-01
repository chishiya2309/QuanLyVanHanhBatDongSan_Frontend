import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export interface HostNotificationSettings {
  billingReminderEnabled: boolean;
  newInvoiceNotificationEnabled: boolean;
  paymentReminderEnabled: boolean;
  paymentReminderDays: number;
  overdueAlertEnabled: boolean;
  emailEnabled: boolean;
  updatedAt: string | null;
}

export interface UpdateHostNotificationSettingsPayload {
  billingReminderEnabled: boolean;
  newInvoiceNotificationEnabled: boolean;
  paymentReminderEnabled: boolean;
  paymentReminderDays: number;
  overdueAlertEnabled: boolean;
  emailEnabled: boolean;
}

export const NOTIFICATION_SETTINGS_ERRORS: Record<string, string> = {
  PAYMENT_REMINDER_DAYS_INVALID: 'Số ngày nhắc thanh toán phải là số nguyên không âm (lớn hơn hoặc bằng 0).',
  FORBIDDEN: 'Bạn không có quyền truy cập chức năng cấu hình hệ thống.',
};

function translateError(code: string | undefined): string {
  if (!code) return 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';
  return NOTIFICATION_SETTINGS_ERRORS[code] || code;
}

export async function fetchHostNotificationSettings(
  signal?: AbortSignal,
): Promise<HostNotificationSettings> {
  const current = sessionGuard(() => !signal?.aborted);
  const response = await authenticatedFetch(
    `${base}/host/settings/notifications`,
    { method: 'GET', headers: { Accept: 'application/json' }, signal, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return json.data as HostNotificationSettings;
}

export async function updateHostNotificationSettings(
  payload: UpdateHostNotificationSettingsPayload,
): Promise<{ data: HostNotificationSettings; message: string }> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/notifications`,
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
    data: json.data as HostNotificationSettings,
    message:
      typeof json.message === 'string'
        ? json.message
        : 'Cập nhật cấu hình thông báo và kênh email thành công',
  };
}

export async function resetHostNotificationSettings(): Promise<{
  data: HostNotificationSettings;
  message: string;
}> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({ Accept: 'application/json' });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/notifications/reset`,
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
    data: json.data as HostNotificationSettings,
    message:
      typeof json.message === 'string'
        ? json.message
        : 'Đã khôi phục cấu hình thông báo và kênh email mặc định',
  };
}
