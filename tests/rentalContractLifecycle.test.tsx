import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TransferRoomModal } from '../src/components/contracts/TransferRoomModal';
import { TerminateRentalContractModal } from '../src/components/contracts/TerminateRentalContractModal';
import { CreateRentalContractModal } from '../src/components/contracts/CreateRentalContractModal';
import { RentalContractDetailDrawer } from '../src/components/contracts/RentalContractDetailDrawer';
import { RentalContractsPage } from '../src/components/contracts/RentalContractsPage';
import { rentalContractApi as api, RentalContractApiError } from '../src/services/rentalContractApi';
import * as deposits from '../src/services/depositContractApi';
import type { RentalContract, RentalContractRoute, TerminationRecord } from '../src/types/rentalContract';

const time = '2024-01-01T08:00:00Z';
const contract: RentalContract = {
  id: 'lease', contractNumber: 'HD-01', status: 'ACTIVE', customerId: 'customer', customerName: 'Minh',
  startDate: '2024-01-01', endDate: '2025-12-31', depositRequired: 1000000, cycleMonths: 1,
  billingAnchor: 1, createdAt: time, updatedAt: time, currentRoomCode: '101', currentRoomId: 'old',
  tenancies: [{ id: 'tenant', roomId: 'old', roomCode: '101', roomName: 'Studio', buildingName: 'West',
    fromDate: '2024-02-01', rent: 1200000, startElectricityIndex: 0, startWaterIndex: 10, handoverNote: 'Clean' }],
};
const room = { id: 'new', code: '102', name: 'Studio B', defaultRent: 2000000, defaultDeposit: 0, status: 'VACANT' };
const record: TerminationRecord = {
  id: 'record', rentalContractId: contract.id, contractNumber: contract.contractNumber, endedAt: '2024-02-01',
  depositHeld: 1000000, debtRemaining: 100000, deductionAmount: 50000, deductionReason: 'Window',
  refundDue: 850000, reason: 'Moving', status: 'CONFIRMED', recordedAt: time,
};
const customer = { id: 'customer', fullName: 'Minh', phone: '0900000001' };
const props = () => ({ isOpen: true, onClose: vi.fn(), onSuccess: vi.fn(), onSessionExpired: vi.fn() });
const change = (input: Element, value: string) => fireEvent.change(input, { target: { value } });
const submit = () => fireEvent.submit(document.querySelector('form')!);
const date = (i = 0) => document.querySelectorAll<HTMLInputElement>('input[type=date]')[i];
const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(() => { vi.restoreAllMocks(); });

it('TC-UC30-01 [BVA] rejects earlier moves and negative readings, then accepts zero on tenancy start', async () => {
  vi.spyOn(api, 'getTransferAvailableRooms').mockResolvedValue([room]);
  const save = vi.spyOn(api, 'transferRoom').mockResolvedValue(contract);
  const callbacks = props();
  render(<TransferRoomModal contract={contract} {...callbacks} />);
  await screen.findByRole('option', { name: /102/ });
  submit();
  expect(screen.getByText(/Vui lòng chọn phòng mới/)).toBeTruthy();
  change(screen.getByRole('combobox'), room.id);
  const [rent, ...meters] = screen.getAllByRole('spinbutton');
  expect((rent as HTMLInputElement).value).toBe('2000000');
  change(date(), '2024-01-31');
  change(rent, '0');
  meters.forEach(input => change(input, '-1'));
  submit();
  expect(screen.getByText(/Ngày chuyển phòng không được trước/)).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
  change(date(), '2024-02-01');
  change(rent, '900000');
  meters.forEach(input => change(input, '0'));
  change(screen.getByPlaceholderText(/Nhập lý do đổi phòng/), ' Move ');
  submit();
  await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalledWith(contract));
  expect(save).toHaveBeenCalledWith('lease', {
    newRoomId: 'new', newRent: 900000, transferDate: '2024-02-01', handoverNote: 'Move',
    oldRoomElectricityIndex: 0, oldRoomWaterIndex: 0, newRoomElectricityIndex: 0, newRoomWaterIndex: 0,
  });
  expect(callbacks.onClose).toHaveBeenCalledOnce();
});

