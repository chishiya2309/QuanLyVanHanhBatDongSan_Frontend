import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { authenticatedFetch } from '../src/services/sessionClient';
import { getCsrfToken } from '../src/services/csrfClient';
import * as billing from '../src/services/hostBillingSettingsApi';
import * as brand from '../src/services/hostBrandSettingsApi';
import * as contract from '../src/services/hostContractSettingsApi';
import * as settings from '../src/services/hostNotificationSettingsApi';
import * as platform from '../src/services/platformSettingsApi';
import * as inbox from '../src/services/notificationInboxApi';
import * as history from '../src/services/notificationHistoryApi';
import * as manual from '../src/services/manualNotificationApi';
import { ok, failure } from './apiMock';

vi.mock('../src/services/sessionClient', () => ({
  authenticatedFetch: vi.fn(), sessionGuard: (guard = () => true) => guard,
}));
vi.mock('../src/services/csrfClient', () => ({ getCsrfToken: vi.fn() }));

const send = vi.mocked(authenticatedFetch);
beforeEach(() => {
  vi.mocked(getCsrfToken).mockResolvedValue({ headerName: 'X-Test', token: 'csrf' });
  send.mockImplementation(async () => ok({ id: 'test' }));
});
afterEach(() => { vi.resetAllMocks(); });

it.each([
  ['/host/settings/brand', () => brand.fetchHostBrandSettings()],
  ['/host/settings/billing', () => billing.fetchHostBillingSettings()],
  ['/host/settings/contract-reminders', () => contract.fetchContractReminderSettings()],
  ['/host/settings/notifications', () => settings.fetchHostNotificationSettings()],
  ['/admin/platform-settings?keyword=one+two', () => platform.fetchPlatformSettings({ keyword: ' one two ' })],
  ['/notifications/inbox?unreadOnly=true&page=0&size=20', () => inbox.fetchNotificationInbox(true)],
  ['/notifications/unread-count', () => inbox.fetchUnreadNotificationCount()],
  ['/host/notifications/history?keyword=A%26B&page=0&size=20', () => history.fetchNotificationHistory({ keyword: ' A&B ' })],
  ['/host/notifications/x%2Fy', () => history.fetchNotificationHistoryDetail('x/y')],
] as const)('TC-UC91-01 [EP] %s unwraps data but rejects missing envelopes', async (path, read) => {
  await expect(read()).resolves.toEqual({ id: 'test' });
  const [url, init] = send.mock.calls[0];
  expect(String(url).endsWith(path)).toBe(true);
  expect(init).toMatchObject({ method: 'GET', cache: 'no-store' });
  expect(getCsrfToken).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(new Response('not JSON'));
  await expect(read()).rejects.toThrow();
});

const billingPayload = { invoiceDueDays: 5, autoDraft: false, prorateMode: 'ACTUAL_MONTH_DAYS' as const };
const contractPayload = { expiryThresholdDays: 30, contractReminderEnabled: true, contractReminderDays: [7, 14] };
const notificationPayload = {
  billingReminderEnabled: true, newInvoiceNotificationEnabled: true, paymentReminderEnabled: true,
  paymentReminderDays: 3, overdueAlertEnabled: true, emailEnabled: false,
};
const brandPayload = {
  businessName: 'West', businessPhone: '0900000000', businessEmail: 'host@example.org',
  officeAddress: 'Main Road', logoUrl: null, logoObjectKey: null, removeLogo: true,
};

it.each([
  ['PUT', '/host/settings/billing', () => billing.updateHostBillingSettings(billingPayload), billingPayload],
  ['PUT', '/host/settings/contract-reminders', () => contract.updateContractReminderSettings(contractPayload), contractPayload],
  ['PUT', '/host/settings/notifications', () => settings.updateHostNotificationSettings(notificationPayload), notificationPayload],
  ['PUT', '/host/settings/brand', () => brand.updateHostBrandSettings(brandPayload), brandPayload],
  ['PUT', '/admin/platform-settings/a%2Fb', () => platform.updatePlatformSetting('a/b', '0'), { value: '0' }],
  ['POST', '/host/settings/billing/reset', () => billing.resetHostBillingSettings(), undefined],
  ['POST', '/host/settings/contract-reminders/reset', () => contract.resetContractReminderSettings(), undefined],
  ['POST', '/host/settings/notifications/reset', () => settings.resetHostNotificationSettings(), undefined],
  ['POST', '/admin/platform-settings/a%2Fb/reset', () => platform.resetPlatformSetting('a/b'), undefined],
  ['POST', '/host/notifications/delivery-attempts/a%2Fb/retry', () => history.retryFailedEmailAttempt('a/b'), undefined],
  ['PATCH', '/notifications/receipts/a%2Fb/read', () => inbox.markNotificationReceiptRead('a/b'), undefined],
  ['PATCH', '/notifications/read-all', () => inbox.markAllNotificationsRead(), undefined],
] as const)('TC-UC91-02 [EP] %s %s includes CSRF and rejects failed writes', async (method, path, write, payload) => {
  await write();
  const [url, init] = send.mock.calls[0];
  expect(String(url).endsWith(path)).toBe(true);
  expect(init?.method).toBe(method);
  expect(new Headers(init?.headers).get('X-Test')).toBe('csrf');
  expect(init?.body).toEqual(JSON.stringify(payload));
  send.mockResolvedValueOnce(failure(409, 'conflict'));
  await expect(write()).rejects.toThrow();
});

it('TC-UC66-01 [EP] clears stale target ids for broadcast preview and dispatch', async () => {
  await manual.previewManualNotification('ALL_CUSTOMERS', 'old');
  await manual.sendManualNotification({ targetType: 'ALL_CUSTOMERS', targetId: 'old', title: 'Notice', body: 'Text' });
  for (const [, init] of send.mock.calls) {
    expect(JSON.parse(String(init?.body))).toMatchObject({ targetType: 'ALL_CUSTOMERS', targetId: null });
  }
  send.mockResolvedValueOnce(failure(400, 'NOTIFICATION_CONTENT_INVALID'));
  await expect(manual.sendManualNotification({ targetType: 'ROOM', targetId: 'r', title: '', body: '' }))
    .rejects.toThrow(/255/);
});

it('TC-UC68-01 [BVA] ignores a stale inbox response after cancellation', async () => {
  const controller = new AbortController();
  const request = inbox.fetchNotificationInbox(false, 0, 1, controller.signal);
  controller.abort();
  await expect(request).rejects.toMatchObject({ name: 'AbortError' });
});

it('TC-UC89-01 [EP] uploads the original file with browser-managed multipart headers', async () => {
  const file = new File(['logo'], 'logo.png', { type: 'image/png' });
  await brand.uploadHostBrandLogo(file);
  const [, init] = send.mock.calls[0];
  expect((init?.body as FormData).get('file')).toEqual(file);
  expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
});

it('TC-UC90-01 [BVA] sends leap month and days stayed for prorating', async () => {
  await billing.fetchProratePreview(100, 29, 2024, 2);
  const url = new URL(String(send.mock.calls[0][0]), 'https://test.invalid');
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ year: '2024', month: '2', stayedDays: '29' });
});
