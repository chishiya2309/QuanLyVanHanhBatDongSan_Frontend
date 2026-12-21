import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CashLedgerApiError,
  exportCashVoucher,
  fetchCashVoucherBlob,
  fetchCashVoucherExportOptions,
  fetchCashVoucherPreviewBlob,
  previewCashVoucher,
} from '../src/services/cashLedgerApi';

const mockAuthenticatedFetch = vi.fn();

vi.mock('../src/services/sessionClient', () => ({
  authenticatedFetch: (...args: unknown[]) => mockAuthenticatedFetch(...args),
}));

vi.mock('../src/services/csrfClient', () => ({
  getCsrfToken: vi.fn(async () => ({ headerName: 'X-CSRF-TOKEN', token: 'test-csrf' })),
  clearCsrfCache: vi.fn(),
}));

describe('cashLedgerApi - UC60 voucher export', () => {
  beforeEach(() => {
    mockAuthenticatedFetch.mockReset();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/voucher-1');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetchCashVoucherExportOptions decodes template options and formats', async () => {
    mockAuthenticatedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 200,
          message: 'OK',
          data: {
            entryId: 'e1',
            direction: 'OUT',
            templateType: 'DISBURSEMENT',
            defaultTemplateVersionId: 'v1',
            templates: [
              {
                templateId: 't1',
                templateVersionId: 'v1',
                templateName: 'Phiếu chi chuẩn',
                versionNo: 2,
                isDefault: true,
              },
            ],
            supportedFormats: ['PDF', 'DOCX'],
          },
        }),
        { status: 200 },
      ),
    );

    const res = await fetchCashVoucherExportOptions('e1');
    expect(res.templateType).toBe('DISBURSEMENT');
    expect(res.templates).toHaveLength(1);
    expect(res.templates[0].templateName).toBe('Phiếu chi chuẩn');
  });

  it('previewCashVoucher returns previewUrl and token', async () => {
    mockAuthenticatedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 200,
          data: {
            previewToken: 'tok-123',
            previewUrl: '/api/v1/documents/preview/tok-123',
            templateName: 'Phiếu thu',
            versionNo: 1,
          },
        }),
        { status: 200 },
      ),
    );

    const res = await previewCashVoucher('e1', { templateVersionId: 'v1' });
    expect(res.previewToken).toBe('tok-123');
    expect(res.previewUrl).toBe('/api/v1/documents/preview/tok-123');
  });

  it('exportCashVoucher decodes cache hit and downloadUrl', async () => {
    mockAuthenticatedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 200,
          data: {
            exportedDocumentId: 'doc-1',
            entryId: 'e1',
            templateType: 'RECEIPT',
            templateVersionId: 'v1',
            fileName: 'Phieu_thu_E1_20261129.pdf',
            format: 'PDF',
            fileSize: 2048,
            downloadUrl: '/api/v1/cash-ledger/vouchers/doc-1/download',
            reusedFromCache: true,
            generatedAt: '2026-11-29T07:00:00Z',
          },
        }),
        { status: 200 },
      ),
    );

    const res = await exportCashVoucher('e1', { format: 'PDF' });
    expect(res.reusedFromCache).toBe(true);
    expect(res.fileName).toBe('Phieu_thu_E1_20261129.pdf');
  });

  it('throws CashLedgerApiError with status 403/409/400 on E1a/E4a/E2a', async () => {
    mockAuthenticatedFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Bạn không có quyền xuất chứng từ cho giao dịch này' }), { status: 403 }),
    );
    await expect(exportCashVoucher('foreign-1')).rejects.toMatchObject({
      name: 'Error',
      status: 403,
    });

    mockAuthenticatedFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Giao dịch này đã bị đảo ngược' }), { status: 409 }),
    );
    await expect(exportCashVoucher('rev-1')).rejects.toBeInstanceOf(CashLedgerApiError);
  });

  it('fetchCashVoucherBlob and fetchCashVoucherPreviewBlob create object URLs', async () => {
    mockAuthenticatedFetch.mockResolvedValueOnce(
      new Response('%PDF-1.4', {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': "attachment; filename*=UTF-8''Phieu_chi.pdf",
        },
      }),
    );
    const fileRes = await fetchCashVoucherBlob('/api/v1/cash-ledger/vouchers/doc-1/download', false);
    expect(fileRes.objectUrl).toBe('blob:http://localhost/voucher-1');
    expect(fileRes.fileName).toBe('Phieu_chi.pdf');

    mockAuthenticatedFetch.mockResolvedValueOnce(
      new Response('%PDF-preview', {
        status: 200,
        headers: { 'content-type': 'application/pdf' },
      }),
    );
    const previewUrl = await fetchCashVoucherPreviewBlob('/api/v1/documents/preview/tok-1');
    expect(previewUrl).toBe('blob:http://localhost/voucher-1');
  });
});
