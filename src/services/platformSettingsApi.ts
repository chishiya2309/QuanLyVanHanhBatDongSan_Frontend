import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export const PLATFORM_SETTINGS_PATH = '/admin/platform-settings';
export const isPlatformSettingsPath = (pathname: string) =>
  pathname === PLATFORM_SETTINGS_PATH || pathname === `${PLATFORM_SETTINGS_PATH}/`;

export type SettingType = 'STRING' | 'INTEGER' | 'BOOLEAN' | 'JSON';

export interface PlatformSettingItem {
  key: string;
  value: string;
  defaultValue: string;
  type: SettingType;
  description: string | null;
  updatedByAccountId: string | null;
  updatedByLoginName: string | null;
  updatedAt: string;
}

export const PLATFORM_SETTINGS_ERRORS: Record<string, string> = {
  FORBIDDEN: 'Bạn không có quyền truy cập vào chức năng cấu hình nền tảng.',
  PLATFORM_SETTING_NOT_FOUND: 'Tham số cấu hình không tồn tại trong hệ thống.',
  PLATFORM_SETTING_VALUE_INVALID: 'Giá trị nhập vào không đúng định dạng hoặc vượt miền cho phép của tham số cấu hình.',
};

function translateError(code: string | undefined): string {
  if (!code) return 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';
  return PLATFORM_SETTINGS_ERRORS[code] || code;
}

export async function fetchPlatformSettings(
  filter: { keyword?: string; type?: SettingType | '' } = {},
  signal?: AbortSignal,
): Promise<PlatformSettingItem[]> {
  const current = sessionGuard(() => !signal?.aborted);
  const params = new URLSearchParams();
  if (filter.keyword && filter.keyword.trim()) {
    params.set('keyword', filter.keyword.trim());
  }
  if (filter.type) {
    params.set('type', filter.type);
  }
  const query = params.toString();
  const response = await authenticatedFetch(
    `${base}/admin/platform-settings${query ? `?${query}` : ''}`,
    { method: 'GET', headers: { Accept: 'application/json' }, signal, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return json.data as PlatformSettingItem[];
}

export async function updatePlatformSetting(
  key: string,
  value: string,
): Promise<{ data: PlatformSettingItem; message: string }> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/admin/platform-settings/${encodeURIComponent(key)}`,
    { method: 'PUT', headers, body: JSON.stringify({ value }), cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(translateError(code));
  }
  return {
    data: json.data as PlatformSettingItem,
    message: typeof json.message === 'string' ? json.message : 'Cập nhật tham số cấu hình nền tảng thành công',
  };
}

export async function resetPlatformSetting(
  key: string,
): Promise<{ data: PlatformSettingItem; message: string }> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({ Accept: 'application/json' });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/admin/platform-settings/${encodeURIComponent(key)}/reset`,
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
    data: json.data as PlatformSettingItem,
    message: typeof json.message === 'string' ? json.message : 'Đã khôi phục giá trị gốc của tham số',
  };
}
