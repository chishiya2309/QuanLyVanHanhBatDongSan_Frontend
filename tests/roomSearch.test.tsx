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
