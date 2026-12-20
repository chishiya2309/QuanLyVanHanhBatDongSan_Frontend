import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProofComparisonDrawer } from '../../src/components/payment-proofs/ProofComparisonDrawer';
import type { ProofComparisonCard } from '../../src/types/paymentProofApproval';

vi.mock('../../src/services/paymentProofApprovalApi', () => ({
  fetchProofComparisonCard: vi.fn(),
  approvePaymentProof: vi.fn(),
  rejectPaymentProof: vi.fn(),
  PaymentProofApprovalApiError: class extends Error {
    status: number;
    code?: string;
    constructor(status: number, message: string, code?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

import {
  approvePaymentProof,
  fetchProofComparisonCard,
  PaymentProofApprovalApiError,
  rejectPaymentProof,
} from '../../src/services/paymentProofApprovalApi';

const mockFetchCard = vi.mocked(fetchProofComparisonCard);
const mockApprove = vi.mocked(approvePaymentProof);
const mockReject = vi.mocked(rejectPaymentProof);

function makeCard(overrides: Partial<ProofComparisonCard> = {}): ProofComparisonCard {
  return {
    proofId: 'proof-1',
    status: 'PENDING_HOST_APPROVAL',
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-202612-001',
    dueDate: '2026-12-10',
    roomId: 'room-1',
    roomCode: 'P101',
    buildingId: 'b-1',
    buildingName: 'Tòa A',
    customerId: 'cust-1',
    customerName: 'Nguyễn Văn Khách',
    invoiceTotal: 3500000,
    alreadyPaid: 0,
    remainingAmount: 3500000,
    submittedAmount: 3500000,
    ocrStatus: 'SUCCESS',
    ocrExtractedAmount: 3500000,
    ocrExtractedAccount: '1234567890',
    ocrExtractedContent: 'THANH TOAN P101',
    bankTransactionRef: 'FT261205001',
    matchStatus: 'EXACT_MATCH',
    mismatchDetail: null,
    receiptImageUrl: 'https://signed.example/proof-1.png',
    overpaymentDetected: false,
    overpaymentAmount: 0,
    defaultBankSourceId: 'bank-1',
    availableBankSources: [
      { id: 'bank-1', name: 'Vietcombank', bankCode: 'VCB', accountNumber: '1234567890', accountHolder: 'HOST' },
    ],
    createdAt: '2026-12-05T10:00:00Z',
    ...overrides,
  };
}

describe('ProofComparisonDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens Lightbox zoom and executes 1-tap approval (Main Flow)', async () => {
    const user = userEvent.setup();
    const onApproved = vi.fn();
    mockFetchCard.mockResolvedValue(makeCard());
    mockApprove.mockResolvedValue({
      proofId: 'proof-1',
      invoiceId: 'inv-1',
      invoiceNumber: 'INV-202612-001',
      roomCode: 'P101',
      paymentId: 'pay-1',
      cashEntryId: 'cash-1',
      notificationReceiptId: 'rec-1',
      approvedAmount: 3500000,
      paidTotal: 3500000,
      remainingAmount: 0,
      invoicePaymentStatus: 'PAID',
      overpaymentAmount: 0,
      overpaymentHandling: null,
      overpaymentNote: null,
      approvedAt: '2026-12-05T10:05:00Z',
      message: 'Đã gạch nợ hóa đơn Phòng P101 thành công',
    });

    render(
      <ProofComparisonDrawer
        proofId="proof-1"
        onClose={vi.fn()}
        onApproved={onApproved}
        onRejected={vi.fn()}
        onConflictRefresh={vi.fn()}
      />,
    );

    await screen.findByText('Đối chiếu biên lai · Phòng P101');
    // Even an exact OCR match needs the host's explicit confirmation.
    expect(mockApprove).not.toHaveBeenCalled();
    expect(onApproved).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Phóng to ảnh' }));
    expect(screen.getByRole('dialog', { name: 'Xem phóng to ảnh biên lai chuyển khoản' })).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Đóng' })[0]);

    await user.click(screen.getByRole('button', { name: 'Xác nhận đã nhận tiền' }));

    await waitFor(() => {
      expect(mockApprove).toHaveBeenCalledWith('proof-1', { fundingSourceId: 'bank-1' });
    });
    expect(onApproved).toHaveBeenCalledTimes(1);
  });

  it('supports Flow 3a Partial Payment by editing actualReceivedAmount', async () => {
    const user = userEvent.setup();
    const onApproved = vi.fn();
    mockFetchCard.mockResolvedValue(makeCard());
    mockApprove.mockResolvedValue({
      proofId: 'proof-1',
      invoiceId: 'inv-1',
      invoiceNumber: 'INV-202612-001',
      roomCode: 'P101',
      paymentId: 'pay-1',
      cashEntryId: 'cash-1',
      notificationReceiptId: 'rec-1',
      approvedAmount: 2000000,
      paidTotal: 2000000,
      remainingAmount: 1500000,
      invoicePaymentStatus: 'PARTIALLY_PAID',
      overpaymentAmount: 0,
      overpaymentHandling: null,
      overpaymentNote: null,
      approvedAt: '2026-12-05T10:05:00Z',
      message: 'Đã gạch nợ hóa đơn Phòng P101 thành công',
    });

    render(
      <ProofComparisonDrawer
        proofId="proof-1"
        onClose={vi.fn()}
        onApproved={onApproved}
        onRejected={vi.fn()}
        onConflictRefresh={vi.fn()}
      />,
    );

    await screen.findByText('Đối chiếu biên lai · Phòng P101');
    await user.click(screen.getByRole('button', { name: 'Sửa số tiền thực nhận' }));
    const input = screen.getByLabelText('Số tiền thực nhận từ ngân hàng (VND)');
    await user.clear(input);
    await user.type(input, '2000000');

    await user.click(screen.getByRole('button', { name: 'Xác nhận thanh toán một phần' }));

    await waitFor(() => {
      expect(mockApprove).toHaveBeenCalledWith('proof-1', {
        fundingSourceId: 'bank-1',
        actualReceivedAmount: 2000000,
      });
    });
  });

  it('supports Flow 3b Overpayment handling selection and note', async () => {
    const user = userEvent.setup();
    const onApproved = vi.fn();
    mockFetchCard.mockResolvedValue(
      makeCard({
        submittedAmount: 3700000,
        ocrExtractedAmount: 3700000,
        overpaymentDetected: true,
        overpaymentAmount: 200000,
        matchStatus: 'NEEDS_REVIEW',
      }),
    );
    mockApprove.mockResolvedValue({
      proofId: 'proof-1',
      invoiceId: 'inv-1',
      invoiceNumber: 'INV-202612-001',
      roomCode: 'P101',
      paymentId: 'pay-1',
      cashEntryId: 'cash-1',
      notificationReceiptId: 'rec-1',
      approvedAmount: 3500000,
      paidTotal: 3500000,
      remainingAmount: 0,
      invoicePaymentStatus: 'PAID',
      overpaymentAmount: 200000,
      overpaymentHandling: 'CARRY_FORWARD_NEXT_PERIOD',
      overpaymentNote: 'Cấn trừ tháng sau',
      approvedAt: '2026-12-05T10:05:00Z',
      message: 'Đã gạch nợ hóa đơn Phòng P101 thành công',
    });

    render(
      <ProofComparisonDrawer
        proofId="proof-1"
        onClose={vi.fn()}
        onApproved={onApproved}
        onRejected={vi.fn()}
        onConflictRefresh={vi.fn()}
      />,
    );

    await screen.findByText(/Khoản tiền thừa/);
    const approveBtn = screen.getByRole('button', { name: 'Xác nhận tất toán hóa đơn' }) as HTMLButtonElement;
    expect(approveBtn.disabled).toBe(true);

    await user.click(screen.getByLabelText('Ghi nhận cấn trừ kỳ sau'));
    await user.type(screen.getByLabelText('Ghi chú xử lý tiền thừa (tùy chọn)'), 'Cấn trừ tháng sau');
    await user.click(approveBtn);

    await waitFor(() => {
      expect(mockApprove).toHaveBeenCalledWith('proof-1', {
        fundingSourceId: 'bank-1',
        overpaymentHandling: 'CARRY_FORWARD_NEXT_PERIOD',
        overpaymentNote: 'Cấn trừ tháng sau',
      });
    });
  });

  it('supports Flow 3c Reject with quick reason', async () => {
    const user = userEvent.setup();
    const onRejected = vi.fn();
    mockFetchCard.mockResolvedValue(makeCard());
    mockReject.mockResolvedValue({
      proofId: 'proof-1',
      invoiceId: 'inv-1',
      status: 'REJECTED',
      rejectionReason: 'Ảnh biên lai mờ/không đọc được',
      rejectedAt: '2026-12-05T10:05:00Z',
      notificationReceiptId: 'rec-2',
      message: 'Đã từ chối biên lai chuyển khoản Phòng P101.',
    });

    render(
      <ProofComparisonDrawer
        proofId="proof-1"
        onClose={vi.fn()}
        onApproved={vi.fn()}
        onRejected={onRejected}
        onConflictRefresh={vi.fn()}
      />,
    );

    await screen.findByText('Đối chiếu biên lai · Phòng P101');
    await user.click(screen.getByRole('button', { name: 'Từ chối' }));
    await user.click(screen.getByLabelText('Ảnh biên lai mờ/không đọc được'));
    await user.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }));

    await waitFor(() => {
      expect(mockReject).toHaveBeenCalledWith('proof-1', {
        reason: 'Ảnh biên lai mờ/không đọc được',
      });
    });
    expect(onRejected).toHaveBeenCalledTimes(1);
  });

  it('triggers onConflictRefresh on Exception 5a PROOF_ALREADY_PROCESSED', async () => {
    const user = userEvent.setup();
    const onConflictRefresh = vi.fn();
    mockFetchCard.mockResolvedValue(makeCard());
    mockApprove.mockRejectedValue(
      new PaymentProofApprovalApiError(
        409,
        'Biên lai này đã được xử lý trước đó',
        'PROOF_ALREADY_PROCESSED',
      ),
    );

    render(
      <ProofComparisonDrawer
        proofId="proof-1"
        onClose={vi.fn()}
        onApproved={vi.fn()}
        onRejected={vi.fn()}
        onConflictRefresh={onConflictRefresh}
      />,
    );

    await screen.findByText('Đối chiếu biên lai · Phòng P101');
    await user.click(screen.getByRole('button', { name: 'Xác nhận đã nhận tiền' }));

    await waitFor(() => {
      expect(onConflictRefresh).toHaveBeenCalledWith(
        'PROOF_ALREADY_PROCESSED',
        'Biên lai này đã được xử lý trước đó',
        true,
      );
    });
  });
});
