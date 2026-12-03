import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DepositCashDrawer } from '../src/components/contracts/DepositCashDrawer';
import { ConvertDepositToRentalModal } from '../src/components/contracts/ConvertDepositToRentalModal';
import * as cashLedgerApi from '../src/services/cashLedgerApi';
import type { DepositContract } from '../src/types/depositContract';

vi.mock('../src/services/cashLedgerApi', async () => {
  const actual = await vi.importActual<typeof import('../src/services/cashLedgerApi')>(
    '../src/services/cashLedgerApi',
  );
  return {
    ...actual,
    fetchManualCashInit: vi.fn(),
    receiveDepositCash: vi.fn(),
  };
});

describe('DepositCashDrawer & UC59 UI', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('syncs source type with payment method, validates E1a/E1c, and submits with non-profit notice', async () => {
    vi.mocked(cashLedgerApi.fetchManualCashInit).mockResolvedValue({
      idempotencyKey: 'init-1',
      categories: [],
      fundingSources: [
        { id: 'cash-1', name: 'Quỹ tiền mặt', type: 'CASH', availableBalance: 5_000_000n },
        { id: 'bank-1', name: 'Vietcombank', type: 'BANK', availableBalance: 12_000_000n },
      ],
    });
    vi.mocked(cashLedgerApi.receiveDepositCash).mockResolvedValue({ entryId: 'entry-999' });

    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <DepositCashDrawer
        isOpen
        mode="DEPOSIT_RECEIPT"
        targetId="dep-1"
        contractNumber="HDC-20261128-0001"
        roomLabel="P101 - Phòng 101"
        defaultAmount={2_000_000}
        maxAmount={3_000_000}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    expect(await screen.findByText(/không tính vào doanh thu hay lợi nhuận kinh doanh/i)).toBeTruthy();

    const sourceSelect = screen.getByLabelText(/Nguồn tiền tiếp nhận/i) as HTMLSelectElement;
    fireEvent.change(sourceSelect, { target: { value: 'bank-1' } });
    const methodSelect = screen.getByLabelText(/Phương thức thanh toán/i) as HTMLSelectElement;
    expect(methodSelect.value).toBe('BANK_TRANSFER');

    const amountInput = screen.getByLabelText(/Số tiền nhận cọc/i) as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '4000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận thu cọc/i }));
    expect(await screen.findByText(/vượt quá hạn mức cọc/i)).toBeTruthy();
    expect(cashLedgerApi.receiveDepositCash).not.toHaveBeenCalled();

    fireEvent.change(amountInput, { target: { value: '2000000' } });
    const occurredInput = screen.getByLabelText(/Thời điểm giao dịch/i) as HTMLInputElement;
    fireEvent.change(occurredInput, { target: { value: '2099-01-01T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận thu cọc/i }));
    expect(await screen.findByText(/không được nằm trong tương lai/i)).toBeTruthy();

    fireEvent.change(occurredInput, { target: { value: '2026-10-01T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận thu cọc/i }));

    await waitFor(() => {
      expect(cashLedgerApi.receiveDepositCash).toHaveBeenCalledTimes(1);
      expect(onSuccess).toHaveBeenCalledWith('entry-999');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('shows non-cashflow-generation notice on ConvertDepositToRentalModal (4a)', () => {
    const sampleDeposit: DepositContract = {
      id: 'dep-1',
      contractNumber: 'HDC-001',
      status: 'RESERVED',
      customerId: 'cust-1',
      customerName: 'Nguyễn Văn A',
      roomId: 'room-1',
      roomCode: 'P101',
      roomName: 'Phòng 101',
      buildingName: 'Tòa A',
      floorLevel: 1,
      amountRequired: 3_000_000,
      reservedFrom: '2026-11-01',
      moveInDate: '2026-11-10',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    };

    render(
      <ConvertDepositToRentalModal
        isOpen
        contract={sampleDeposit}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/không tạo thêm giao dịch thu mới trong Sổ thu chi/i),
    ).toBeTruthy();
  });
});
