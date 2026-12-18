import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DepositContractModal } from '../src/components/contracts/DepositContractModal';
import * as api from '../src/services/depositContractApi';
import { matchesRoom, roomTerms, sortRooms } from '../src/utils/roomSearch';

const room = { id: 'a', code: 'P101', name: 'Ban công', buildingName: 'Minh Khai', buildingId: 'mk',
  floorLevel: -2, floorId: '1', area: 25, defaultRent: 4500000, defaultDeposit: 3000000, status: 'VACANT' };
const other = { ...room, id: 'b', buildingName: 'Bình An', buildingId: 'ba', floorLevel: 2, defaultDeposit: 4000000 };

afterEach(() => vi.restoreAllMocks());

it('matches combined terms, exact floors, and natural room codes', () => {
  expect(matchesRoom(room, roomTerms('p101 MINH khai ban cong tang -2'), '', '')).toBe(true);
  expect(matchesRoom(room, roomTerms('tang 2'), '', '')).toBe(false);
  expect(matchesRoom({ ...other, floorLevel: 20 }, roomTerms('tầng 2'), '', '')).toBe(false);
  expect(matchesRoom(other, [], 'ba', '2')).toBe(true);
  expect(matchesRoom(other, [], 'mk', '')).toBe(false);
  expect(sortRooms([room, { ...room, code: 'P9' }])[0].code).toBe('P9');
});

