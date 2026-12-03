import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CashLedgerTable } from '../src/components/cash-ledger/CashLedgerTable';
import { CashVoucherExportModal } from '../src/components/cash-ledger/CashVoucherExportModal';
import type { CashLedgerPageData } from '../src/types/cashLedger';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
});

describe('UC60 CashVoucherExportModal & CashLedgerTable', () => {
  it('renders export options, triggers preview, shows cache hit badge and internal transfer note', () => {
    const onPreview = vi.fn();
    const onExportOfficial = vi.fn();
    const onDownload = vi.fn();

    render(
      <CashVoucherExportModal
        open={true}
        target={{
          id: 'e1',
          direction: 'OUT',
          voucherCode: 'PC-001',
          origin: 'INTERNAL_TRANSFER',
          transferId: 'tr-1',
          fromSourceName: 'Quỹ tiền mặt',
          toSourceName: 'Vietcombank',
        }}
        options={{
          entryId: 'e1',
          direction: 'OUT',
          templateType: 'DISBURSEMENT',
          defaultTemplateVersionId: 'v1',
          templates: [
            {
              templateId: 't1',
              templateVersionId: 'v1',
              templateName: 'Phiếu chi chuẩn',
              versionNo: 1,
              isDefault: true,
            },
          ],
          supportedFormats: ['PDF', 'DOCX'],
        }}
        expectedTemplateType="DISBURSEMENT"
        selectedVersionId="v1"
        selectedFormat="PDF"
        loadingOptions={false}
        previewBusy={false}
        exportBusy={false}
        missingTemplate={false}
        error={null}
        previewObjectUrl={null}
        exportedResult={{
          exportedDocumentId: 'doc-1',
          entryId: 'e1',
          templateType: 'DISBURSEMENT',
          templateVersionId: 'v1',
          fileName: 'Phieu_chi_PC001.pdf',
          format: 'PDF',
          fileSize: 1024,
          downloadUrl: '/api/v1/cash-ledger/vouchers/doc-1/download',
          reusedFromCache: true,
          generatedAt: '2026-11-29T07:00:00Z',
        }}
        exportedPdfObjectUrl="blob:http://localhost/pdf-1"
        onChangeVersionId={vi.fn()}
        onChangeFormat={vi.fn()}
        onPreview={onPreview}
        onExportOfficial={onExportOfficial}
        onDownload={onDownload}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Xuất Phiếu chi · PC-001/)).toBeTruthy();
    expect(screen.getByText(/Giao dịch điều chuyển quỹ nội bộ/)).toBeTruthy();
    expect(screen.getByText(/Đã sử dụng lại bản xuất hợp lệ trước đó/)).toBeTruthy();
    expect(screen.getByTitle('Xem trước Phiếu chi')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem trước phiếu' }));
    expect(onPreview).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tải xuống' }));
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('shows link to template management when missingTemplate (E2a)', () => {
    render(
      <CashVoucherExportModal
        open={true}
        target={{ id: 'e2', direction: 'IN' }}
        options={null}
        expectedTemplateType="RECEIPT"
        selectedVersionId=""
        selectedFormat="PDF"
        loadingOptions={false}
        previewBusy={false}
        exportBusy={false}
        missingTemplate={true}
        error="Chưa thiết lập mẫu biểu tương ứng. Vui lòng kiểm tra cấu hình mẫu biểu trước khi xuất"
        previewObjectUrl={null}
        exportedResult={null}
        exportedPdfObjectUrl={null}
        onChangeVersionId={vi.fn()}
        onChangeFormat={vi.fn()}
        onPreview={vi.fn()}
        onExportOfficial={vi.fn()}
        onDownload={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const link = screen.getByRole('link', { name: 'Đi tới Quản lý mẫu biểu' });
    expect(link.getAttribute('href')).toContain('type=RECEIPT');
  });

  it('disables export button in CashLedgerTable for cancelled/adjusted entries and enables for valid entries', () => {
    const onExportVoucher = vi.fn();
    const pageData: CashLedgerPageData = {
      page: 0,
      size: 20,
      totalElements: 2,
      summary: {
        totalIncome: 1000000n,
        totalExpense: 500000n,
        netCashFlow: 500000n,
        estimatedProfit: 500000n,
      },
      items: [
        {
          id: 'valid-in',
          sourceId: 's1',
          amount: 1000000n,
          direction: 'IN',
          origin: 'MANUAL',
          occurredAt: '2026-11-29T07:00:00Z',
          adjustments: [],
          reportDirection: 'IN',
          reportAmount: 1000000n,
          affectsProfit: true,
          isReversal: false,
          isReversed: false,
          hasAttachments: false,
          attachmentCount: 0,
        },
        {
          id: 'reversed-out',
          sourceId: 's1',
          amount: 500000n,
          direction: 'OUT',
          origin: 'MANUAL',
          occurredAt: '2026-11-29T07:00:00Z',
          adjustments: ['adj-1'],
          reportDirection: 'OUT',
          reportAmount: 500000n,
          affectsProfit: true,
          isReversal: false,
          isReversed: true,
          hasAttachments: false,
          attachmentCount: 0,
        },
      ],
    };

    render(
      <CashLedgerTable
        data={pageData}
        loading={false}
        selectedEntryId={null}
        onSelectEntry={vi.fn()}
        onExportVoucher={onExportVoucher}
        onPageChange={vi.fn()}
        onSizeChange={vi.fn()}
        onResetFilters={vi.fn()}
      />,
    );

    const receiptBtn = screen.getByRole('button', { name: 'Xuất phiếu thu' }) as HTMLButtonElement;
    expect(receiptBtn.disabled).toBe(false);
    fireEvent.click(receiptBtn);
    expect(onExportVoucher).toHaveBeenCalledWith(expect.objectContaining({ id: 'valid-in' }));

    const disabledBtn = screen.getByRole('button', { name: 'Xuất phiếu chi' }) as HTMLButtonElement;
    expect(disabledBtn.disabled).toBe(true);
    expect(disabledBtn.getAttribute('title')).toBe('Giao dịch đã bị hủy/điều chỉnh, không thể xuất phiếu');
  });
});
