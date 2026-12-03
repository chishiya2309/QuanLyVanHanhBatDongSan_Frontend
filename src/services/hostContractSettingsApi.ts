import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export interface ContractReminderSettings {
  expiryThresholdDays: number;
  contractReminderEnabled: boolean;
  contractReminderDays: number[];
  updatedAt: string | null;
}

export interface UpdateContractReminderPayload {
  expiryThresholdDays: number;
  contractReminderEnabled: boolean;
  contractReminderDays: number[];
}

export const CONTRACT_SETTINGS_ERRORS: Record<string, string> = {
  CONTRACT_THRESHOLD_INVALID: 'Ngưỡng ngày đánh dấu sắp hết hạn phải là số nguyên dương từ 1 đến 365.',
  CONTRACT_REMINDER_DAYS_INVALID: 'Các mốc ngày nhắc nhở phải là các số nguyên dương phân biệt lớn hơn 0.',
  CONTRACT_REMINDER_DAYS_LIMIT_EXCEEDED: 'Chỉ được cấu hình tối đa 5 mốc ngày nhắc nhở.',
  CONTRACT_REMINDER_EXCEEDS_THRESHOLD: 'Mốc ngày gửi nhắc nhở không được lớn hơn ngưỡng ngày đánh dấu hợp đồng sắp hết hạn. Vui lòng điều chỉnh lại.',
  FORBIDDEN: 'Bạn không có quyền truy cập chức năng cấu hình hệ thống.',
};

function translateError(code: string | undefined): string {
  if (!code) return 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';
  return CONTRACT_SETTINGS_ERRORS[code] || code;
}

export async function fetchContractReminderSettings(
  signal?: AbortSignal,
): Promise<ContractReminderSettings> {
  const current = sessionGuard(() => !signal?.aborted);
  const response = await authenticatedFetch(
    `${base}/host/settings/contract-reminders`,
    { method: 'GET', headers: { Accept: 'application/json' }, signal, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return json.data as ContractReminderSettings;
}

export async function updateContractReminderSettings(
  payload: UpdateContractReminderPayload,
): Promise<{ data: ContractReminderSettings; message: string }> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/contract-reminders`,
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
    data: json.data as ContractReminderSettings,
    message: typeof json.message === 'string' ? json.message : 'Cập nhật cấu hình theo dõi và nhắc hợp đồng thành công',
  };
}

export async function resetContractReminderSettings(): Promise<{
  data: ContractReminderSettings;
  message: string;
}> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({ Accept: 'application/json' });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/contract-reminders/reset`,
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
    data: json.data as ContractReminderSettings,
    message: typeof json.message === 'string' ? json.message : 'Đã khôi phục cấu hình mặc định',
  };
}
