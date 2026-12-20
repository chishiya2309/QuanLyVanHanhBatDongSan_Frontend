import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FinancePage } from '../src/components/reports/FinancePage';
import { ExpenseBreakdownPage } from '../src/components/reports/ExpenseBreakdownPage';
import { ProfitLossPage } from '../src/components/reports/ProfitLossPage';
import * as financeApi from '../src/services/financeApi';
import * as fundingApi from '../src/services/fundingApi';
import * as propertiesApi from '../src/services/propertiesApi';

const areas = [{ id: 'a1', name: 'Khu A', description: null, active: true, createdAt: '', updatedAt: '' }];
const buildings = [{ id: 'b1', areaId: 'a1', areaName: 'Khu A', name: 'Tòa A', address: '123 Lê Lợi', active: true, createdAt: '', updatedAt: '' }];
const rooms = [{ id: 'r1', buildingId: 'b1', floorId: 'f1', code: 'P101', name: 'Phòng 101', area: 25, defaultRent: 4000000, defaultDeposit: 4000000, maintenance: false, status: 'OCCUPIED' as const }];

const emptyFilter = { fromDate: '2026-01-01', toDate: '2026-01-31', transactionCategory: [] as string[] };

const sampleFinanceReport: financeApi.FinanceReport = {
  filter: emptyFilter,
  granularity: 'MONTH',
  totalIn: 12000000n,
  totalOut: 3500000n,
  cashFlow: 8500000n,
  transferIn: 500000n,
  transferOut: 0n,
  emptyMessage: undefined,
  byMonth: [
    { at: '2026-01', totalIn: 12000000n, totalOut: 3500000n, cashFlow: 8500000n, transferIn: 0n, transferOut: 0n, drillDown: emptyFilter },
  ],
  byDay: [],
  composition: [
    { key: 'RENT', label: 'Tiền thuê', totalIn: 10000000n, totalOut: 0n, cashFlow: 10000000n, transferIn: 500000n, transferOut: 0n, drillDown: { ...emptyFilter, transactionCategory: ['RENT'] } },
  ],
  bySource: [
    { key: 'fs-1', label: 'Tiền mặt', totalIn: 12000000n, totalOut: 3500000n, cashFlow: 8500000n, transferIn: 0n, transferOut: 0n, drillDown: { ...emptyFilter, sourceId: 'fs-1' } },
  ],
  byArea: [{ key: 'a1', label: 'Khu A', totalIn: 12000000n, totalOut: 3500000n, cashFlow: 8500000n, transferIn: 0n, transferOut: 0n, drillDown: { ...emptyFilter, areaId: 'a1' } }],
  byBuilding: [{ key: 'b1', label: 'Tòa A', totalIn: 12000000n, totalOut: 3500000n, cashFlow: 8500000n, transferIn: 0n, transferOut: 0n, drillDown: { ...emptyFilter, buildingId: 'b1' } }],
  byRoom: [{ key: 'r1', label: 'P101', totalIn: 4000000n, totalOut: 0n, cashFlow: 4000000n, transferIn: 0n, transferOut: 0n, drillDown: { ...emptyFilter, roomId: 'r1' } }],
  byCategory: [{ key: 'OPERATING_EXPENSE', label: 'Chi phí vận hành', totalIn: 0n, totalOut: 3500000n, cashFlow: -3500000n, transferIn: 0n, transferOut: 0n, drillDown: { ...emptyFilter, transactionCategory: ['OPERATING_EXPENSE'] } }],
};

const sampleLedgerPage: financeApi.LedgerPage = {
  page: 0,
  size: 20,
  totalElements: 1,
  items: [
    {
      id: 'tx-1',
      sourceId: 'fs-1',
      amount: 4000000n,
      direction: 'IN',
      origin: 'MANUAL',
      category: 'INVOICE_PAYMENT',
      occurredAt: '2026-01-15T10:00:00Z',
      confirmationStatus: 'HOST_CONFIRMED',
      method: 'BANK_TRANSFER',
      note: 'Thu tiền phòng tháng 1',
      areaId: 'a1',
      buildingId: 'b1',
      roomId: 'r1',
      transferId: undefined,
      adjustsId: undefined,
      correctionKind: undefined,
      depositId: undefined,
      settlementId: undefined,
      paymentId: undefined,
      adjustments: [],
      reportDirection: 'IN',
      reportAmount: 4000000n,
    },
  ],
};

const sampleTrace: financeApi.ExpenseTrace = {
  fromDate: '2026-01-01',
  toDate: '2026-01-31',
  areaId: 'a1',
  buildingId: 'b1',
  roomId: undefined,
  financialImpact: 'EXPENSE',
  financialCategoryCode: 'MAINTENANCE',
  uncategorized: false,
};

