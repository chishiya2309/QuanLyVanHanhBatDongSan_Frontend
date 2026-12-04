import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '../src/types/dashboard';
import {
  dashboardMessages,
  type DashboardCharts,
  type DashboardFilterOptions,
  type DashboardSummary,
} from '../src/types/dashboardOverview';
import * as dashboardApi from '../src/services/dashboardApi';
import { DashboardOverviewPage } from '../src/components/dashboard/DashboardOverviewPage';

vi.mock('../src/services/dashboardApi', async () => {
  const actual = await vi.importActual<typeof import('../src/services/dashboardApi')>('../src/services/dashboardApi');
  return {
    ...actual,
    fetchDashboardFilterOptions: vi.fn(),
    fetchDashboardSummary: vi.fn(),
    fetchDashboardCharts: vi.fn(),
  };
});

const mockedOptions = vi.mocked(dashboardApi.fetchDashboardFilterOptions);
const mockedSummary = vi.mocked(dashboardApi.fetchDashboardSummary);
const mockedCharts = vi.mocked(dashboardApi.fetchDashboardCharts);

const hostUser: UserProfile = {
  id: 'u-1',
  fullName: 'Nguyễn Chủ Nhà',
  email: 'host@rentops.vn',
  phoneNumber: '0901234567',
  role: 'HOST',
  managedProperties: [],
};

const sampleOptions: DashboardFilterOptions = {
  areas: [
    { id: 'a1', name: 'Quận 1', active: true, statusLabel: null },
    { id: 'a2', name: 'Quận 7', active: false, statusLabel: 'Đã ngừng hoạt động' },
  ],
  buildings: [
    { id: 'b1', areaId: 'a1', name: 'Tòa A1', active: true, statusLabel: null },
    { id: 'b2', areaId: 'a2', name: 'Tòa B2', active: false, statusLabel: 'Đã ngừng hoạt động' },
  ],
};

function sampleSummary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    appliedFilter: {
      fromDate: '2026-05-01',
      toDate: '2026-05-15',
      preset: 'THIS_MONTH',
      areaId: null,
      areaName: null,
      areaActive: null,
      buildingId: null,
      buildingName: null,
      buildingActive: null,
      defaultFilter: true,
    },
    refreshedAt: '2026-05-15T03:30:00Z',
    refreshedAtDisplay: '10:30',
    roomStatusBlock: {
      status: 'OK',
      data: {
        asOfDate: '2026-05-15',
        totalActiveRooms: 10,
        occupiedRooms: 7,
        vacantRooms: 1,
        reservedRooms: 1,
        maintenanceRooms: 1,
        expiringSoonRooms: 2,
        expiryThresholdDays: 30,
      },
      errorMessage: null,
      empty: false,
      notes: ['Phòng sắp trống là chỉ số dự kiến tính theo hợp đồng dự kiến kết thúc trong 30 ngày tính từ mốc báo cáo.'],
    },
    debtBlock: {
      status: 'OK',
      data: {
        asOfDate: '2026-05-15',
        unpaidInvoiceCount: 3,
        totalCurrentDebt: 9_000_000,
        overdueInvoiceCount: 1,
        totalOverdueDebt: 3_500_000,
      },
      errorMessage: null,
      empty: false,
      notes: [],
    },
    financeBlock: {
      status: 'OK',
      data: {
        actualIncome: 25_000_000,
        actualExpense: 8_000_000,
        profitIncome: 20_000_000,
        profitExpense: 6_000_000,
        profit: 14_000_000,
        nonProfitIncome: 5_000_000,
        nonProfitExpense: 2_000_000,
        nonProfitBreakdown: {
          depositIn: 5_000_000,
          depositOut: 0,
          internalTransferIn: 0,
          internalTransferOut: 2_000_000,
          otherNonProfitIn: 0,
          otherNonProfitOut: 0,
        },
        hasUnallocatedParentEntries: false,
      },
      errorMessage: null,
      empty: false,
      notes: [],
    },
    drilldownHints: {
      vacantRooms: { status: 'VACANT' },
      expiringSoonRooms: { expiringSoon: 'true' },
      unpaidInvoices: { debtOnly: 'true' },
      overdueInvoices: { overdueOnly: 'true' },
      actualIncome: { direction: 'IN', fromDate: '2026-05-01', toDate: '2026-05-15' },
      actualExpense: { direction: 'OUT', fromDate: '2026-05-01', toDate: '2026-05-15' },
    },
    ...overrides,
  };
}

function sampleCharts(overrides: Partial<DashboardCharts> = {}): DashboardCharts {
  return {
    appliedFilter: sampleSummary().appliedFilter,
    refreshedAt: '2026-05-15T03:30:00Z',
    refreshedAtDisplay: '10:30',
    granularity: 'MONTHLY',
    financeChartBlock: {
      status: 'OK',
      data: [
        {
          key: '2026-01',
          label: 'T01 (20/01–31/01)',
          bucketStartDate: '2026-01-20',
          bucketEndDate: '2026-01-31',
          partialPeriod: true,
          actualIncome: 10_000_000,
          actualExpense: 3_000_000,
          profit: 7_000_000,
        },
      ],
      errorMessage: null,
      empty: false,
      notes: [],
    },
    occupancyChartBlock: {
      status: 'OK',
      data: [
        {
          key: '2026-01',
          label: 'T01 (20/01–31/01)',
          bucketStartDate: '2026-01-20',
          bucketEndDate: '2026-01-31',
          partialPeriod: true,
          occupiedRooms: 7,
          activeRooms: 10,
          occupancyRate: 70,
          insufficientHistory: false,
        },
      ],
      errorMessage: null,
      empty: false,
      notes: [],
    },
    ...overrides,
  };
}

