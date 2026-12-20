import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PlatformSettingsForbidden, PlatformSettingsPage } from '../src/components/admin/PlatformSettingsPage';
import { EditPlatformSettingModal } from '../src/components/admin/EditPlatformSettingModal';
import * as api from '../src/services/platformSettingsApi';

const setting: api.PlatformSettingItem = {
  key: 'platform.upload.max_file_size_mb', type: 'INTEGER', value: '20', defaultValue: '10',
  description: 'Upload limit', updatedByAccountId: null, updatedByLoginName: null, updatedAt: '2026-01-01T00:00:00Z',
};

it('filters the platform list and only commits the server response after a successful save', async () => {
  const fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).endsWith('/auth/csrf')) {
      return Response.json({ data: { token: 'csrf', headerName: 'X-CSRF-TOKEN' } });
    }
    if (init?.method === 'PUT') {
      return Response.json({ data: { ...setting, value: '100' }, message: 'Saved' });
    }
    return Response.json({ data: [setting] });
  });
  vi.stubGlobal('fetch', fetch);
  render(<PlatformSettingsPage />);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' upload ' } });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'INTEGER' } });
  fireEvent.click(await screen.findByText('Chỉnh sửa'));
  expect(String(fetch.mock.calls[0][0])).toContain('?keyword=upload&type=INTEGER');
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '100' } });
  fireEvent.click(screen.getByText('Lưu thay đổi'));
  await screen.findByText('Saved');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('100')).toBeTruthy();
  const write = fetch.mock.calls.find(([, options]) => options?.method === 'PUT');
  expect(String(write?.[0])).toContain(setting.key);
  expect(JSON.parse(String(write?.[1]?.body))).toEqual({ value: '100' });
});

it.each([
  ['INTEGER', setting.key, '101', /100 MB/],
  ['INTEGER', setting.key, '1.1', /số nguyên/],
  ['INTEGER', 'platform.session.timeout_minutes', '4', /10080/],
  ['INTEGER', 'platform.subscription.grace_period_days', '-1', /60 ngày/],
  ['JSON', 'metadata', '{', /cú pháp/],
  ['JSON', 'metadata', 'null', /Object/],
  ['STRING', 'name', 'x'.repeat(2001), /2000/],
] as const)('rejects an invalid %s for %s before saving', (type, key, value, message) => {
  const save = vi.spyOn(api, 'updatePlatformSetting');
  render(<EditPlatformSettingModal setting={{ ...setting, type, key }} onClose={vi.fn()} onSaved={vi.fn()} />);
  const input = screen.getByLabelText('Giá trị cấu hình');
  fireEvent.change(input, { target: { value } });
  fireEvent.click(screen.getByText('Lưu thay đổi'));
  expect(screen.getByRole('alert').textContent).toMatch(message);
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Điền giá trị gốc'));
  expect(screen.queryByRole('alert')).toBeNull();
  expect((input as HTMLInputElement).value).toBe(setting.defaultValue);
});

it('retains unsaved boolean edits on failure and restores the persisted default on explicit reset', async () => {
  const original = { ...setting, type: 'BOOLEAN' as const, value: 'false', defaultValue: 'true' };
  const updated = { ...original, value: 'true' };
  const save = vi.spyOn(api, 'updatePlatformSetting').mockRejectedValue(new Error('write failed'));
  vi.spyOn(api, 'resetPlatformSetting').mockRejectedValueOnce(new Error('reset failed'))
    .mockResolvedValueOnce({ data: updated, message: 'restored' });
  const onSaved = vi.fn();
  render(<EditPlatformSettingModal setting={original} onClose={vi.fn()} onSaved={onSaved} />);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Lưu thay đổi'));
  await screen.findByText('write failed');
  expect(save).toHaveBeenCalledWith(original.key, 'true');
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByText('Khôi phục ngay'));
  await screen.findByText('reset failed');
  expect(onSaved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Khôi phục ngay'));
  await screen.findByText('Khôi phục ngay');
  expect(onSaved).toHaveBeenCalledWith(updated, 'restored');
});

it('renders a failed settings read and lets a forbidden user return to overview', async () => {
  vi.spyOn(api, 'fetchPlatformSettings').mockRejectedValue(new Error('read failed'));
  const { rerender } = render(<PlatformSettingsPage />);
  await screen.findByText('read failed');
  const back = vi.fn();
  rerender(<PlatformSettingsForbidden onOverview={back} />);
  fireEvent.click(screen.getByRole('button'));
  expect(back).toHaveBeenCalledOnce();
});
