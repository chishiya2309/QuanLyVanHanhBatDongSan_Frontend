import { getCsrfToken } from './csrfClient';
import { authenticatedFetch, sessionGuard } from './sessionClient';

const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export interface InboxNotificationItem {
  receiptId: string;
  notificationId: string;
  title: string;
  excerpt: string;
  body: string;
  type: string;
  createdAt: string;
  readAt: string | null;
  actionUrl: string | null;
  actionLabel: string | null;
}

export interface InboxNotificationPage {
  content: InboxNotificationItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export interface MarkReadResponse {
  receiptId: string;
  readAt: string;
  unreadCount: number;
}

export interface MarkAllReadResponse {
  updatedCount: number;
  unreadCount: number;
}

async function inboxRequest<T>(path: string, method: 'GET' | 'PATCH', signal?: AbortSignal): Promise<T> {
  const current = sessionGuard(() => !signal?.aborted);
  const headers = new Headers({ Accept: 'application/json' });
  if (method !== 'GET') {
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
    const msg = json && typeof json.message === 'string' ? json.message : '';
    throw new Error(msg || 'Chưa thể tải hộp thư thông báo lúc này.');
  }
  return json.data as T;
}

export function fetchNotificationInbox(
  unreadOnly = false,
  page = 0,
  size = 20,
  signal?: AbortSignal,
): Promise<InboxNotificationPage> {
  const params = new URLSearchParams({
    unreadOnly: String(unreadOnly),
    page: String(page),
    size: String(size),
  });
  return inboxRequest<InboxNotificationPage>(`/notifications/inbox?${params.toString()}`, 'GET', signal);
}

export function fetchUnreadNotificationCount(signal?: AbortSignal): Promise<UnreadCountResponse> {
  return inboxRequest<UnreadCountResponse>('/notifications/unread-count', 'GET', signal);
}

export function markNotificationReceiptRead(
  receiptId: string,
  signal?: AbortSignal,
): Promise<MarkReadResponse> {
  return inboxRequest<MarkReadResponse>(
    `/notifications/receipts/${encodeURIComponent(receiptId)}/read`,
    'PATCH',
    signal,
  );
}

export function markAllNotificationsRead(signal?: AbortSignal): Promise<MarkAllReadResponse> {
  return inboxRequest<MarkAllReadResponse>('/notifications/read-all', 'PATCH', signal);
}