it('TC-UC30-02 [EP] retains the selected room on conflict and signals expiry on retry', async () => {
  vi.spyOn(api, 'getTransferAvailableRooms').mockResolvedValue([room]);
  vi.spyOn(api, 'transferRoom').mockRejectedValueOnce(new RentalContractApiError(409, 'Room changed', { newRent: 'Stale' }))
    .mockRejectedValueOnce(new RentalContractApiError(401, 'Expired'));
  const callbacks = props();
  render(<TransferRoomModal contract={contract} {...callbacks} />);
  await screen.findByRole('option', { name: /102/ });
  change(screen.getByRole('combobox'), room.id);
  submit();
  await screen.findByText('Room changed');
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('new');
  submit();
  await waitFor(() => expect(callbacks.onSessionExpired).toHaveBeenCalledOnce());
  expect(callbacks.onSuccess).not.toHaveBeenCalled();
});

it('TC-UC31-01 [BVA] formats VND with 3-digit grouping, validates dates/deduction reason and confirms before settlement', async () => {
  const callbacks = props();
  const save = vi.spyOn(api, 'terminateRentalContract').mockResolvedValue(record);
  render(<TerminateRentalContractModal contract={contract} {...callbacks} />);
  const endedInput = screen.getByLabelText(/Ngày kết thúc thực tế/) as HTMLInputElement;
  await waitFor(() => expect(endedInput.value).not.toBe(''));
  const debt = screen.getByLabelText(/Nợ tiền thuê \/ dịch vụ còn lại/) as HTMLInputElement;
  const deduction = screen.getByLabelText(/Khấu trừ \/ Bồi thường/) as HTMLInputElement;

  change(endedInput, '31/01/2024');
  // Non-negative VND input strips negative signs and formats 3-digit groups
  change(debt, '-100000');
  expect(debt.value).toBe('100.000');
  change(deduction, '50000');
  expect(deduction.value).toBe('50.000');

  click(/Xác nhận thanh lý/);
  expect(screen.getByText(/Ngày kết thúc không được trước/)).toBeTruthy();
  expect(screen.getByText(/Vui lòng nhập diễn giải/)).toBeTruthy();
  expect(save).not.toHaveBeenCalled();

  change(endedInput, '01/02/2024');
  change(screen.getByPlaceholderText(/Hết hạn hợp đồng/), ' Moving ');
  change(screen.getByPlaceholderText(/Bồi thường hỏng/), ' Window ');

  // 2-step confirmation protects against accidental irreversible termination
  click(/^✓ Xác nhận thanh lý$/);
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByText(/Xác nhận lần cuối trước khi khóa hợp đồng/)).toBeTruthy();

  click(/Xác nhận thanh lý ngay/);
  await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalledWith(record));
  expect(save).toHaveBeenCalledWith('lease', {
    endedAt: '2024-02-01', debtRemaining: 100000, deductionAmount: 50000, deductionReason: 'Window', reason: 'Moving',
  });
});

it('TC-UC31-02 [EP] preserves termination edits on server rejection', async () => {
  const callbacks = props();
  vi.spyOn(api, 'terminateRentalContract').mockRejectedValue(new RentalContractApiError(409, 'Period closed', { reason: 'Retry' }));
  render(<TerminateRentalContractModal contract={contract} {...callbacks} />);
  const endedInput = screen.getByLabelText(/Ngày kết thúc thực tế/) as HTMLInputElement;
  await waitFor(() => expect(endedInput.value).not.toBe(''));
  change(screen.getByPlaceholderText(/Hết hạn hợp đồng/), 'Moving');
  click(/^✓ Xác nhận thanh lý$/);
  click(/Xác nhận thanh lý ngay/);
  await screen.findByText('Period closed');
  expect(screen.getByDisplayValue('Moving')).toBeTruthy();
  expect(callbacks.onClose).not.toHaveBeenCalled();
});

