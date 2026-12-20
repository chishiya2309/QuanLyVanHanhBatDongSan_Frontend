import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { parse } from 'lossless-json';
import { FinancePage } from '../src/components/reports/FinancePage';
import { ExpenseBreakdownPage } from '../src/components/reports/ExpenseBreakdownPage';
import { ProfitLossPage } from '../src/components/reports/ProfitLossPage';
import { orderExpenseSnapshot, profitLossSnapshotPage } from '../src/components/reports/financialExportPresentation';
import * as api from '../src/services/financeApi';
import * as funding from '../src/services/fundingApi';
import * as properties from '../src/services/propertiesApi';
import { parseFinanceRoute } from '../src/utils/financeNavigation';
import { parseProfitLossRoute } from '../src/utils/profitLossNavigation';
import { parseExpenseBreakdownRoute } from '../src/utils/expenseBreakdownNavigation';

const scope = { fromDate: '2025-02-01', toDate: '2025-02-28' };
const prior = { fromDate: '2025-01-01', toDate: '2025-01-31' };
const search = '?' + new URLSearchParams(scope);
const unknown = { count: 1, totalIn: 0, totalOut: 1 };
const totals = { revenue: 300, expense: 100, profit: 200, profitMargin: '66.67' };
const pagination = { page: 1, size: 1, totalElements: 3 };
const occurredAt = '2025-02-04T02:00:00Z';
const props = { onNavigate: vi.fn(), onSessionExpired: vi.fn() };
const wire = (value: unknown) => parse(JSON.stringify(value));
const click = (text: string) => fireEvent.click(screen.getByText(text));
const target = () => new URL(props.onNavigate.mock.calls.at(-1)![0], 'https://example.test');

beforeEach(() => {
  vi.spyOn(properties, 'getAreas').mockResolvedValue([]);
  vi.spyOn(properties, 'getBuildings').mockResolvedValue([]);
  vi.spyOn(properties, 'getRoomsByBuilding').mockResolvedValue([]);
  vi.spyOn(funding, 'listFundingSources').mockResolvedValue([]);
});

it('retries a failed cash flow request, drills down into a source and validates edited dates', async () => {
  const route = parseFinanceRoute('/reports/finance', search)!;
  const amounts = { totalIn: 500, totalOut: 100, cashFlow: 400, transferIn: 40, transferOut: 0 };
  const filter = { ...scope, transactionCategory: [] };
  const report = api.decodeFinanceReport(wire({
    filter, ...amounts, granularity: 'MONTH', byDay: [], byMonth: [{ at: scope.fromDate, ...amounts, drillDown: filter }],
    bySource: [{ key: 'cash', label: 'Cash fund', ...amounts, drillDown: { ...filter, sourceId: 'cash' } }],
    byRoom: [], byBuilding: [], byArea: [], composition: [], byCategory: [],
  }));
  vi.spyOn(api, 'getFinanceReport').mockRejectedValueOnce(new api.FinanceApiError(401, 'expired')).mockResolvedValue(report);
  render(<FinancePage {...props} route={route} />);
  fireEvent.click(await screen.findByText('Thử lại'));
  expect(props.onSessionExpired).toHaveBeenCalledOnce();
  fireEvent.click(await screen.findByText('Cash fund'));
  expect(target().searchParams.get('sourceId')).toBe('cash');
  const point = screen.getByText('02/2025', { selector: 'a' });
  fireEvent.focus(point);
  expect(screen.getByText(/Ròng 400/)).toBeTruthy();
  fireEvent.click(point);
  expect(target().pathname).toBe('/cash-ledger');
  fireEvent.blur(point);
  fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2025-03-01' } });
  click('Áp dụng');
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2025-03-05' } });
  fireEvent.click(screen.getByLabelText('Tiền thuê'));
  click('Áp dụng');
  expect(target().searchParams.get('fromDate')).toBe('2025-03-01');
  click('Đặt lại');
  expect(target().searchParams.has('fromDate')).toBe(false);
});

