import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export const HOST_SETTINGS_PATH = '/host/settings';
export const isHostSettingsPath = (pathname: string) =>
  pathname === HOST_SETTINGS_PATH || pathname === `${HOST_SETTINGS_PATH}/`;

export interface HostBrandSettings {
  hostId: string;
  businessName: string;
  officeAddress: string | null;
  businessPhone: string;
  businessEmail: string;
  logoUrl: string | null;
  logoObjectKey: string | null;
  updatedAt: string | null;
}

export interface HostLogoUploadResult {
  logoUrl: string;
  logoObjectKey: string;
  previewUrl: string;
}

export interface UpdateHostBrandPayload {
  businessName: string;
  officeAddress: string;
  businessPhone: string;
  businessEmail: string;
  logoUrl: string | null;
  logoObjectKey: string | null;
  removeLogo: boolean;
}

export class HostBrandApiError extends Error {
  readonly code: string;
  readonly fieldErrors: Record<string, string>;

  constructor(message: string, code: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export const BRAND_ERROR_MESSAGES: Record<string, string> = {
  BRAND_NAME_REQUIRED: 'Tên đơn vị/chủ nhà là thông tin bắt buộc, không được để trống.',
  BRAND_NAME_INVALID: 'Tên đơn vị/chủ nhà không hợp lệ (tối đa 255 ký tự).',
  BRAND_OFFICE_ADDRESS_INVALID: 'Địa chỉ văn phòng không được vượt quá 1000 ký tự.',
  BRAND_CONTACT_INVALID: 'Email hoặc số điện thoại liên hệ không đúng định dạng.',
  BRAND_LOGO_INVALID: 'Tệp logo không hợp lệ. Vui lòng tải lên ảnh định dạng PNG/JPG/WEBP và dung lượng không vượt quá 2MB.',
  BRAND_CONTACT_DUPLICATE: 'Email hoặc số điện thoại kinh doanh đã được sử dụng bởi Host khác.',
  BRAND_LOGO_STORAGE_ERROR: 'Không thể tải lên tệp logo do lỗi kết nối dịch vụ lưu trữ. Vui lòng thử lại sau.',
  FORBIDDEN: 'Bạn không có quyền truy cập chức năng cấu hình hệ thống.',
};

function translateCode(code: string | undefined): string {
  if (!code) return 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';
  return BRAND_ERROR_MESSAGES[code] || code;
}

export async function fetchHostBrandSettings(signal?: AbortSignal): Promise<HostBrandSettings> {
  const current = sessionGuard(() => !signal?.aborted);
  const response = await authenticatedFetch(
    `${base}/host/settings/brand`,
    { method: 'GET', headers: { Accept: 'application/json' }, signal, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new HostBrandApiError(translateCode(code), code);
  }
  return json.data as HostBrandSettings;
}

export async function uploadHostBrandLogo(file: File): Promise<HostLogoUploadResult> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const formData = new FormData();
  formData.append('file', file);
  const headers = new Headers({ Accept: 'application/json' });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/brand/logo`,
    { method: 'POST', headers, body: formData, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new HostBrandApiError(translateCode(code), code);
  }
  return json.data as HostLogoUploadResult;
}

export async function updateHostBrandSettings(
  payload: UpdateHostBrandPayload,
): Promise<{ data: HostBrandSettings; message: string }> {
  const current = sessionGuard();
  const csrf = await getCsrfToken();
  const headers = new Headers({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}/host/settings/brand`,
    { method: 'PUT', headers, body: JSON.stringify(payload), cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    const rawFields = json && typeof json.fieldErrors === 'object' && json.fieldErrors !== null
      ? (json.fieldErrors as Record<string, string>)
      : {};
    const translatedFields: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawFields)) {
      translatedFields[k] = translateCode(v);
    }
    throw new HostBrandApiError(translateCode(code), code, translatedFields);
  }
  return {
    data: json.data as HostBrandSettings,
    message: typeof json.message === 'string' ? json.message : 'Cập nhật thông tin hiển thị thành công',
  };
}
