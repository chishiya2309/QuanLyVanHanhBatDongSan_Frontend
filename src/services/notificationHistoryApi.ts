import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export const NOTIFICATION_HISTORY_PATH = '/host/notifications/history';
export const isNotificationHistoryPath = (pathname: string) =>
  pathname === NOTIFICATION_HISTORY_PATH || pathname === `${NOTIFICATION_HISTORY_PATH}/`;

export type NotificationType =
  | 'NEW_INVOICE'
  | 'PAYMENT_DUE'
  | 'OVERDUE'
  | 'PAYMENT_CONFIRMED'
  | 'CONTRACT_EXPIRY'
  | 'BILLING_DUE'
  | 'MANUAL';

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  NEW_INVOICE: 'Hóa đơn mới',
  PAYMENT_DUE: 'Nhắc thanh toán',
  OVERDUE: 'Cảnh báo quá hạn',
  PAYMENT_CONFIRMED: 'Thanh toán thành công',
  CONTRACT_EXPIRY: 'Hợp đồng sắp hết hạn',
  BILLING_DUE: 'Đến kỳ lập hóa đơn',
  MANUAL: 'Thông báo thủ công',
};

export type DeliveryAggregateStatus = 'SUCCEEDED' | 'IN_PROGRESS' | 'FAILED';

export interface NotificationHistoryItem {
  id: string;
  type: string;
  title: string;
  createdAt: string;
  recipientCount: number;
  channels: string[];
  overallStatus: DeliveryAggregateStatus;
}

export interface NotificationHistoryPage {
  content: NotificationHistoryItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface RecipientDeliveryDetail {
  receiptId: string;
  customerId: string | null;
  customerName: string | null;
  email: string | null;
  hasAccount: boolean;
  readAt: string | null;
  inAppStatus: string | null;
  emailAttemptId: string | null;
  emailStatus: string | null;
  emailDeliveredAt: string | null;
  emailErrorReason: string | null;
  manualRetryCount: number;
}

export interface NotificationHistoryDetail {
  id: string;
  type: string;
  title: string;
  body: string;
  actionUrl: string | null;
  createdAt: string;
  recipients: RecipientDeliveryDetail[];
}

export interface DeliveryAttemptRetryResponse {
  attemptId: string;
  channel: string;
  status: string;
  scheduledAt: string;
  manualRetryCount: number;
  errorReason: string | null;
}

export interface NotificationHistoryFilter {
  fromDate?: string;
  toDate?: string;
  type?: NotificationType | '';
  customerId?: string;
  keyword?: string;
  page?: number;
  size?: 20 | 50;
}

const errorMap: Record<string, string> = {
  NOTIFICATION_NOT_FOUND: 'Không tìm thấy thông báo hoặc lượt gửi thuộc phạm vi quản lý của bạn.',
  DELIVERY_ATTEMPT_NOT_RETRYABLE: 'Chỉ có thể gửi lại các lượt gửi Email đang ở trạng thái thất bại.',
  INVALID_DATE_RANGE: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.',
  FORBIDDEN: 'Bạn không có quyền truy cập chức năng này.',
};

async function apiRequest<T>(path: string, method: 'GET' | 'POST', signal?: AbortSignal): Promise<T> {
  const current = sessionGuard(() => !signal?.aborted);
  const headers = new Headers({ Accept: 'application/json' });
  if (method === 'POST') {
    const csrf = await getCsrfToken();
    headers.set(csrf.headerName, csrf.token);
  }
  const response = await authenticatedFetch(
    `${base}${path}`,
    { method, headers, signal, cache: 'no-store' },
    { shouldSend: current },
  );
  const json = await response.json().catch(() => null);
  if (!current()) throw new DOMException('Yêu cầu đã hủy', 'AbortError');
  if (!response.ok || !json || typeof json !== 'object' || !('data' in json)) {
    const code = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(errorMap[code] || code || 'Không thể tải danh sách thông báo lúc này. Vui lòng thử lại sau');
  }
  return json.data as T;
}

export function fetchNotificationHistory(
  filter: NotificationHistoryFilter,
  signal?: AbortSignal,
): Promise<NotificationHistoryPage> {
  const params = new URLSearchParams();
  if (filter.fromDate) params.set('fromDate', filter.fromDate);
  if (filter.toDate) params.set('toDate', filter.toDate);
  if (filter.type) params.set('type', filter.type);
  if (filter.customerId) params.set('customerId', filter.customerId);
  if (filter.keyword?.trim()) params.set('keyword', filter.keyword.trim());
  params.set('page', String(filter.page ?? 0));
  params.set('size', String(filter.size ?? 20));
  return apiRequest<NotificationHistoryPage>(`/host/notifications/history?${params.toString()}`, 'GET', signal);
}

export function fetchNotificationHistoryDetail(
  notificationId: string,
  signal?: AbortSignal,
): Promise<NotificationHistoryDetail> {
  return apiRequest<NotificationHistoryDetail>(
    `/host/notifications/${encodeURIComponent(notificationId)}`,
    'GET',
    signal,
  );
}

export function retryFailedEmailAttempt(
  attemptId: string,
  signal?: AbortSignal,
): Promise<DeliveryAttemptRetryResponse> {
  return apiRequest<DeliveryAttemptRetryResponse>(
    `/host/notifications/delivery-attempts/${encodeURIComponent(attemptId)}/retry`,
    'POST',
    signal,
  );
}