it('retains ledger scope during pagination, clears the page when changing size and retries missing catalogs', async () => {
  const route = parseFinanceRoute('/cash-ledger', search + '&page=1&size=20')!;
  vi.mocked(properties.getAreas).mockRejectedValueOnce(new Error('catalog'));
  vi.mocked(properties.getRoomsByBuilding).mockRejectedValueOnce(new Error('rooms'));
  vi.spyOn(api, 'getCashLedger').mockResolvedValue(api.decodeCashLedger(wire({
    page: 1, size: 20, totalElements: 50, totalContribution: -50,
    items: [{ id: 'entry', sourceId: 'bank', amount: 50, origin: 'MANUAL', direction: 'OUT', occurredAt,
      reportDirection: 'OUT', reportAmount: 50, roomId: 'r', buildingId: 'b', adjustments: ['adjustment'], note: 'repair' }],
  })));
  render(<FinancePage {...props} route={route} />);
  await screen.findByText('repair');
  await waitFor(() => expect(properties.getRoomsByBuilding).toHaveBeenCalledWith('b'));
  click('Tải lại danh mục');
  await waitFor(() => expect(screen.queryByText('Tải lại danh mục')).toBeNull());
  click('Trang sau');
  expect(target().searchParams.get('page')).toBe('2');
  click('Trang trước');
  expect(target().searchParams.get('page')).not.toBe('1');
  fireEvent.change(screen.getByLabelText(/Số dòng/), { target: { value: '50' } });
  expect(target().searchParams.get('size')).toBe('50');
  expect(target().searchParams.get('fromDate')).toBe(scope.fromDate);
  click('Quay lại báo cáo');
  expect(target().pathname).toBe('/reports/finance');
});

function expenseReport() {
  const period = { totalGrossExpense: 100, totalExpenseDeductions: 0, totalNetExpense: 100,
    expenseCount: 1, deductionCount: 0, hasExpenseData: true, unknown, expenseWithoutProperty: 100,
    expenseWithoutPropertyCount: 1 };
  const trace = { path: '/api/v1/cash-ledger', financialImpact: 'OPERATING_EXPENSE', uncategorized: false,
    financialCategoryCode: 'REPAIR' };
  const category = { code: 'REPAIR', name: 'Repairs', ratio: '100.00', expenseDelta: 50, growthRate: '100', change: 'INCREASED',
    current: { grossExpense: 100, expenseDeductions: 0, netExpense: 100, expenseCount: 1 },
    previous: { grossExpense: 50, expenseDeductions: 0, netExpense: 50, expenseCount: 1 },
    currentDrillDown: { ...trace, ...scope }, previousDrillDown: { ...trace, ...prior } };
  return api.decodeExpenseBreakdownReport(wire({
    current: { ...period, ...scope }, previous: { ...period, ...prior, totalGrossExpense: 50, totalNetExpense: 50 },
    expenseDelta: 50, growthRate: '100', categories: [category], largestExpense: category, largestIncrease: category,
    ratioAvailable: true, comparisonProvisional: true, deductionRecognitionSupported: true, warnings: ['provisional'],
  }));
}

it('navigates between expense views and keeps previous-period transactions distinct', async () => {
  const route = parseExpenseBreakdownRoute('/reports/expense-breakdown', search)!;
  const load = vi.spyOn(api, 'getExpenseBreakdown').mockRejectedValueOnce(new api.FinanceApiError(401, 'expired'))
    .mockResolvedValue(expenseReport());
  const { rerender } = render(<ExpenseBreakdownPage {...props} route={route} />);
  fireEvent.click(await screen.findByText('Thử lại'));
  expect(props.onSessionExpired).toHaveBeenCalledOnce();
  await screen.findByText('provisional');
  fireEvent.click(screen.getByRole('button', { name: 'So sánh hai kỳ' }));
  expect(target().searchParams.get('view')).toBe('comparison');
  for (const view of ['net', 'comparison'] as const) {
    rerender(<ExpenseBreakdownPage {...props} route={{ ...route, view }} />);
    expect(screen.getByRole('button', { pressed: true })).toBeTruthy();
  }
  expect(load).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByLabelText('Xem chi tiết Repairs kỳ đối chiếu'));
  expect(target().searchParams.get('fromDate')).toBe(prior.fromDate);
  fireEvent.click(screen.getByLabelText('Sắp xếp theo Chi phí thuần'));
  expect(target().searchParams.get('order')).toBe('ASC');
  fireEvent.change(screen.getByLabelText(/Loại kỳ/), { target: { value: 'QUARTER' } });
  fireEvent.change(screen.getByLabelText('Ngày trong kỳ'), { target: { value: '2025-02-04' } });
  click('Áp dụng');
  expect(target().searchParams.get('toDate')).toBe('2025-03-31');
  fireEvent.change(screen.getByLabelText(/Loại kỳ/), { target: { value: 'CUSTOM' } });
  click('Áp dụng');
  expect(screen.getByText(/Chọn khoảng ngày hợp lệ/)).toBeTruthy();
  click('Khôi phục mặc định');
  expect(target().searchParams.has('fromDate')).toBe(false);
});