it('UC31_FUNC_002 shows additional payment due when debt + deduction exceeds deposit and supports itemized deductions', async () => {
  const callbacks = props();
  const save = vi.spyOn(api, 'terminateRentalContract').mockResolvedValue({
    ...record,
    depositHeld: 4000000,
    debtRemaining: 4500000,
    deductionAmount: 1000000,
    refundDue: -1500000,
  });
  const uc31Contract: RentalContract = {
    ...contract,
    contractNumber: 'HDT-2026-002',
    depositRequired: 4000000,
    depositHeld: 4000000,
  };

  render(
    <TerminateRentalContractModal
      contract={uc31Contract}
      {...callbacks}
    />,
  );
  const endedInput = screen.getByLabelText(/Ngày kết thúc thực tế/) as HTMLInputElement;
  await waitFor(() => expect(endedInput.value).not.toBe(''));

  const debt = screen.getByLabelText(/Nợ tiền thuê \/ dịch vụ còn lại/) as HTMLInputElement;
  change(debt, '4500000');
  expect(debt.value).toBe('4.500.000');
  expect(screen.getByText(/Số tiền khách cần thanh toán thêm/)).toBeTruthy();
  expect(screen.getByTestId('settlement-result-amount').textContent).toBe('500.000 đ');

  // Switch to itemized deduction breakdown
  click(/\+ Chia chi tiết/);
  const firstLabel = screen.getByPlaceholderText(/Khoản 1/);
  const firstAmount = screen.getByLabelText(/Số tiền khoản khấu trừ 1/) as HTMLInputElement;
  change(firstLabel, 'Sửa khóa cửa');
  change(firstAmount, '700000');
  expect(firstAmount.value).toBe('700.000');

  click(/\+ Thêm khoản/);
  const secondLabel = screen.getByPlaceholderText(/Khoản 2/);
  const secondAmount = screen.getByLabelText(/Số tiền khoản khấu trừ 2/) as HTMLInputElement;
  change(secondLabel, 'Vệ sinh phòng');
  change(secondAmount, '300000');
  expect(secondAmount.value).toBe('300.000');

  // Live settlement updates to 1.500.000 đ and auto-composes deductionReason
  expect(screen.getByTestId('settlement-result-amount').textContent).toBe('1.500.000 đ');
  const deductionReasonInput = screen.getByLabelText(/Lý do khấu trừ \/ bồi thường/) as HTMLInputElement;
  expect(deductionReasonInput.value).toContain('Sửa khóa cửa (700.000 đ)');
  expect(deductionReasonInput.value).toContain('Vệ sinh phòng (300.000 đ)');

  change(screen.getByPlaceholderText(/Hết hạn hợp đồng/), 'Kết thúc hợp đồng, quyết toán nợ tồn');
  click(/^✓ Xác nhận thanh lý$/);
  click(/Xác nhận thanh lý ngay/);

  await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalled());
  expect(save).toHaveBeenCalledWith(
    uc31Contract.id,
    expect.objectContaining({
      debtRemaining: 4500000,
      deductionAmount: 1000000,
      reason: 'Kết thúc hợp đồng, quyết toán nợ tồn',
    }),
  );
});

it('UC31_FUNC_005 pre-fills debtRemaining from unpaid & partially paid invoices and supports reset', async () => {
  const callbacks = props();
  const save = vi.spyOn(api, 'terminateRentalContract').mockResolvedValue({
    ...record,
    depositHeld: 4500000,
    debtRemaining: 3150000,
    deductionAmount: 0,
    refundDue: 1350000,
  });
  const uc31Func005Contract: RentalContract = {
    ...contract,
    contractNumber: 'HDT-2026-005',
    depositRequired: 4500000,
    outstandingDebt: 3150000,
    unpaidInvoices: [
      {
        invoiceId: 'inv-2',
        invoiceNumber: 'INV-002',
        periodFrom: '2026-10-01',
        periodTo: '2026-10-31',
        totalAmount: 4500000,
        paidAmount: 2000000,
        remainingAmount: 2500000,
        paymentStatus: 'PARTIALLY_PAID',
      },
      {
        invoiceId: 'inv-3',
        invoiceNumber: 'INV-003',
        periodFrom: '2026-11-01',
        periodTo: '2026-11-30',
        totalAmount: 650000,
        paidAmount: 0,
        remainingAmount: 650000,
        paymentStatus: 'UNPAID',
      },
    ],
  };

  render(<TerminateRentalContractModal contract={uc31Func005Contract} {...callbacks} />);
  const debt = screen.getByLabelText(/Nợ tiền thuê \/ dịch vụ còn lại/) as HTMLInputElement;
  await waitFor(() => expect(debt.value).toBe('3.150.000'));
  expect(screen.getByTestId('settlement-result-amount').textContent).toBe('+ 1.350.000 đ');
  expect(screen.getByText('INV-002')).toBeTruthy();
  expect(screen.getByText('INV-003')).toBeTruthy();

  // Host overrides debt manually, then restores from invoice summary
  change(debt, '4000000');
  expect(debt.value).toBe('4.000.000');
  expect(screen.getByTestId('settlement-result-amount').textContent).toBe('+ 500.000 đ');
  click(/Đặt lại theo hóa đơn/);
  expect(debt.value).toBe('3.150.000');
  expect(screen.getByTestId('settlement-result-amount').textContent).toBe('+ 1.350.000 đ');

  change(screen.getByPlaceholderText(/Hết hạn hợp đồng/), 'Kết thúc hợp đồng đúng hạn');
  click(/^✓ Xác nhận thanh lý$/);
  click(/Xác nhận thanh lý ngay/);

  await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalled());
  expect(save).toHaveBeenCalledWith(
    uc31Func005Contract.id,
    expect.objectContaining({
      debtRemaining: 3150000,
      deductionAmount: 0,
      reason: 'Kết thúc hợp đồng đúng hạn',
    }),
  );
});