async function open(rooms = [room, other]) {
  const fetchRooms = vi.spyOn(api, 'getAvailableRoomsForDeposit').mockResolvedValue(rooms);
  vi.spyOn(api, 'getAvailableCustomersForDeposit').mockResolvedValue([{ id: 'c', fullName: 'An' }]);
  render(<DepositContractModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
  await waitFor(() => expect(screen.getByLabelText(/Khách thuê đại diện/).hasAttribute('disabled')).toBe(false));
  return fetchRooms;
}

function pick(query: string) {
  const input = screen.getByLabelText(/Phòng đặt cọc/);
  fireEvent.change(input, { target: { value: query } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

it('preserves manual amounts, applies suggestions and restores a cancelled change', async () => {
  await open();
  pick('minh khai');
  const amount = screen.getByLabelText(/Số tiền cọc yêu cầu/) as HTMLInputElement;
  expect(amount.value).toBe('3.000.000');
  fireEvent.change(amount, { target: { value: '3100000' } });
  fireEvent.click(screen.getByText('Thay đổi'));
  pick('binh an');
  expect(amount.value).toBe('3.100.000');
  fireEvent.click(screen.getByText('Áp dụng'));
  expect(amount.value).toBe('4.000.000');
  fireEvent.click(screen.getByText('Hủy đổi phòng'));
  expect(amount.value).toBe('3.100.000');
  expect(screen.getByText(/Minh Khai/)).toBeTruthy();
});

it('reloads after no vacancies and renders room names as plain text', async () => {
  const load = await open([]);
  load.mockResolvedValue([{ ...room, name: '<img src=x>' }]);
  fireEvent.click(await screen.findByText('Tải lại'));
  const field = await screen.findByRole('combobox', { name: /Phòng đặt cọc/ });
  await waitFor(() => expect(field.hasAttribute('disabled')).toBe(false));
  fireEvent.focus(field);
  const option = screen.getByRole('option');
  expect(option.textContent).toContain('<img src=x>');
  expect(option.querySelector('img')).toBeNull();
});

it('refreshes stale availability on conflict without discarding the form', async () => {
  const load = await open();
  fireEvent.focus(screen.getByLabelText(/Khách thuê đại diện/));
  fireEvent.click(within(screen.getByRole('listbox', { name: 'Khách thuê' })).getByRole('option'));
  pick('minh khai');
  load.mockResolvedValue([other]);
  vi.spyOn(api, 'createDepositContract').mockRejectedValue(new api.DepositContractApiError(409, 'Phòng đã có người đặt'));
  fireEvent.click(screen.getByText('Xác nhận tạo hợp đồng'));
  await waitFor(() => expect(api.createDepositContract).toHaveBeenCalledWith(
    expect.objectContaining({ amountRequired: 3000000 }),
  ));
  expect(await screen.findByText(/Phòng vừa chọn không còn trống/)).toBeTruthy();
  expect(screen.getByDisplayValue('3.000.000')).toBeTruthy();
  expect(screen.getByText('An')).toBeTruthy();
  pick('binh an');
  expect(screen.getByDisplayValue('4.000.000')).toBeTruthy();
});


it('groups VND during entry and accepts formatted paste and clearing', async () => {
  await open();
  const input = screen.getByLabelText(/Số tiền cọc yêu cầu/) as HTMLInputElement;
  for (const [raw, formatted] of [['4000', '4.000'], ['4000000', '4.000.000'], ['12.500.000 đ', '12.500.000'], ['', '']]) {
    fireEvent.change(input, { target: { value: raw } });
    expect(input.value).toBe(formatted);
  }
});

it('UC24_EXC_003 rejects empty, zero and negative deposits inline until corrected', async () => {
  await open();
  fireEvent.focus(screen.getByLabelText(/Khách thuê đại diện/));
  fireEvent.click(within(screen.getByRole('listbox', { name: 'Khách thuê' })).getByRole('option'));
  pick('minh khai');
  const create = vi.spyOn(api, 'createDepositContract').mockRejectedValue(
    new api.DepositContractApiError(400, 'Số tiền cọc phải lớn hơn 0'),
  );
  const input = screen.getByLabelText(/Số tiền cọc yêu cầu/) as HTMLInputElement;
  const submit = screen.getByText('Xác nhận tạo hợp đồng');
  for (const value of ['', '0', '-', '-1000000', '−1.000.000']) {
    fireEvent.change(input, { target: { value } });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(submit);
    expect(document.activeElement).toBe(input);
    expect(input.nextElementSibling?.textContent).toBe('Số tiền cọc phải lớn hơn 0');
    expect(create).not.toHaveBeenCalled();
  }
  fireEvent.change(input, { target: { value: '4500000' } });
  expect(input.value).toBe('4.500.000');
  expect(input.getAttribute('aria-invalid')).toBe('false');
  expect(screen.queryByText('Số tiền cọc phải lớn hơn 0')).toBeNull();
  fireEvent.click(submit);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ amountRequired: 4500000 }));
  expect(await screen.findByText('Số tiền cọc phải lớn hơn 0')).toBe(input.nextElementSibling);
});

it.each([false, true])('UC24_EXC_004 validates move-in dates inline (editing %s)', async editing => {
  const contract = {
    id: '1', contractNumber: 'HDC-1', status: 'RESERVED' as const, customerId: 'c',
    customerName: 'An', roomId: 'a', roomCode: 'P101', roomName: '101',
    buildingName: 'Minh Khai', floorLevel: 1, amountRequired: 3000000,
    reservedFrom: '2026-12-20', moveInDate: '2026-12-25',
    createdAt: '2026-12-16', updatedAt: '2026-12-16',
  };
  const create = vi.spyOn(api, 'createDepositContract').mockResolvedValue(contract);
  const update = vi.spyOn(api, 'updateDepositContract').mockResolvedValue(contract);
  if (editing) {
    vi.spyOn(api, 'getAvailableRoomsForDeposit').mockResolvedValue([]);
    vi.spyOn(api, 'getAvailableCustomersForDeposit').mockResolvedValue([]);
    render(<DepositContractModal isOpen contractToEdit={contract} onClose={vi.fn()} onSuccess={vi.fn()} />);
    await screen.findByDisplayValue('3.000.000');
  } else {
    await open();
    fireEvent.focus(screen.getByLabelText(/Khách thuê đại diện/));
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Khách thuê' })).getByRole('option'));
    pick('minh khai');
  }
  const start = screen.getByLabelText(/Ngày đặt cọc/);
  const end = screen.getByLabelText(/Ngày dự kiến nhận phòng/);
  const submit = screen.getByText(editing ? 'Lưu thay đổi' : 'Xác nhận tạo hợp đồng');
  const message = 'Ngày dự kiến nhận phòng không được trước ngày đặt cọc';
  fireEvent.change(start, { target: { value: '2026-12-20' } });
  fireEvent.change(end, { target: { value: '2026-12-19' } });
  expect(end.nextElementSibling).toBe(screen.getByText(message));
  expect(end.getAttribute('aria-invalid')).toBe('true');
  fireEvent.click(submit);
  expect(document.activeElement).toBe(end);
  expect(create).not.toHaveBeenCalled();
  expect(update).not.toHaveBeenCalled();
  fireEvent.change(start, { target: { value: '2026-12-19' } });
  expect(screen.queryByText(message)).toBeNull();
  fireEvent.change(start, { target: { value: '2026-12-20' } });
  expect(screen.getByText(message)).toBeTruthy();
  fireEvent.change(end, { target: { value: '2026-12-25' } });
  expect(end.getAttribute('aria-invalid')).toBe('false');
  fireEvent.click(submit);
  await waitFor(() => expect(editing ? update : create).toHaveBeenCalledTimes(1));
});

it('UC24_VAL_003 distinguishes invalid native dates from empty dates and accepts leap day', async () => {
  await open();
  fireEvent.focus(screen.getByLabelText(/Khách thuê đại diện/));
  fireEvent.click(within(screen.getByRole('listbox', { name: 'Khách thuê' })).getByRole('option'));
  pick('minh khai');
  const create = vi.spyOn(api, 'createDepositContract').mockResolvedValue({
    id: '1', contractNumber: 'HDC-1', status: 'RESERVED', customerId: 'c', customerName: 'An',
    roomId: 'a', roomCode: 'P101', roomName: '101', buildingName: 'Minh Khai', floorLevel: 1,
    amountRequired: 3000000, reservedFrom: '2028-02-28', moveInDate: '2028-02-29',
    createdAt: '2028-02-28', updatedAt: '2028-02-28',
  });
  const start = screen.getByLabelText(/Ngày đặt cọc/) as HTMLInputElement;
  const end = screen.getByLabelText(/Ngày dự kiến nhận phòng/) as HTMLInputElement;
  const submit = screen.getByText('Xác nhận tạo hợp đồng');
  for (const input of [start, end]) fireEvent.change(input, { target: { value: '' } });
  fireEvent.click(submit);
  expect(screen.getByText('Vui lòng nhập ngày đặt cọc')).toBeTruthy();
  expect(screen.getByText('Vui lòng nhập ngày dự kiến nhận phòng')).toBeTruthy();
  // jsdom cannot enter partial dates through a native calendar.
  const badStart = vi.spyOn(start.validity, 'badInput', 'get').mockReturnValue(true);
  const badEnd = vi.spyOn(end.validity, 'badInput', 'get').mockReturnValue(true);
  fireEvent.click(submit);
  expect(start.nextElementSibling?.textContent).toBe('Ngày đặt cọc không hợp lệ');
  expect(end.nextElementSibling?.textContent).toBe('Ngày dự kiến nhận phòng không hợp lệ');
  expect(create).not.toHaveBeenCalled();
  badStart.mockRestore();
  fireEvent.change(start, { target: { value: '2028-02-28' } });
  expect(end.nextElementSibling?.textContent).toBe('Ngày dự kiến nhận phòng không hợp lệ');
  badEnd.mockRestore();
  fireEvent.change(end, { target: { value: '2028-02-29' } });
  fireEvent.click(submit);
  await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
    reservedFrom: '2028-02-28', moveInDate: '2028-02-29',
  })));
});
