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

it('allows a zero deposit, updates note/contactInfo and changes billing cycle when unlocked (UC27_ALT_003 & UC27_ALT_004)', async () => {
  const onSuccess = vi.fn();
  const updated = {
    ...contract,
    depositRequired: 0,
    cycleMonths: 3,
    contactInfo: 'SĐT khẩn cấp người thân: 0909111222',
    note: 'Miễn cọc',
  };
  const save = vi.spyOn(api, 'updateActiveRentalContract').mockResolvedValue(updated);
  render(<UpdateRentalContractModal isOpen contract={contract} onSuccess={onSuccess} onClose={vi.fn()} />);
  const deposit = await screen.findByDisplayValue('4.500.000');
  fireEvent.change(deposit, { target: { value: '' } });
  fireEvent.submit(deposit.closest('form')!);
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(deposit, { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('Chu kỳ thanh toán'), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText('Thông tin liên hệ bổ sung'), {
    target: { value: '  SĐT khẩn cấp người thân: 0909111222  ' },
  });
  fireEvent.change(screen.getByLabelText('Ghi chú hợp đồng'), { target: { value: '  Miễn cọc  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated));
  expect(save).toHaveBeenCalledWith(contract.id, {
    depositRequired: 0,
    cycleMonths: 3,
    billingAnchor: 15,
    contactInfo: 'SĐT khẩn cấp người thân: 0909111222',
    note: 'Miễn cọc',
  });
});

it('locks billing cycle and anchor when current/future invoice exists while still allowing note/contact updates (UC27_ALT_005)', async () => {
  const lockedContract: RentalContract = {
    ...contract,
    note: 'Ghi chú cũ',
    contactInfo: 'Liên hệ cũ',
    billingCycleLocked: true,
    billingCycleLockReason: 'Không thể thay đổi chu kỳ thanh toán hoặc ngày chốt hóa đơn vì kỳ hiện tại/kỳ tới đã được lập hóa đơn',
  };
  const save = vi.spyOn(api, 'updateActiveRentalContract').mockResolvedValue(lockedContract);
  const onSuccess = vi.fn();
  render(<UpdateRentalContractModal isOpen contract={lockedContract} onSuccess={onSuccess} onClose={vi.fn()} />);

  await screen.findByDisplayValue('Ghi chú cũ');
  expect((screen.getByLabelText('Chu kỳ thanh toán') as HTMLSelectElement).disabled).toBe(true);
  expect((screen.getByLabelText('Ngày chốt hóa đơn') as HTMLSelectElement).disabled).toBe(true);
  expect(screen.getByRole('note').textContent).toContain('đã được lập hóa đơn');

  fireEvent.change(screen.getByLabelText('Ghi chú hợp đồng'), { target: { value: 'Bổ sung thẻ từ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(lockedContract));
  expect(save).toHaveBeenCalledWith(lockedContract.id, {
    depositRequired: 4500000,
    contactInfo: 'Liên hệ cũ',
    note: 'Bổ sung thẻ từ',
  });
});