const sampleExpenseCat: financeApi.ExpenseCategory = {
  code: 'MAINTENANCE',
  name: 'Bảo trì sửa chữa',
  current: { grossExpense: 2000000n, expenseDeductions: 200000n, netExpense: 1800000n, expenseCount: 2 },
  previous: { grossExpense: 1500000n, expenseDeductions: 0n, netExpense: 1500000n, expenseCount: 1 },
  ratio: '54.55',
  expenseDelta: 300000n,
  growthRate: '20.00',
  change: 'INCREASED',
  currentDrillDown: sampleTrace,
  previousDrillDown: sampleTrace,
};

const sampleExpenseReport: financeApi.ExpenseBreakdownReport = {
  current: {
    fromDate: '2026-01-01',
    toDate: '2026-01-31',
    totalGrossExpense: 3500000n,
    totalExpenseDeductions: 200000n,
    totalNetExpense: 3300000n,
    expenseCount: 3,
    deductionCount: 1,
    hasExpenseData: true,
    unknown: { count: 0, totalIn: 0n, totalOut: 0n },
    expenseWithoutProperty: 0n,
    expenseWithoutPropertyCount: 0,
    unknownDrillDown: undefined,
  },
  previous: {
    fromDate: '2025-12-01',
    toDate: '2025-12-31',
    totalGrossExpense: 3000000n,
    totalExpenseDeductions: 100000n,
    totalNetExpense: 2900000n,
    expenseCount: 2,
    deductionCount: 1,
    hasExpenseData: true,
    unknown: { count: 0, totalIn: 0n, totalOut: 0n },
    expenseWithoutProperty: 0n,
    expenseWithoutPropertyCount: 0,
    unknownDrillDown: undefined,
  },
  expenseDelta: 400000n,
  growthRate: '13.79',
  categories: [sampleExpenseCat],
  largestExpense: sampleExpenseCat,
  largestIncrease: sampleExpenseCat,
  ratioAvailable: true,
  comparisonProvisional: false,
  deductionRecognitionSupported: true,
  warnings: [],
};

const sampleProfitLoss: financeApi.ProfitLossReport = {
  fromDate: '2026-01-01',
  toDate: '2026-01-31',
  granularity: 'MONTH',
  revenue: 12000000n,
  expense: 3500000n,
  profit: 8500000n,
  profitMargin: '70.83',
  status: 'POSITIVE',
  directContribution: 8500000n,
  byPeriod: [
    {
      bucket: '2026-01',
      fromDate: '2026-01-01',
      toDate: '2026-01-31',
      partial: false,
      totals: { revenue: 12000000n, expense: 3500000n, profit: 8500000n, profitMargin: '70.83' },
    },
  ],
  byBuilding: [
    {
      id: 'b1',
      name: 'Tòa A',
      totals: { revenue: 12000000n, expense: 3500000n, profit: 8500000n, profitMargin: '70.83' },
      directExpense: 2500000n,
      commonExpense: 1000000n,
    },
  ],
  byRoom: [
    { id: 'r1', buildingId: 'b1', code: 'P101', revenue: 4000000n, expense: 500000n, contribution: 3500000n },
  ],
  byExpenseCategory: [
    { code: 'MAINTENANCE', name: 'Bảo trì', expense: 2000000n, share: '57.14' },
  ],
  buildingPagination: { page: 0, size: 10, totalElements: 1 },
  roomPagination: { page: 0, size: 10, totalElements: 1 },
  unknown: { count: 0, totalIn: 0n, totalOut: 0n },
  unallocated: { revenue: 0n, expense: 0n, profit: 0n, profitMargin: null },
  method: 'CASH_BASIS',
  provisional: false,
  dataLimitations: [],
  notes: ['Số liệu dựa trên sổ quỹ đã xác nhận'],
  emptyMessage: undefined,
};

