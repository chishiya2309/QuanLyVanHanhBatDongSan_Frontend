import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CashLedgerDetailDrawer } from '../src/components/cash-ledger/CashLedgerDetailDrawer';
import { CashPayment } from '../src/components/invoice/CashPayment';
import { AuthApiError } from '../src/services/authErrors';
import * as invoiceApi from '../src/services/invoiceApi';
import type { CashLedgerDetail } from '../src/types/cashLedger';
import { cashLedgerEntryUrl } from '../src/utils/financeNavigation';

vi.mock('../src/services/invoiceApi', () => ({
  invoiceRequest: vi.fn(),
}));

describe('UC58 Frontend – Ghi nhận khoản thu từ thanh toán', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
  });

  it('tạo URL điều hướng tới sổ thu chi kèm entryId', () => {
    expect(cashLedgerEntryUrl('entry-uc58-01')).toBe('/cash-ledger?entryId=entry-uc58-01');
  });

  it('CashLedgerDetailDrawer hiển thị đầy đủ khoản thu hóa đơn và phạm vi dịch vụ chung (3a)', () => {
    const onOpenInvoice = vi.fn();
    const detail: CashLedgerDetail = {
      id: 'entry-uc58-01',
      voucherCode: 'PT-202611-001',
      sourceId: 'src-1',
      sourceName: 'Quỹ tiền mặt chính',
      sourceType: 'CASH',
      amount: 1500000n,
      direction: 'IN',
      origin: 'INVOICE_PAYMENT',
      category: 'BUSINESS_REVENUE',
      categoryCode: 'BUSINESS_REVENUE',
      categoryName: 'Doanh thu kinh doanh',
      affectsProfit: true,
      occurredAt: '2026-11-28T10:00:00Z',
      recordedAt: '2026-11-28T10:01:00Z',
      scopeLabel: '',
      note: 'Thu thanh toán đợt 1 cho hóa đơn HD-2026-001',
      invoiceId: 'inv-1',
      invoiceNumber: 'HD-2026-001',
      isReversal: false,
      isReversed: false,
      attachments: [],
    };

    render(
      <CashLedgerDetailDrawer
        open={true}
        detail={detail}
        loading={false}
        error={null}
        onClose={vi.fn()}
        onSelectRelatedEntry={vi.fn()}
        onOpenInvoice={onOpenInvoice}
      />,
    );

    expect(screen.getByText('Doanh thu kinh doanh')).toBeTruthy();
    expect(screen.getByText('Có tính vào lợi nhuận')).toBeTruthy();
    expect(screen.getByText('Chi phí chung (không gắn phòng)')).toBeTruthy();
    expect(screen.getByText('HD-2026-001')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem hóa đơn liên quan' }));
    expect(onOpenInvoice).toHaveBeenCalledWith('inv-1');
  });

  it('CashPayment hiển thị thông báo rollback rõ ràng khi nguồn tiền ngừng hoạt động (E1a)', async () => {
    const invoiceRequest = vi.mocked(invoiceApi.invoiceRequest);
    invoiceRequest
      .mockResolvedValueOnce({
        invoiceNumber: 'HD-001',
        roomCode: 'P101',
        total: '1000000',
        paidAmount: '0',
        remaining: '1000000',
        defaultFundingSourceId: 'fund-1',
        paidAt: '2026-11-28T10:00:00Z',
      })
      .mockResolvedValueOnce([{ id: 'fund-1', name: 'Quỹ tiền mặt' }])
      .mockRejectedValueOnce(new AuthApiError(409, 'Nguồn tiền mặt đang ngừng hoạt động.', undefined, 'CASH_PAYMENT_SOURCE_INACTIVE'))
      .mockResolvedValueOnce([{ id: 'fund-2', name: 'Quỹ tiền mặt dự phòng' }]);

    const opener = document.createElement('button');
    document.body.appendChild(opener);

    render(
      <CashPayment
        endpoint="/host/invoices/inv-1"
        opener={opener}
        onClose={vi.fn()}
        onRefresh={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Xác nhận thanh toán' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thanh toán' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Giao dịch đã được hoàn tác; vui lòng chọn nguồn tiền đang hoạt động khác.');
    });
  });
});
