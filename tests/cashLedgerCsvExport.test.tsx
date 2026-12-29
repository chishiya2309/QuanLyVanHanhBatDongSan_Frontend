import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  buildCashLedgerCsv,
  buildCashLedgerCsvFilename,
  escapeCsvCell,
} from '../src/utils/cashLedgerCsvExport';
import { FinancialExportButton } from '../src/components/reports/FinancialExportDialog';
import type { CashLedgerEntryItem } from '../src/types/cashLedger';

function makeEntry(overrides: Partial<CashLedgerEntryItem> = {}): CashLedgerEntryItem {
  return {
    id: 'entry-1',
    voucherCode: 'PT-202612-001',
    sourceId: 'src-1',
    sourceName: 'Quỹ tiền mặt',
    amount: 3500000n,
    direction: 'IN',
    origin: 'INVOICE_PAYMENT',
    categoryName: 'Doanh thu kinh doanh',
    occurredAt: '2026-12-15T09:30:00Z',
    buildingName: 'Tòa A',
    roomCode: 'P101',
    affectsProfit: true,
    isReversal: false,
    isReversed: false,
    hasAttachments: false,
    attachmentCount: 0,
    adjustments: [],
    reportDirection: 'IN',
    reportAmount: 3500000n,
    note: 'Thu tiền phòng tháng 12',
    ...overrides,
  };
}

describe('Cash Ledger Excel/CSV Export & Report Export Discoverability', () => {
  it('escapes commas, quotes, and CSV formula injection characters', () => {
    expect(escapeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(escapeCsvCell('+1234')).toBe("'+1234");
    expect(escapeCsvCell('Ghi chú, "đặc biệt"')).toBe('"Ghi chú, ""đặc biệt"""');
  });

  it('builds UTF-8 BOM CSV with Vietnamese headers and signed amounts', () => {
    const csv = buildCashLedgerCsv([
      makeEntry(),
      makeEntry({
        id: 'entry-2',
        voucherCode: 'PC-202612-002',
        direction: 'OUT',
        origin: 'MANUAL',
        amount: 450000n,
        note: '=CMD()',
      }),
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Mã phiếu,Thời điểm phát sinh,Loại giao dịch');
    expect(csv).toContain('PT-202612-001');
    expect(csv).toContain('Thanh toán hóa đơn');
    expect(csv).toContain('3500000');
    expect(csv).toContain(',-450000,');
    expect(csv).toContain("'=CMD()");
  });

  it('builds clean filename from date range', () => {
    expect(buildCashLedgerCsvFilename('2026-12-01', '2026-12-31')).toBe('so-thu-chi-2026-12-01_2026-12-31.csv');
  });

  it('displays Excel / PDF format badge while preserving accessible name on FinancialExportButton', () => {
    render(
      <FinancialExportButton
        type="PROFIT_LOSS"
        filter={{ fromDate: '2026-12-01', toDate: '2026-12-31' }}
        onSessionExpired={vi.fn()}
        onSnapshot={vi.fn()}
      />,
    );

    const button = screen.getByRole('button', { name: 'Xuất báo cáo' });
    expect(button).toBeTruthy();
    expect(button.textContent).toContain('Excel / PDF');
  });
});
