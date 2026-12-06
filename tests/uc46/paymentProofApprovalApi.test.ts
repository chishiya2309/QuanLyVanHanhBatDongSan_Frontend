import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  approvePaymentProof,
  batchApprovePaymentProofs,
  fetchPendingPaymentProofs,
  fetchProofComparisonCard,
  PaymentProofApprovalApiError,
  rejectPaymentProof,
} from '../../src/services/paymentProofApprovalApi';

vi.mock('../../src/services/sessionClient', () => ({
  authenticatedFetch: vi.fn(),
}));

import { authenticatedFetch } from '../../src/services/sessionClient';

const mockFetch = vi.mocked(authenticatedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('paymentProofApprovalApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchPendingPaymentProofs builds query params and unwraps envelope', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        status: 200,
        message: 'Thành công',
        data: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 },
      }),
    );

    const result = await fetchPendingPaymentProofs({ matchStatus: 'EXACT_MATCH', page: 1, size: 10 });

    expect(result.totalElements).toBe(0);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/host/payment-proofs/pending?matchStatus=EXACT_MATCH&page=1&size=10'),
      expect.objectContaining({ method: 'GET', credentials: 'include', cache: 'no-store' }),
    );
  });

  it('fetchProofComparisonCard fetches comparison card by proofId', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        status: 200,
        data: { proofId: 'p-1', roomCode: 'P101', matchStatus: 'EXACT_MATCH' },
      }),
    );

    const card = await fetchProofComparisonCard('p-1');
    expect(card.roomCode).toBe('P101');
  });

  it('approvePaymentProof throws typed PaymentProofApprovalApiError on 409 conflict', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(
        {
          status: 409,
          code: 'PROOF_ALREADY_PROCESSED',
          message: 'Biên lai này đã được xử lý trước đó',
        },
        409,
      ),
    );

    await expect(approvePaymentProof('p-1', {})).rejects.toMatchObject({
      name: 'PaymentProofApprovalApiError',
      status: 409,
      code: 'PROOF_ALREADY_PROCESSED',
      message: 'Biên lai này đã được xử lý trước đó',
    });
  });

  it('batchApprovePaymentProofs sends proofIds array', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        status: 200,
        data: { totalRequested: 2, succeededCount: 2, failedCount: 0, results: [] },
      }),
    );

    const summary = await batchApprovePaymentProofs(['p-1', 'p-2']);
    expect(summary.succeededCount).toBe(2);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/host/payment-proofs/batch-approve'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ proofIds: ['p-1', 'p-2'] }),
      }),
    );
  });

  it('rejectPaymentProof posts reason and surfaces friendly 500 fallback', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(
        {
          status: 500,
          code: 'SYSTEM_ERROR',
          message: 'Không thể xử lý lúc này do lỗi hệ thống. Vui lòng thử lại sau',
        },
        500,
      ),
    );

    await expect(rejectPaymentProof('p-1', { reason: 'Ảnh mờ' })).rejects.toBeInstanceOf(
      PaymentProofApprovalApiError,
    );
  });
});
