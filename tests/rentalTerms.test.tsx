import { it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ExtendRentalContractModal } from '../src/components/contracts/ExtendRentalContractModal';
import { UpdateRentalContractModal } from '../src/components/contracts/UpdateRentalContractModal';
import { rentalContractApi as api } from '../src/services/rentalContractApi';
import type { RentalContract } from '../src/types/rentalContract';

const contract: RentalContract = {
  id: 'lease', contractNumber: 'HD-02', customerId: 'c2', customerName: 'Huy', status: 'ACTIVE',
  startDate: '2026-01-15', endDate: '2026-10-15', depositRequired: 4500000, cycleMonths: 1,
  billingAnchor: 15, tenancies: [], createdAt: '2026-01-15T08:00:00Z', updatedAt: '2026-01-15T08:00:00Z',
};

it('rejects the existing end date and calculates a three-month extension across New Year', async () => {
  const onSuccess = vi.fn();
  const updated = { ...contract, endDate: '2027-01-15' };
  const extend = vi.spyOn(api, 'extendRentalContract').mockResolvedValue(updated);
  render(<ExtendRentalContractModal isOpen contract={contract} onSuccess={onSuccess} onClose={vi.fn()} />);
  const date = await screen.findByDisplayValue('2027-04-15');
  fireEvent.change(date, { target: { value: contract.endDate } });
  fireEvent.submit(date.closest('form')!);
  expect(screen.getByText(/Ngày kết thúc mới phải sau/)).toBeTruthy();
  expect(screen.getByText(/Vui lòng nhập lý do gia hạn/)).toBeTruthy();
  expect(extend).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('+3 tháng'));
  expect(screen.getByDisplayValue(updated.endDate)).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText(/Khách thuê đồng ý/), { target: { value: '  Ký tiếp  ' } });
  fireEvent.click(screen.getByRole('button', { name: /Xác nhận gia hạn/ }));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated));
  expect(extend).toHaveBeenCalledWith(contract.id, { newEndDate: updated.endDate, reason: 'Ký tiếp' });
});

it('allows a zero deposit after rejecting a missing value and preserves the billing cycle', async () => {
  const onSuccess = vi.fn();
  const updated = { ...contract, depositRequired: 0 };
  const save = vi.spyOn(api, 'updateActiveRentalContract').mockResolvedValue(updated);
  render(<UpdateRentalContractModal isOpen contract={contract} onSuccess={onSuccess} onClose={vi.fn()} />);
  const deposit = await screen.findByDisplayValue('4.500.000');
  fireEvent.change(deposit, { target: { value: '' } });
  fireEvent.submit(deposit.closest('form')!);
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(deposit, { target: { value: '0' } });
  fireEvent.change(screen.getByPlaceholderText(/Nhập lý do điều chỉnh/), { target: { value: '  Miễn cọc  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated));
  expect(save).toHaveBeenCalledWith(contract.id, {
    depositRequired: 0, cycleMonths: 1, billingAnchor: 15, note: 'Miễn cọc',
  });
});
