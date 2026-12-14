import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoomsPage } from '../src/components/properties/RoomsPage';
import { clearCsrfCache } from '../src/services/csrfClient';
import { createFloor } from '../src/services/propertiesApi';
import { failure, ok } from './apiMock';

const first = { id: 'f1', buildingId: 'b1', name: 'Tầng 1', level: 1, roomCount: 1 };
const draft = { name: 'Tầng 8', level: 8 };
const submit = () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^(Thêm tầng|Lưu thay đổi|Thử lại|Kiểm tra kết quả|Xác nhận)$/ }));
afterEach(() => { clearCsrfCache(); vi.restoreAllMocks(); });

async function openForm(edit: boolean, mode: '500' | 'lost' | 'unsent' | 'csrf') {
  const rows = [first];
  const writes: string[] = [];
  let fail = true;
  clearCsrfCache();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/csrf')) {
      if (mode === 'csrf' && fail) { fail = false; throw new TypeError('offline'); }
      return ok({ headerName: 'X-CSRF', token: 'test' });
    }
    if (url.endsWith('/buildings')) return ok([{ id: 'b1', name: 'Tòa nhà A', active: true }]);
    if (url.endsWith('/overview')) return ok({ buildingId: 'b1', buildingName: 'Tòa nhà A',
      floors: rows.map(f => ({ floorId: f.id, floorName: f.name, floorLevel: f.level, rooms: [] })) });
    if (init?.method === 'POST' || init?.method === 'PUT') {
      writes.push(init.method);
      const firstAttempt = fail;
      fail = false;
      if (firstAttempt && mode === '500') return failure(500, 'database error');
      if (firstAttempt && mode === 'unsent') throw new TypeError('network');
      const saved = { ...first, id: edit ? 'f1' : 'f8', ...JSON.parse(String(init.body)) };
      if (edit) rows[0] = saved;
      else rows.push(saved);
      if (firstAttempt && mode === 'lost') throw new TypeError('network');
      return ok(saved);
    }
    if (url.endsWith('/floors')) return ok(rows);
    return ok([]);
  }));
  render(<RoomsPage route={{ view: 'matrix', buildingId: 'b1' }} onNavigate={vi.fn()} onSessionExpired={vi.fn()} />);
  await screen.findByRole('button', { name: 'Sửa tầng' });
  fireEvent.click(screen.getByRole('button', { name: edit ? 'Sửa tầng' : '+ Thêm tầng' }));
  fireEvent.change(screen.getByLabelText('Tên tầng (*)'), { target: { value: edit ? 'Tầng 1 Mới' : draft.name } });
  if (!edit) fireEvent.change(screen.getByLabelText('Cấp tầng (*)'), { target: { value: '8' } });
  await waitFor(() => expect((screen.getByRole('dialog').querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  return { writes, rows };
}

describe('UC13_EXC_016', () => {
  it.each([false, true])('keeps the form after HTTP 500 and retries once (edit=%s)', async edit => {
    const { writes, rows } = await openForm(edit, '500');
    submit();
    await screen.findByText((edit ? 'Cập nhật' : 'Thêm') + ' tầng không thành công. Vui lòng thử lại sau');
    expect(rows).toEqual([first]);
    expect(screen.getByDisplayValue(edit ? 'Tầng 1 Mới' : 'Tầng 8')).toBeTruthy();
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes).toEqual(edit ? ['PUT', 'PUT'] : ['POST', 'POST']);
    expect(rows.at(-1)?.name).toBe(edit ? 'Tầng 1 Mới' : 'Tầng 8');
  });

  it.each([false, true])('checks a lost response without replaying (edit=%s)', async edit => {
    const { writes } = await openForm(edit, 'lost');
    submit();
    await screen.findByText(/Chưa thể xác nhận kết quả lưu/);
    act(() => { window.dispatchEvent(new Event('offline')); });
    act(() => { window.dispatchEvent(new Event('online')); });
    await screen.findByText(/Đã tìm thấy/);
    submit();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(writes).toEqual([edit ? 'PUT' : 'POST']);
  });

  it('allows retry only after a read confirms there is no matching floor', async () => {
    const { writes } = await openForm(false, 'unsent');
    submit();
    await screen.findByText('Kiểm tra kết quả');
    submit();
    await screen.findByText(/Chưa thấy thay đổi/);
    expect(writes).toEqual(['POST']);
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes).toEqual(['POST', 'POST']);
  });

  it('keeps the draft offline and on token fetch failure', async () => {
    const { writes } = await openForm(false, 'csrf');
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByText(/Bạn đang mất kết nối/)).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Thử lại'}).hasAttribute('disabled')).toBe(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.getByText(/Đã kết nối Internet/)).toBeTruthy();
    submit();
    await screen.findByText(/Không thể kết nối đến hệ thống/);
    expect(screen.queryByText(/CSRF/)).toBeNull();
    expect(writes).toEqual([]);
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes).toEqual(['POST']);
  });

  it('does not send a write if the browser is offline', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(createFloor('b1', draft)).rejects.toMatchObject({
      message: expect.stringMatching(/mất kết nối Internet/), outcomeUnknown: false,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('distinguishes a timeout before sending from one after dispatch', async () => {
    const timeout = new DOMException('timeout', 'TimeoutError');
    clearCsrfCache();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce(ok({ headerName: 'X-CSRF', token: 'test' })).mockRejectedValueOnce(timeout));
    await expect(createFloor('b1', draft)).rejects.toMatchObject({outcomeUnknown: false});
    await expect(createFloor('b1', draft)).rejects.toMatchObject({outcomeUnknown: true});
  });

  it.each([403, 502, 503])('hides technical details for %i', async status => {
    clearCsrfCache();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(ok({ headerName: 'X-CSRF', token: 'test' }))
      .mockResolvedValueOnce(failure(status, 'CSRF gateway detail')));
    await expect(createFloor('b1', draft)).rejects.toMatchObject({status, message: expect.stringMatching(
      status === 403 ? /Không thể xác nhận thao tác/ : /tạm thời gián đoạn/)});
  });
});
