import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaymentProofApprovalPage } from '../../src/components/payment-proofs/PaymentProofApprovalPage';
import type { PendingProofItem, ProofComparisonCard } from '../../src/types/paymentProofApproval';

vi.mock('../../src/services/paymentProofApprovalApi', () => ({
  fetchPendingPaymentProofs: vi.fn(),
  fetchProofComparisonCard: vi.fn(),
  approvePaymentProof: vi.fn(),
  batchApprovePaymentProofs: vi.fn(),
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
  batchApprovePaymentProofs,
  fetchPendingPaymentProofs,
  fetchProofComparisonCard,
} from '../../src/services/paymentProofApprovalApi';

const mockFetchPending = vi.mocked(fetchPendingPaymentProofs);
const mockFetchCard = vi.mocked(fetchProofComparisonCard);
const mockApprove = vi.mocked(approvePaymentProof);
const mockBatchApprove = vi.mocked(batchApprovePaymentProofs);

const itemExact: PendingProofItem = {
  proofId: 'proof-1',
  invoiceId: 'inv-1',
  invoiceNumber: 'INV-202612-001',
  roomId: 'room-1',
  roomCode: 'P101',
  buildingId: 'b-1',
  buildingName: 'Tòa A',
  customerName: 'Nguyễn Văn Khách',
  invoiceTotal: 3500000,
  alreadyPaid: 0,
  invoiceRemaining: 3500000,
  submittedAmount: 3500000,
  ocrExtractedAmount: 3500000,
  matchStatus: 'EXACT_MATCH',
  canQuickApprove: true,
  createdAt: '2026-12-05T10:00:00Z',
};

const itemReview: PendingProofItem = {
  ...itemExact,
  proofId: 'proof-2',
  invoiceId: 'inv-2',
  invoiceNumber: 'INV-202612-002',
  roomCode: 'P102',
  submittedAmount: 2000000,
  ocrExtractedAmount: 2000000,
  matchStatus: 'NEEDS_REVIEW',
  canQuickApprove: false,
};

describe('PaymentProofApprovalPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders pending list and shows quick-approve only for EXACT_MATCH items', async () => {
    mockFetchPending.mockResolvedValue({
      content: [itemExact, itemReview],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });

    render(<PaymentProofApprovalPage />);

    expect(await screen.findByText('Phòng P101')).toBeTruthy();
    expect(screen.getByText('Phòng P102')).toBeTruthy();

    const quickButtons = screen.getAllByRole('button', { name: 'Duyệt nhanh' });
    expect(quickButtons).toHaveLength(1);

    const p102Checkbox = screen.getByLabelText('Chọn biên lai Phòng P102') as HTMLInputElement;
    expect(p102Checkbox.disabled).toBe(true);
  });

  it('supports Flow 2a Batch 1-Tap Approve and displays summary banner', async () => {
    const user = userEvent.setup();
    mockFetchPending.mockResolvedValue({
      content: [itemExact],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    mockBatchApprove.mockResolvedValue({
      totalRequested: 1,
      succeededCount: 1,
      failedCount: 0,
      results: [
        {
          proofId: 'proof-1',
          success: true,
          invoiceId: 'inv-1',
          roomCode: 'P101',
          paymentId: 'pay-1',
          errorCode: null,
          message: 'Đã gạch nợ hóa đơn Phòng P101 thành công',
        },
      ],
    });

    render(<PaymentProofApprovalPage />);
    await screen.findByText('Phòng P101');

    await user.click(screen.getByLabelText('Chọn biên lai Phòng P101'));
    await user.click(screen.getByRole('button', { name: 'Duyệt tất cả mục đã chọn' }));

    await waitFor(() => {
      expect(mockBatchApprove).toHaveBeenCalledWith(['proof-1']);
    });
    expect(await screen.findByText(/Kết quả duyệt hàng loạt: 1\/1 biên lai thành công/)).toBeTruthy();
  });

  it('quick-approves single EXACT_MATCH row on 1 tap', async () => {
    const user = userEvent.setup();
    mockFetchPending.mockResolvedValue({
      content: [itemExact],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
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

    render(<PaymentProofApprovalPage />);
    await screen.findByText('Phòng P101');

    await user.click(screen.getByRole('button', { name: 'Duyệt nhanh' }));

    await waitFor(() => {
      expect(mockApprove).toHaveBeenCalledWith('proof-1', {});
    });
    expect(await screen.findByText('Đã gạch nợ hóa đơn Phòng P101 thành công')).toBeTruthy();
  });

  it('auto-opens ProofComparisonDrawer when deep-linked with initialProofId', async () => {
    mockFetchPending.mockResolvedValue({
      content: [itemExact],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    const mockCard: ProofComparisonCard = {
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
    };
    mockFetchCard.mockResolvedValue(mockCard);

    render(<PaymentProofApprovalPage initialProofId="proof-1" />);

    expect(await screen.findByText('Đối chiếu biên lai · Phòng P101')).toBeTruthy();
  });
});