it('UC31_FUNC_006 uses actual collected depositHeld (2M vs 5M committed) and allows overdue endedAt (UC31_FUNC_008)', async () => {
  const callbacks = props();
  const save = vi.spyOn(api, 'terminateRentalContract').mockResolvedValue({
    ...record,
    depositHeld: 2000000,
    debtRemaining: 0,
    deductionAmount: 0,
    refundDue: 2000000,
  });
  const uc31Func006Contract: RentalContract = {
    ...contract,
    contractNumber: 'HDT-2026-006',
    startDate: '2024-01-01',
    endDate: '2024-12-31', // overdue compared to today (UC31_FUNC_008)
    depositRequired: 5000000,
    depositHeld: 2000000,
    outstandingDebt: 0,
  };

  render(<TerminateRentalContractModal contract={uc31Func006Contract} {...callbacks} />);
  const endedInput = screen.getByLabelText(/Ngày kết thúc thực tế/) as HTMLInputElement;
  await waitFor(() => expect(endedInput.value).not.toBe(''));
  const depositInput = screen.getByLabelText(/Tiền cọc thực tế đang giữ/) as HTMLInputElement;
  expect(depositInput.value).toBe('2.000.000 đ');
  expect(screen.getByText(/Lưu ý đối chiếu cọc thực thu/)).toBeTruthy();
  expect(screen.getByTestId('settlement-result-amount').textContent).toBe('+ 2.000.000 đ');

  change(screen.getByPlaceholderText(/Hết hạn hợp đồng/), 'Hết hạn hợp đồng, bàn giao phòng');
  click(/^✓ Xác nhận thanh lý$/);
  click(/Xác nhận thanh lý ngay/);

  await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalled());
  expect(save).toHaveBeenCalledWith(
    uc31Func006Contract.id,
    expect.objectContaining({ debtRemaining: 0, deductionAmount: 0 }),
  );
});

function openCreate(initialRoomId?: string) {
  vi.spyOn(api, 'getAvailableRooms').mockResolvedValue([room]);
  vi.spyOn(api, 'getAvailableCustomers').mockResolvedValue([customer]);
  const callbacks = props();
  render(<CreateRentalContractModal initialRoomId={initialRoomId} {...callbacks} />);
  return callbacks;
}

