import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CashLedgerApiError,
  receiveDepositCash,
  receiveRentalDepositCash,
  refundCancelledDepositCash,
  refundSettlementDepositCash,
} from '../src/services/cashLedgerApi';

const mockFetch = vi.fn();
vi.mock('../src/services/sessionClient', () => ({
  authenticatedFetch: (...args: unknown[]) => mockFetch(...args),
}));

vi.mock('../src/services/csrfClient', () => ({
  getCsrfToken: vi.fn(async () => ({ headerName: 'X-CSRF-TOKEN', token: 'test-csrf' })),
  clearCsrfCache: vi.fn(),
}));

const samplePayload = {
  sourceId: 'src-1',
  amount: 1_500_000,
  method: 'CASH' as const,
  occurredAt: '2026-11-28T10:00:00Z',
  note: 'Thu cọc đợt 1',
};

describe('cashLedgerApi UC59 deposit endpoints', () => {
  afterEach(() => {
    mockFetch.mockReset();
  });

  it('sends Idempotency-Key and decodes entryId for all 4 deposit endpoints', async () => {
    const okResponse = () =>
      new Response(JSON.stringify({ status: 200, message: 'OK', data: { entryId: 'entry-123' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    mockFetch.mockResolvedValueOnce(okResponse());
    expect(await receiveDepositCash('dep-1', 'k1', samplePayload)).toEqual({ entryId: 'entry-123' });
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/cash-ledger/deposits/dep-1/receipts'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Idempotency-Key': 'k1' }),
      }),
    );

    mockFetch.mockResolvedValueOnce(okResponse());
    expect(await receiveRentalDepositCash('rnt-1', 'k2', samplePayload)).toEqual({ entryId: 'entry-123' });
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/cash-ledger/rental-contracts/rnt-1/receipts'),
      expect.objectContaining({ method: 'POST' }),
    );

    mockFetch.mockResolvedValueOnce(okResponse());
    expect(await refundSettlementDepositCash('set-1', 'k3', samplePayload)).toEqual({ entryId: 'entry-123' });
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/cash-ledger/settlements/set-1/refunds'),
      expect.objectContaining({ method: 'POST' }),
    );

    mockFetch.mockResolvedValueOnce(okResponse());
    expect(await refundCancelledDepositCash('dep-2', 'k4', samplePayload)).toEqual({ entryId: 'entry-123' });
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/cash-ledger/deposits/dep-2/refunds'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('throws CashLedgerApiError on 409 E1a or 400 E1b/E1c', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ status: 409, code: 'DEPOSIT_LIMIT_EXCEEDED', message: 'Tổng thực nhận vượt số tiền cọc yêu cầu.' }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(receiveDepositCash('dep-1', 'k-err', samplePayload)).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof CashLedgerApiError &&
        err.status === 409 &&
        err.message === 'Tổng thực nhận vượt số tiền cọc yêu cầu.'
      );
    });

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ status: 400, message: 'Phương thức thanh toán không khớp với loại nguồn tiền đã chọn.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(refundCancelledDepositCash('dep-1', 'k-err-2', samplePayload)).rejects.toBeInstanceOf(
      CashLedgerApiError,
    );
  });
});
