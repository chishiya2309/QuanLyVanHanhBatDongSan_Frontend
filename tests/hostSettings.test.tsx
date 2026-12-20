import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HostSettingsPage } from '../src/components/settings/HostSettingsPage';
import { ok } from './apiMock';

const settings = {
  brand: { businessName: 'RentOps', businessEmail: 'info@example.org', businessPhone: '0901234567' },
  billing: { invoiceDueDays: 7, prorateMode: 'ACTUAL_MONTH_DAYS', autoDraft: false },
  notifications: { billingReminderEnabled: true, newInvoiceNotificationEnabled: true,
    paymentReminderEnabled: true, paymentReminderDays: 2, overdueAlertEnabled: true, emailEnabled: true },
  'contract-reminders': { contractReminderEnabled: true, expiryThresholdDays: 30, contractReminderDays: [7, 1] },
};

async function openSettings(tab?: RegExp) {
  const save = vi.fn((group: string, payload: unknown) => {
    if (!group) throw new Error('Missing settings group');
    return ok(payload);
  });
  const reset = vi.fn((group: keyof typeof settings) => ok(settings[group]));
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), location.origin).pathname;
    if (path.endsWith('/auth/csrf')) return ok({ token: 'csrf', headerName: 'X-CSRF-TOKEN' });
    const group = path.split('/host/settings/')[1]?.split('/')[0] as keyof typeof settings;
    if (!settings[group]) throw new Error(path);
    if (init.method === 'PUT') return save(group, JSON.parse(String(init.body)));
    if (path.endsWith('/reset')) return reset(group);
    return ok(settings[group]);
  });
  render(<HostSettingsPage />);
  await screen.findByDisplayValue('RentOps');
  if (tab) fireEvent.click(screen.getByRole('tab', { name: tab }));
  return { save, reset };
}
function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}
function change(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } });
}

it('rejects malformed business contacts before saving the corrected email', async () => {
  const { save } = await openSettings();
  const email = screen.getByDisplayValue('info@example.org');
  change(email, 'invalid');
  click('Lưu thay đổi');
  expect(screen.getByRole('alert').textContent).toContain('Email');
  expect(save).not.toHaveBeenCalled();
  change(email, 'support@example.org');
  click('Lưu thay đổi');
  await screen.findByRole('status');
  expect(save).toHaveBeenCalledWith('brand', expect.objectContaining({ businessEmail: 'support@example.org' }));
});

it('prevents duplicate reminders and saves milestones in descending order', async () => {
  const { save } = await openSettings(/Hợp đồng/);
  const input = await screen.findByPlaceholderText(/Nhập số ngày/);
  change(input, '7');
  click('Thêm mốc');
  expect(screen.getByRole('alert').textContent).toContain('đã tồn tại');
  change(input, '15');
  click('Thêm mốc');
  click('Lưu cấu hình');
  await screen.findByRole('status');
  expect(save).toHaveBeenCalledWith('contract-reminders', {
    ...settings['contract-reminders'], contractReminderDays: [15, 7, 1],
  });
  click('Khôi phục mặc định');
  await screen.findByRole('status');
  expect(screen.queryByText('15 ngày')).toBeNull();
});

it('allows a 90-day due date, rejects 91 and can restore the default', async () => {
  const { save, reset } = await openSettings(/Hóa đơn/);
  const days = await screen.findByDisplayValue('7');
  change(days, '91');
  click('Lưu cấu hình');
  expect(screen.getByRole('alert').textContent).toContain('90');
  expect(save).not.toHaveBeenCalled();
  change(days, '90');
  click('Lưu cấu hình');
  await screen.findByRole('status');
  expect(save).toHaveBeenCalledWith('billing', { ...settings.billing, invoiceDueDays: 90 });
  click('Khôi phục mặc định');
  await screen.findByDisplayValue('7');
  expect(reset).toHaveBeenCalledWith('billing');
});

it('requires confirmation before disabling email and supports a due-day reminder', async () => {
  const { save } = await openSettings(/Thông báo/);
  change(await screen.findByDisplayValue('2'), '0');
  fireEvent.click(screen.getByRole('checkbox', { name: /kênh Email/ }));
  click('Lưu cấu hình');
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
  click('Xác nhận tắt Email');
  await screen.findByRole('status');
  expect(save).toHaveBeenCalledWith('notifications', { ...settings.notifications, paymentReminderDays: 0, emailEnabled: false });
  click('Khôi phục mặc định');
  await screen.findByDisplayValue('2');
});