it('TC-UC27-01 [BVA] requires an available room, dates in order and positive rent', async () => {
  const create = vi.spyOn(api, 'createRentalContract').mockResolvedValue(contract);
  const callbacks = openCreate('missing');
  await screen.findByText(/Phòng đã chọn không còn khả dụng/);
  expect(screen.queryByText(/Đồng bộ trạng thái sau khi tạo hợp đồng/)).toBeNull();
  submit();
  expect(screen.getByText(/Vui lòng chọn khách thuê đại diện/)).toBeTruthy();

  const tenantInput = screen.getByLabelText(/Khách thuê đại diện/);
  fireEvent.focus(tenantInput);
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(customer.fullName) }));
  submit();
  expect(screen.getByText(/Vui lòng chọn phòng cần thuê/)).toBeTruthy();

  const roomInput = screen.getByLabelText(/Phòng thuê/);
  fireEvent.focus(roomInput);
  fireEvent.click(await screen.findByRole('option', { name: /102/ }));

  const rent = screen.getByLabelText(/Giá thuê thỏa thuận/);
  const deposit = screen.getByLabelText(/Tiền cọc cam kết HĐ/);
  change(rent, 'năm triệu');
  expect((rent as HTMLInputElement).value).toBe('');
  change(rent, '@#$%');
  expect((rent as HTMLInputElement).value).toBe('');
  change(rent, '999999999999999999');
  change(deposit, '999999999999999999');
  submit();
  expect(rent.getAttribute('aria-invalid')).toBe('true');
  expect(deposit.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByText(/Giá thuê hàng tháng không được vượt quá 999\.999\.999\.999 VNĐ/)).toBeTruthy();
  expect(screen.getByText(/Tiền cọc cam kết không được vượt quá 999\.999\.999\.999 VNĐ/)).toBeTruthy();
  expect(create).not.toHaveBeenCalled();

  change(rent, '0');
  submit();
  expect(screen.getByText(/Giá thuê phòng hàng tháng phải lớn/)).toBeTruthy();
  expect(rent.getAttribute('aria-invalid')).toBe('true');

  change(rent, '250000000');
  expect((rent as HTMLInputElement).value).toBe('250.000.000');
  change(deposit, '750000000');
  expect((deposit as HTMLInputElement).value).toBe('750.000.000');
  change(rent, '2000000');
  expect((rent as HTMLInputElement).value).toBe('2.000.000');
  change(deposit, '0');

  // UC27_VAL_005: Billing cycle rejects decimal, text, and out-of-range values inline
  const cycleInput = screen.getByLabelText(/Chu kỳ thanh toán/);
  for (const invalidCycle of ['1.5', 'ba tháng', '99999']) {
    change(cycleInput, invalidCycle);
    submit();
    expect(cycleInput.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/Chu kỳ thanh toán phải là số nguyên từ 1 đến 60 tháng/)).toBeTruthy();
  }
  fireEvent.click(screen.getByRole('button', { name: '3 tháng' }));
  expect((cycleInput as HTMLInputElement).value).toBe('3');
  change(cycleInput, '4');

  const startDateInput = screen.getByLabelText(/Ngày bắt đầu thuê/);
  const endDateInput = screen.getByLabelText(/Ngày kết thúc thuê/);
  change(startDateInput, '15/01/2030');
  change(endDateInput, '15/01/2030');
  submit();
  expect(screen.getAllByText(/Ngày kết thúc thuê phải sau/).length).toBeGreaterThan(0);
  expect(create).not.toHaveBeenCalled();

  change(endDateInput, '15/01/2031');
  submit();
  await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalledWith(contract));
  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    roomId: room.id, customerId: customer.id, rent: 2000000, depositRequired: 0,
    cycleMonths: 4, startDate: '2030-01-15', endDate: '2031-01-15', billingAnchor: 15,
  }));
});

it('TC-UC27-02 [EP] selects a newly created customer without losing the preselected room', async () => {
  const quick = vi.spyOn(deposits, 'quickCreateCustomer').mockResolvedValue({ ...customer, id: 'new-customer' });
  openCreate(room.id);
  await screen.findByText(/102/);
  click(/Thêm nhanh khách mới/);
  click(/Lưu và chọn khách này/);
  expect(screen.getByText(/Họ tên và số điện thoại là bắt buộc/)).toBeTruthy();
  change(screen.getByPlaceholderText(/Họ và tên/), ' Minh ');
  change(screen.getByPlaceholderText(/Số điện thoại/), customer.phone);
  click(/Lưu và chọn khách này/);
  await screen.findByText(customer.fullName);
  expect(quick).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'Minh', phone: customer.phone }));
  expect(screen.getByText(/102/)).toBeTruthy();
});

it('TC-UC31-03 [EP] terminated contracts show their settlement instead of editing actions', async () => {
  vi.spyOn(api, 'getTerminationRecord').mockResolvedValue(record);
  render(<RentalContractDetailDrawer isOpen contract={{ ...contract, status: 'TERMINATED' }}
    onEdit={vi.fn()} onClose={vi.fn()} onTerminate={vi.fn()} />);
  await screen.findByText(/Moving/);
  expect(screen.queryByRole('button', { name: /Chỉnh sửa|Thanh lý hợp đồng/ })).toBeNull();
});

