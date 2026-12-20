import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { NotificationInboxDrawer } from '../src/components/notifications/NotificationInboxDrawer';
import { NotificationHistoryPage } from '../src/components/notifications/NotificationHistoryPage';
import { ok } from './apiMock';

const message = {
  id: 'n1', title: 'Bảo trì tháng 6', type: 'MANUAL', createdAt: '2026-06-01T08:00:00Z',
  channels: ['EMAIL'], overallStatus: 'FAILED', recipientCount: 1, body: '<p>Kiểm tra đường điện</p>',
  receiptId: 'receipt', actionUrl: '/contracts', actionLabel: 'Mở hợp đồng',
};
const recipient = { receiptId: 'receipt', customerName: 'Minh', email: 'minh@example.org',
  emailAttemptId: 'attempt', emailStatus: 'FAILED', emailErrorReason: 'Timeout' };

function setup() {
  const preview = vi.fn(() => ok({ uniqueRecipientCount: 1, skippedNoContactCount: 0,
    recipients: [{ customerId: 'c1', fullName: 'Minh', hasEmail: true }] }));
  const send = vi.fn();
  const retry = vi.fn();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), location.origin).pathname.replace('/api/v1', '');
    switch (path) {
      case '/auth/csrf': return ok({ token: 'csrf', headerName: 'X-CSRF-TOKEN' });
      case '/customers': return ok({ content: [] });
      case '/buildings': return ok([]);
      case '/notifications/inbox':
      case '/host/notifications/history':
        return ok({ content: [message], page: 0, totalPages: 1, totalElements: 1, first: true, last: true });
      case '/notifications/receipts/receipt/read':
      case '/notifications/read-all':
        return ok({ unreadCount: 0, readAt: '2026-06-02T08:00:00Z' });
      case '/host/notifications/n1': return ok({ ...message, recipients: [recipient] });
      case '/host/notifications/delivery-attempts/attempt/retry':
        retry(init.method);
        return ok({ status: 'QUEUED', manualRetryCount: 1 });
      case '/host/notifications/manual/preview': return preview();
      case '/host/notifications/manual':
        send(JSON.parse(String(init.body)));
        return ok({ recipientCount: 1 });
      default: throw new Error(path);
    }
  });
  return { preview, send, retry };
}

it('filters delivery details and queues one retry for a failed email', async () => {
  const { retry } = setup();
  render(<NotificationHistoryPage />);
  fireEvent.click(await screen.findByText(message.title));
  await screen.findByText(/Lỗi Email: Timeout/);
  const search = screen.getByPlaceholderText(/Tìm tên/);
  fireEvent.change(search, { target: { value: 'unknown' } });
  expect(screen.queryByText('Gửi lại email')).toBeNull();
  fireEvent.change(search, { target: { value: 'MINH' } });
  fireEvent.click(screen.getByText('Gửi lại email'));
  await screen.findByText(/hàng đợi gửi lại/);
  expect(retry).toHaveBeenCalledWith('POST');
  expect(screen.queryByText('Gửi lại email')).toBeNull();
  expect(screen.getByText('Email: QUEUED')).toBeTruthy();
});

it('blocks empty audiences then sends the trimmed notification after a fresh preview', async () => {
  const { preview, send } = setup();
  preview.mockImplementationOnce(() => ok({ uniqueRecipientCount: 0, recipients: [] }));
  render(<NotificationHistoryPage />);
  await screen.findByText(message.title);
  fireEvent.click(screen.getByText('Tạo thông báo mới'));
  const submit = screen.getByRole('button', { name: 'Xác nhận gửi thông báo' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByPlaceholderText(/Ví dụ: Thông báo/), { target: { value: '  Bảo trì  ' } });
  fireEvent.change(screen.getByPlaceholderText(/Nhập nội dung/), { target: { value: '  Thứ hai  ' } });
  const check = screen.getByText(/Xem trước và kiểm tra/);
  fireEvent.click(check);
  await screen.findByText(/Không tìm thấy khách thuê nào/);
  expect(submit.disabled).toBe(true);
  fireEvent.click(check);
  await screen.findByText(/Sẽ gửi đến 1/);
  fireEvent.click(submit);
  await screen.findByText(/Gửi thông báo thành công/);
  expect(send).toHaveBeenCalledWith({ targetType: 'ALL_CUSTOMERS', targetId: null, title: 'Bảo trì', body: 'Thứ hai' });
});

it('marks an unread receipt before navigating from its detail', async () => {
  setup();
  const count = vi.fn();
  const navigate = vi.fn();
  const close = vi.fn();
  render(<NotificationInboxDrawer open userRole="CUSTOMER" onClose={close} onUnreadCountChange={count} onNavigate={navigate} />);
  fireEvent.click(await screen.findByText(message.title));
  await waitFor(() => expect(count).toHaveBeenCalledWith(0));
  expect(screen.getByText('Kiểm tra đường điện')).toBeTruthy();
  fireEvent.click(screen.getByText(message.actionLabel));
  expect(navigate).toHaveBeenCalledWith(message.actionUrl);
  expect(close).toHaveBeenCalledOnce();
});

it('clears the unread-only list after marking all read', async () => {
  setup();
  const count = vi.fn();
  render(<NotificationInboxDrawer open userRole="HOST" onClose={vi.fn()} onUnreadCountChange={count} />);
  await screen.findByText(message.title);
  fireEvent.click(screen.getByText('Chưa đọc'));
  await screen.findByText(message.title);
  fireEvent.click(screen.getByText('Đánh dấu tất cả là đã đọc'));
  await waitFor(() => expect(count).toHaveBeenCalledWith(0));
  expect(screen.queryByText(message.title)).toBeNull();
});
