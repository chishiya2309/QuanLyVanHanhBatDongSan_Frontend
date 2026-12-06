import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchInvoiceDispatchHistory,
  fetchSendInvoicePreview,
  InvoiceDispatchApiError,
  previewBatchSendInvoices,
  sendInvoicesBatch,
  sendInvoiceToCustomer,
} from '../src/services/invoiceDispatchApi';

vi.mock('../src/services/csrfClient', () => ({
  getCsrfToken: vi.fn().mockResolvedValue({ headerName: 'X-CSRF-TOKEN', token: 'csrf-123' }),
}));

const authenticatedFetchMock = vi.fn();

vi.mock('../src/services/sessionClient', () => ({
  authenticatedFetch: (...args: unknown[]) => authenticatedFetchMock(...args),
  sessionGuard: (predicate: () => boolean) => predicate,
}));

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('invoiceDispatchApi', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('fetchSendInvoicePreview calls GET send-preview and unwraps data', async () => {
    authenticatedFetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        status: 200,
        message: 'OK',
        data: { invoiceId: 'inv-1', invoiceNumber: 'INV-001', totalAmount: 3000000 },
      }),
    );

    const data = await fetchSendInvoicePreview('inv-1');
    expect(data.invoiceNumber).toBe('INV-001');
    expect(authenticatedFetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/invoices/host/inv-1/send-preview'),
      expect.objectContaining({ method: 'GET' }),
      expect.any(Object),
    );
  });

  it('sendInvoiceToCustomer attaches CSRF header and sends JSON body', async () => {
    authenticatedFetchMock.mockResolvedValueOnce(
      jsonResponse(202, {
        status: 202,
        message: 'Accepted',
        data: {
          dispatchId: 'disp-1',
          invoiceId: 'inv-1',
          selectedChannels: ['IN_APP', 'EMAIL'],
          status: 'PENDING',
          paidResend: false,
          createdAt: '2026-12-06T04:00:00Z',
          message: 'Yêu cầu gửi hóa đơn đã được tiếp nhận và đang chuyển phát.',
        },
      }),
    );

    const res = await sendInvoiceToCustomer('inv-1', {
      channels: ['IN_APP', 'EMAIL'],
      customMessage: 'Nhờ thanh toán đúng hạn',
    });

    expect(res.dispatchId).toBe('disp-1');
    const [, init] = authenticatedFetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(headers.get('X-CSRF-TOKEN')).toBe('csrf-123');
    expect(init.method).toBe('POST');
  });

  it('parses nested backend error codes (429 rate limited & 409 paid resend)', async () => {
    authenticatedFetchMock.mockResolvedValueOnce(
      jsonResponse(429, {
        status: 429,
        message: 'Vui lòng đợi tối thiểu 30 giây trước khi gửi lại hóa đơn này',
        data: { code: 'INVOICE_SEND_RATE_LIMITED' },
      }),
    );

    await expect(sendInvoiceToCustomer('inv-1', { channels: ['IN_APP'] })).rejects.toMatchObject({
      name: 'InvoiceDispatchApiError',
      status: 429,
      code: 'INVOICE_SEND_RATE_LIMITED',
    });

    authenticatedFetchMock.mockResolvedValueOnce(
      jsonResponse(409, {
        status: 409,
        message: 'Hóa đơn này đã thanh toán đầy đủ.',
        data: { code: 'PAID_INVOICE_RESEND_CONFIRMATION_REQUIRED' },
      }),
    );

    try {
      await sendInvoiceToCustomer('inv-1', { channels: ['EMAIL'] });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvoiceDispatchApiError);
      expect((err as InvoiceDispatchApiError).code).toBe('PAID_INVOICE_RESEND_CONFIRMATION_REQUIRED');
    }
  });

  it('supports batch-preview, batch send, and dispatch-history endpoints', async () => {
    authenticatedFetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, {
          status: 200,
          message: 'OK',
          data: { totalRequested: 2, eligibleCount: 1, skippedCount: 1, eligibleItems: [], skippedItems: [] },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(202, {
          status: 202,
          message: 'Accepted',
          data: { totalRequested: 1, queuedCount: 1, skippedCount: 0, results: [] },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          status: 200,
          message: 'OK',
          data: [{ dispatchId: 'd1', status: 'SUCCEEDED' }],
        }),
      );

    const preview = await previewBatchSendInvoices(['inv-1', 'inv-2']);
    expect(preview.eligibleCount).toBe(1);

    const batch = await sendInvoicesBatch({ invoiceIds: ['inv-1'], customMessage: 'Nhắc thanh toán' });
    expect(batch.queuedCount).toBe(1);

    const history = await fetchInvoiceDispatchHistory('inv-1');
    expect(history).toHaveLength(1);
  });
});
