import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BatchSendInvoiceModal } from '../src/components/invoice/BatchSendInvoiceModal';
import * as api from '../src/services/invoiceDispatchApi';

describe('BatchSendInvoiceModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows eligible vs skipped invoices and displays batch summary after submit (2a)', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'previewBatchSendInvoices').mockResolvedValueOnce({
      totalRequested: 2,
      eligibleCount: 1,
      skippedCount: 1,
      maxCustomMessageLength: 500,
      eligibleItems: [
        {
          invoiceId: 'inv-1',
          invoiceNumber: 'INV-001',
          roomCode: 'P101',
          buildingName: 'Tòa A',
          customerName: 'Nguyễn Văn A',
          remainingAmount: 2500000,
          availableChannels: ['IN_APP', 'EMAIL'],
          paidInvoice: false,
        },
      ],
      skippedItems: [
        {
          invoiceId: 'inv-2',
          invoiceNumber: 'INV-002',
          roomCode: 'P102',
          reasonCode: 'ALREADY_PAID',
          reasonMessage: 'Hóa đơn đã thanh toán đầy đủ (dư nợ 0 VND).',
        },
      ],
    });

    const batchSendSpy = vi.spyOn(api, 'sendInvoicesBatch').mockResolvedValueOnce({
      totalRequested: 1,
      queuedCount: 1,
      skippedCount: 0,
      results: [
        {
          invoiceId: 'inv-1',
          invoiceNumber: 'INV-001',
          queued: true,
          dispatchId: 'disp-1',
          channelsQueued: ['IN_APP', 'EMAIL'],
          skipReasonCode: null,
          skipReasonMessage: null,
        },
      ],
    });
    const onCompleted = vi.fn();

    render(
      <BatchSendInvoiceModal
        open
        invoiceIds={['inv-1', 'inv-2']}
        onClose={vi.fn()}
        onCompleted={onCompleted}
      />,
    );

    expect(await screen.findByText('INV-001')).toBeTruthy();
    expect(screen.getByText('Hóa đơn đã thanh toán đầy đủ (dư nợ 0 VND).')).toBeTruthy();

    await user.type(screen.getByLabelText(/Lời nhắn gửi kèm chung/i), 'Nhắc đóng tiền tháng 12');
    await user.click(screen.getByRole('button', { name: /Xác nhận gửi hàng loạt \(1\)/i }));

    await waitFor(() => {
      expect(batchSendSpy).toHaveBeenCalledWith({
        invoiceIds: ['inv-1'],
        customMessage: 'Nhắc đóng tiền tháng 12',
        includePaidInvoices: false,
      });
    });

    expect(await screen.findByText(/Đã xếp hàng đợi/i)).toBeTruthy();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });
});