it.each([
  [/Bàn giao nhận phòng/, 'onHandover'], [/Bàn giao trả phòng/, 'onMoveOutHandover'],
  [/Chuyển phòng/, 'onTransfer'], [/Gia hạn hợp đồng/, 'onExtend'],
  [/Thanh lý hợp đồng/, 'onTerminate'], [/Chỉnh sửa hợp đồng/, 'onEdit'],
] as const)('TC-UC28-01 [EP] active contract invokes %s with the displayed contract', (name, action) => {
  const handle = vi.fn();
  render(<RentalContractDetailDrawer isOpen contract={contract} onClose={vi.fn()} onEdit={vi.fn()} {...{ [action]: handle }} />);
  fireEvent.click(screen.getByRole('button', { name, hidden: true }));
  expect(handle).toHaveBeenCalledWith(contract);
});

function openPage(route: RentalContractRoute = {}) {
  const onNavigate = vi.fn();
  vi.spyOn(api, 'getRentalOverview').mockResolvedValue({
    content: [contract],
    totalPages: 2,
    totalElements: 16,
    page: 0,
    size: 15,
    today: '2026-12-20',
    summary: {
      total: 16,
      active: 15,
      draft: 0,
      terminated: 1,
      expiring: 2,
      overdue: 1,
      outstanding: 3,
      monthly_rent: 60000000,
      missing: 9000000,
    },
    buildings: [{ id: 'b-1', name: 'Tòa A' }],
    balances: { [contract.id]: { received: 0, refunded: 0 } },
  });
  render(<RentalContractsPage route={route} onNavigate={onNavigate} onSessionExpired={vi.fn()} />);
  return onNavigate;
}

it('TC-UC28-02 [EP] filters by dates, navigates to detail and focuses expiring leases via KPI card', async () => {
  const navigate = openPage();
  await screen.findByText('HD-01');
  fireEvent.click(screen.getByText('HD-01'));
  expect(navigate).toHaveBeenCalledWith(expect.stringContaining('detail=lease'));
  click(/^Bộ lọc/);
  change(screen.getByLabelText('Từ ngày'), '01/01/2024');
  expect(navigate).toHaveBeenCalledWith(expect.stringContaining('from=2024-01-01'));
  click(/Sắp hết hạn/);
  expect(navigate).toHaveBeenLastCalledWith(expect.stringContaining('focus=expiring'));
});

it('TC-UC28-03 [EP] routes a trimmed keyword and a create request separately', async () => {
  const navigate = openPage();
  await screen.findByText('HD-01');
  const searchInput = screen.getByLabelText('Tìm hợp đồng thuê');
  change(searchInput, ' Minh ');
  fireEvent.keyDown(searchInput, { key: 'Enter' });
  expect(navigate).toHaveBeenCalledWith(expect.stringContaining('keyword=Minh'));
  click(/Tạo hợp đồng thuê/);
  expect(navigate).toHaveBeenLastCalledWith(expect.stringContaining('create=true'));
});

it('TC-UC28-04 [BVA] preserves filters across pages and resets page for a new status', async () => {
  const navigate = openPage({ keyword: 'Minh' });
  await screen.findByText('HD-01');
  click(/Trang sau/);
  expect(navigate).toHaveBeenLastCalledWith('/rental-contracts?keyword=Minh&page=1');
  fireEvent.click(screen.getByRole('button', { name: /^Chỉnh sửa$/, hidden: true }));
  expect(navigate).toHaveBeenLastCalledWith('/rental-contracts?edit=lease&keyword=Minh');
  click(/^Đang hiệu lực 15$/);
  expect(navigate).toHaveBeenLastCalledWith('/rental-contracts?keyword=Minh&status=ACTIVE');
});