function mockCatalogs() {
  vi.spyOn(propertiesApi, 'getAreas').mockResolvedValue(areas);
  vi.spyOn(propertiesApi, 'getBuildings').mockResolvedValue(buildings);
  vi.spyOn(propertiesApi, 'getRoomsByBuilding').mockResolvedValue(rooms);
  vi.spyOn(fundingApi, 'listFundingSources').mockResolvedValue([
    { id: 'fs-1', name: 'Tiền mặt', type: 'CASH', status: 'ACTIVE', balance: 5000000n } as never,
  ]);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FinancePage (UC57 / UC74)', () => {
  it('UC57_FUNC_001 [EP][Happy] renders finance report KPIs, breakdown tables and drill-down links', async () => {
    mockCatalogs();
    vi.spyOn(financeApi, 'getFinanceReport').mockResolvedValue(sampleFinanceReport);
    const onNavigate = vi.fn();

    render(
      <FinancePage
        route={{ kind: 'finance', filter: emptyFilter, page: 0, size: 20 }}
        onNavigate={onNavigate}
        onSessionExpired={vi.fn()}
      />
    );

    await screen.findByText('Tổng thực thu');
    expect(screen.getAllByText('Cơ cấu dòng tiền').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('link', { name: 'Khu A' }));
    expect(onNavigate).toHaveBeenCalled();
  });

  it('UC57_ALT_001 [EP][Happy] renders cash-ledger view with entries and handles API error', async () => {
    mockCatalogs();
    vi.spyOn(financeApi, 'getCashLedger').mockResolvedValueOnce(sampleLedgerPage);

    const { rerender } = render(
      <FinancePage
        route={{ kind: 'cash-ledger', filter: emptyFilter, page: 0, size: 20 }}
        onNavigate={vi.fn()}
        onSessionExpired={vi.fn()}
      />
    );

    await screen.findByText('Thu tiền phòng tháng 1');
    expect(screen.getAllByText('Host đã xác nhận').length).toBeGreaterThan(0);

    vi.spyOn(financeApi, 'getFinanceReport').mockRejectedValueOnce(new financeApi.FinanceApiError(500, 'Lỗi tải báo cáo'));
    rerender(
      <FinancePage
        route={{ kind: 'finance', filter: { fromDate: '2026-02-01', toDate: '2026-02-28', transactionCategory: [] }, page: 0, size: 20 }}
        onNavigate={vi.fn()}
        onSessionExpired={vi.fn()}
      />
    );
    await screen.findByRole('alert');
  });
});

describe('ExpenseBreakdownPage (UC74)', () => {
  it('UC74_ALT_001 [EP][Happy] renders expense breakdown composition and switches view tabs', async () => {
    mockCatalogs();
    vi.spyOn(financeApi, 'getExpenseBreakdown').mockResolvedValue(sampleExpenseReport);
    const onNavigate = vi.fn();

    render(
      <ExpenseBreakdownPage
        route={{ view: 'composition', sort: 'AMOUNT_DESC', filter: { periodType: 'MONTH', fromDate: '2026-01-01', toDate: '2026-01-31' } }}
        onNavigate={onNavigate}
        onSessionExpired={vi.fn()}
      />
    );

    await screen.findAllByText('Bảo trì sửa chữa');
    expect(screen.getAllByText('54,55%').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'So sánh hai kỳ' }));
    expect(onNavigate).toHaveBeenCalled();
  });

  it('UC74_VAL_001 [BVA][Negative] renders comparison/net views and handles error states', async () => {
    mockCatalogs();
    vi.spyOn(financeApi, 'getExpenseBreakdown').mockResolvedValueOnce(sampleExpenseReport);

    const { rerender } = render(
      <ExpenseBreakdownPage
        route={{ view: 'comparison', sort: 'DELTA_DESC', filter: { periodType: 'MONTH', fromDate: '2026-01-01', toDate: '2026-01-31' } }}
        onNavigate={vi.fn()}
        onSessionExpired={vi.fn()}
      />
    );
    await screen.findAllByText('Bảo trì sửa chữa');

    vi.spyOn(financeApi, 'getExpenseBreakdown').mockRejectedValueOnce(new Error('Network down'));
    rerender(
      <ExpenseBreakdownPage
        route={{ view: 'net', sort: 'AMOUNT_DESC', filter: { periodType: 'QUARTER', fromDate: '2026-01-01', toDate: '2026-03-31' } }}
        onNavigate={vi.fn()}
        onSessionExpired={vi.fn()}
      />
    );
    await screen.findByRole('alert');
  });
});

describe('ProfitLossPage (UC74)', () => {
  it('UC74_FUNC_001 [EP][Happy] renders P&L KPIs, building/room tables and handles invalid date range BVA', async () => {
    mockCatalogs();
    vi.spyOn(financeApi, 'getProfitLossReport').mockResolvedValue(sampleProfitLoss);
    const onNavigate = vi.fn();

    const { rerender } = render(
      <ProfitLossPage
        route={{ filter: { fromDate: '2026-01-01', toDate: '2026-01-31' } }}
        onNavigate={onNavigate}
        onSessionExpired={vi.fn()}
      />
    );

    await screen.findAllByText('Doanh thu thuần');
    expect(screen.getAllByText('70,83%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tòa A').length).toBeGreaterThan(0);

    // BVA: fromDate > toDate invalid range
    rerender(
      <ProfitLossPage
        route={{ filter: { fromDate: '2026-05-10', toDate: '2026-05-01' } }}
        onNavigate={onNavigate}
        onSessionExpired={vi.fn()}
      />
    );
    await screen.findByRole('alert');
  });
});