describe('DashboardOverviewPage (UC09)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/');
    mockedOptions.mockResolvedValue(sampleOptions);
    mockedSummary.mockResolvedValue(sampleSummary());
    mockedCharts.mockResolvedValue(sampleCharts());
  });

  afterEach(() => {
    cleanup();
  });

  it('denies access for non-HOST users without calling APIs (2e)', () => {
    render(<DashboardOverviewPage user={{ ...hostUser, role: 'CUSTOMER' }} />);
    expect(screen.getByRole('alert').textContent).toContain(dashboardMessages.forbidden);
    expect(mockedSummary).not.toHaveBeenCalled();
  });

  it('loads default KPIs, non-profit breakdown, charts, and supports KPI drilldown (9c-10c)', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<DashboardOverviewPage user={hostUser} onNavigatePath={onNavigate} />);

    await waitFor(() => {
      expect(screen.getByTestId('refreshed-at').textContent).toContain('Cập nhật lúc 10:30');
    });

    expect(screen.getByTestId('non-profit-breakdown')).toBeTruthy();
    expect(screen.getAllByText('T01 (20/01–31/01)').length).toBeGreaterThan(0);

    // Toggle series on Finance chart (9c)
    const incomeLegend = screen.getByRole('button', { name: 'Thực thu' });
    expect(incomeLegend.getAttribute('aria-pressed')).toBe('true');
    await user.click(incomeLegend);
    expect(incomeLegend.getAttribute('aria-pressed')).toBe('false');

    // Drilldown clicks (9c-10c)
    await user.click(screen.getByRole('button', { name: /Phòng trống/i }));
    expect(onNavigate).toHaveBeenCalledWith('/rooms?status=VACANT');

    await user.click(screen.getByRole('button', { name: /Thực thu trong kỳ/i }));
    expect(onNavigate).toHaveBeenCalledWith(expect.stringContaining('/cash-ledger?'));
  });

  it('cascades area->building filter (9a), refreshes with refresh=true (9b), and keeps old filter on invalid input (11g)', async () => {
    const user = userEvent.setup();
    render(<DashboardOverviewPage user={hostUser} />);

    await waitFor(() => {
      expect(screen.getByTestId('applied-filter-label').textContent).toContain('01/05/2026 – 15/05/2026');
    });

    // Select building B2, then switch area to A1 -> building resets to ''
    const areaSelect = screen.getByLabelText('Khu vực') as HTMLSelectElement;
    const buildingSelect = screen.getByLabelText('Tòa nhà') as HTMLSelectElement;
    await user.selectOptions(buildingSelect, 'b2');
    expect(buildingSelect.value).toBe('b2');
    await user.selectOptions(areaSelect, 'a1');
    expect(buildingSelect.value).toBe('');

    // Refresh button calls API with refresh=true (9b)
    mockedSummary.mockResolvedValueOnce(sampleSummary({ refreshedAtDisplay: '10:45' }));
    mockedCharts.mockResolvedValueOnce(sampleCharts({ refreshedAtDisplay: '10:45' }));
    await user.click(screen.getByRole('button', { name: /Làm mới/i }));
    await waitFor(() => {
      expect(mockedSummary).toHaveBeenLastCalledWith(expect.any(Object), true, expect.any(AbortSignal));
      expect(screen.getByTestId('refreshed-at').textContent).toContain('Cập nhật lúc 10:45');
    });

    // Invalid date range (11g): shows error and keeps old applied filter label
    const fromInput = screen.getByLabelText('Từ ngày');
    const toInput = screen.getByLabelText('Đến ngày');
    await user.clear(fromInput);
    await user.type(fromInput, '2026-05-20');
    await user.clear(toInput);
    await user.type(toInput, '2026-05-10');
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));

    expect(screen.getByRole('alert').textContent).toContain(dashboardMessages.invalidDateOrder);
    expect(screen.getByTestId('applied-filter-label').textContent).toContain('01/05/2026 – 15/05/2026');
  });

  it('isolates ERROR (4l/7m) and INSUFFICIENT_HISTORY (5n) blocks without showing 0', async () => {
    mockedSummary.mockResolvedValueOnce(
      sampleSummary({
        roomStatusBlock: {
          status: 'INSUFFICIENT_HISTORY',
          data: null,
          errorMessage: dashboardMessages.insufficientHistory,
          empty: false,
          notes: [],
        },
        debtBlock: {
          status: 'ERROR',
          data: null,
          errorMessage: dashboardMessages.kpiLoadError,
          empty: false,
          notes: [],
        },
      }),
    );
    mockedCharts.mockResolvedValueOnce(
      sampleCharts({
        financeChartBlock: {
          status: 'ERROR',
          data: null,
          errorMessage: dashboardMessages.chartLoadError,
          empty: false,
          notes: [],
        },
      }),
    );

    render(<DashboardOverviewPage user={hostUser} />);

    await waitFor(() => {
      expect(screen.getByText(dashboardMessages.insufficientHistory)).toBeTruthy();
    });
    expect(screen.getByText(dashboardMessages.kpiLoadError)).toBeTruthy();
    expect(screen.getByText(dashboardMessages.chartLoadError)).toBeTruthy();
    // Finance KPI block still renders valid data
    expect(screen.getByText(/Thực thu trong kỳ/i)).toBeTruthy();
  });
});