it.each([
  ['Chuyển phòng', 'chuyển phòng'],
  ['Gia hạn hợp đồng', 'gia hạn'],
  ['Thanh lý hợp đồng', 'thanh lý'],
  ['Bàn giao nhận phòng', 'bàn giao nhận phòng'],
  ['Bàn giao trả phòng', 'bàn giao trả phòng'],
])('TC-UC28-05 [EP] refuses to open %s with stale row data', async (label, action) => {
  const detail = vi.spyOn(api, 'getRentalContractDetail').mockRejectedValue(new Error('stale'));
  openPage();
  await screen.findByText('HD-01');
  fireEvent.click(screen.getByRole('button', { name: label, hidden: true }));
  await screen.findByText('Không thể tải thông tin hợp đồng để ' + action);
  expect(detail).toHaveBeenCalledWith(contract.id);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('TC-UC30-03 [EP] refreshes the list after transferring from the row action', async () => {
  vi.spyOn(api, 'getRentalContractDetail').mockResolvedValue(contract);
  vi.spyOn(api, 'getTransferAvailableRooms').mockResolvedValue([room]);
  vi.spyOn(api, 'transferRoom').mockResolvedValue({ ...contract, currentRoomCode: room.code });
  openPage();
  await screen.findByText('HD-01');
  fireEvent.click(screen.getByRole('button', { name: 'Chuyển phòng', hidden: true }));
  const option = await screen.findByRole('option', { name: /102/ });
  change(option.closest('select')!, room.id);
  fireEvent.submit(option.closest('form')!);
  await screen.findByText(/Phòng mới: 102/);
  expect(api.getRentalOverview).toHaveBeenCalledTimes(2);
});

it('TC-UC31-04 [EP] opens a termination deep link only after fetching its lease', async () => {
  const detail = vi.spyOn(api, 'getRentalContractDetail').mockResolvedValue(contract);
  const terminate = vi.spyOn(api, 'terminateRentalContract').mockResolvedValue(record);
  openPage({ action: 'terminate', detailId: contract.id });
  const endedInput = (await screen.findByLabelText(/Ngày kết thúc thực tế/)) as HTMLInputElement;
  await waitFor(() => expect(endedInput.value).not.toBe(''));
  const reason = screen.getByPlaceholderText(/Hết hạn hợp đồng/);
  expect(detail).toHaveBeenCalledWith(contract.id);
  change(reason, 'Moving');
  click(/^✓ Xác nhận thanh lý$/);
  click(/Xác nhận thanh lý ngay/);
  await waitFor(() => expect(terminate).toHaveBeenCalledWith('lease', expect.objectContaining({ reason: 'Moving' })));
  await waitFor(() => expect(api.getRentalOverview).toHaveBeenCalledTimes(2));
});

it('TC-UC31-05 [EP] handles termination record errors with retry, 404 state, refund progress and A4 print', async () => {
  const terminatedContract: RentalContract = { ...contract, status: 'TERMINATED' };
  const getTerm = vi.spyOn(api, 'getTerminationRecord')
    .mockRejectedValueOnce(new RentalContractApiError(500, 'Lỗi máy chủ'))
    .mockResolvedValueOnce(record)
    .mockRejectedValueOnce(new RentalContractApiError(404, 'Không tìm thấy'));
  const onRecordDepositCash = vi.fn();
  const printDoc = { open: vi.fn(), write: vi.fn(), close: vi.fn() };
  const fakeWin = { document: printDoc, focus: vi.fn(), print: vi.fn() } as unknown as Window;
  vi.spyOn(window, 'open').mockReturnValue(fakeWin);

  const { rerender } = render(
    <RentalContractDetailDrawer
      contract={terminatedContract}
      isOpen
      onClose={vi.fn()}
      onEdit={vi.fn()}
      balance={{ received: 1000000, refunded: 200000 }}
      onRecordDepositCash={onRecordDepositCash}
    />,
  );

  // 500 error shows message + Retry button
  await screen.findByText('Lỗi máy chủ');
  click(/^Thử lại$/);

  // Retry succeeds -> shows remaining refund (850k - 200k = 650k) and A4 print
  await screen.findByText(/650\.000 đ/);
  click(/Hoàn phần còn lại/);
  expect(onRecordDepositCash).toHaveBeenCalledWith(terminatedContract, 'SETTLEMENT_REFUND', record.id, 650000);

  click(/In biên bản thanh lý/);
  expect(printDoc.write).toHaveBeenCalledWith(expect.stringContaining('Biên bản thanh lý hợp đồng thuê'));

  // Refresh with 404 -> shows neutral empty state without Retry
  rerender(
    <RentalContractDetailDrawer
      contract={terminatedContract}
      isOpen
      terminationRefreshKey={1}
      onClose={vi.fn()}
      onEdit={vi.fn()}
      balance={{ received: 1000000, refunded: 850000 }}
      onRecordDepositCash={onRecordDepositCash}
    />,
  );
  await screen.findByText(/chưa có dữ liệu biên bản thanh lý/i);
  expect(getTerm).toHaveBeenCalledTimes(3);
});
