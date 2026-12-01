import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export type RecipientTargetType = 'CUSTOMER' | 'ROOM' | 'BUILDING' | 'ALL_CUSTOMERS';

export interface RecipientSummary {
  customerId: string;
  fullName: string;
  email: string | null;
  hasInApp: boolean;
  hasEmail: boolean;
}

export interface ManualNotificationPreviewResponse {
  uniqueRecipientCount: number;
  skippedNoContactCount: number;
  recipients: RecipientSummary[];
}

export interface ManualNotificationSendResponse {
  notificationId: string;
  recipientCount: number;
  skippedNoContactCount: number;
  createdAt: string;
}

export interface SendManualNotificationPayload {
  targetType: RecipientTargetType;
  targetId: string | null;
  title: string;
  body: string;
}

const errorMessages: Record<string, string> = {
  NOTIFICATION_CONTENT_INVALID: 'Tiêu đề (tối đa 255 ký tự) và nội dung (tối đa 5000 ký tự) không được để trống.',
  NOTIFICATION_TARGET_NOT_FOUND: 'Không tìm thấy đối tượng nhận thông báo trong phạm vi quản lý của bạn.',
  NOTIFICATION_RECIPIENTS_EMPTY: 'Không tìm thấy khách thuê nào đang hoạt động trong phạm vi đã chọn.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
};

async function postManual<T>(path: string, payload: object, signal?: AbortSignal): Promise<T> {
  const current = sessionGuard(() => !signal?.aborted);
  const csrf = await getCsrfToken();
  const headers = new Headers({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  });
  headers.set(csrf.headerName, csrf.token);

  const response = await authenticatedFetch(
    `${base}${path}`,
    {
      method: 'POST',
      headers,
      signal,
      cache: 'no-store',
      body: JSON.stringify(payload),
    },
    { shouldSend: current },
  );

  const json = await response.json().catch(() => null);
  if (!current()) {
    throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  }
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const rawMsg = json && typeof json.message === 'string' ? json.message : '';
    const friendly = errorMessages[rawMsg] || rawMsg || 'Chưa thể xử lý yêu cầu gửi thông báo.';
    throw new Error(friendly);
  }
  return json.data as T;
}

export function previewManualNotification(
  targetType: RecipientTargetType,
  targetId: string | null,
  signal?: AbortSignal,
): Promise<ManualNotificationPreviewResponse> {
  return postManual<ManualNotificationPreviewResponse>(
    '/host/notifications/manual/preview',
    { targetType, targetId: targetType === 'ALL_CUSTOMERS' ? null : targetId },
    signal,
  );
}

export function sendManualNotification(
  payload: SendManualNotificationPayload,
  signal?: AbortSignal,
): Promise<ManualNotificationSendResponse> {
  return postManual<ManualNotificationSendResponse>(
    '/host/notifications/manual',
    {
      ...payload,
      targetId: payload.targetType === 'ALL_CUSTOMERS' ? null : payload.targetId,
    },
    signal,
  );
}