function profitReport() {
  return api.decodeProfitLossReport(wire({
    filter: scope, ...totals, status: 'POSITIVE', granularity: 'MONTH', provisional: true, unknown,
    byPeriod: [{ ...scope, totals, bucket: scope.fromDate, partial: false }],
    byBuilding: [{ id: 'b', name: 'Tower', totals, directExpense: 90, commonExpense: 10 }],
    byRoom: [{ id: 'r', buildingId: 'b', code: 'R1', roomRevenue: 300, directExpense: 90, directContribution: 210 }],
    byExpenseCategory: [{ code: 'REPAIR', name: 'Repairs', expense: 100, share: '100' }],
    buildingPagination: pagination, roomPagination: pagination, unallocated: { revenue: 0, expense: 0, profit: 0, profitMargin: null },
    method: 'Cash', notes: [], dataLimitations: [],
  }));
}

it('links profit metrics, building selection, expense categories and transaction details to their scopes', async () => {
  const route = parseProfitLossRoute('/reports/profit-loss', search + '&detail=metric%3DPROFIT_MARGIN')!;
  vi.spyOn(api, 'getProfitLossReport').mockResolvedValue(profitReport());
  vi.spyOn(api, 'getProfitLossDetails').mockResolvedValue(api.decodeProfitLossDetails(wire({
    ...pagination, totals, totalContribution: 200, entries: [{ cashEntryId: 'entry', amount: 300, contribution: 300,
      classification: 'REVENUE', origin: 'MANUAL', occurredAt, reportDirection: 'IN', paymentId: 'payment' }],
  })));
  render(<ProfitLossPage {...props} route={route} />);
  fireEvent.click(await screen.findByText('Tower'));
  expect(target().searchParams.get('selectedBuilding')).toBe('b');
  fireEvent.click(screen.getByLabelText('Sắp xếp theo Kết quả kinh doanh'));
  expect(target().searchParams.get('order')).toBe('ASC');
  click('Xem giao dịch trong kỳ');
  expect(target().searchParams.get('detail')).toContain('metric=PROFIT');
  click('Repairs');
  expect(target().searchParams.get('detail')).toContain('categoryCode=REPAIR');
  click('Mở sổ thu chi');
  expect(target().searchParams.get('entryId')).toBe('entry');
  click('Đóng chi tiết');
  expect(target().searchParams.has('detail')).toBe(false);
  click('Phân tích cơ cấu chi phí');
  expect(target().pathname).toBe('/reports/expense-breakdown');
});

it('sorts snapshot decimals numerically with unknown values last without modifying the original', () => {
  const report = profitReport();
  const building = report.byBuilding[0];
  for (const [id, profitMargin] of [['b2', null], ['b3', '9.9']] as const) {
    report.byBuilding.push({ ...building, id, totals: { ...building.totals, profitMargin } });
  }
  const page = profitLossSnapshotPage(report, { sort: 'PROFIT_MARGIN', order: 'ASC', groupSize: 2 });
  expect(page.byBuilding.map(item => item.id)).toEqual(['b3', 'b']);
  expect(page.buildingPagination.totalElements).toBe(3);
  const expense = expenseReport();
  expense.categories.push({ ...expense.categories[0], code: 'OTHER', ratio: '9.1' });
  expect(orderExpenseSnapshot(expense, { sort: 'RATIO', order: 'ASC' }).categories[0].code).toBe('OTHER');
  expect(expense.categories[0].code).toBe('REPAIR');
});
