export type DashboardPreset =
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'LAST_7_DAYS'
  | 'LAST_30_DAYS'
  | 'THIS_QUARTER'
  | 'THIS_YEAR';

export const DASHBOARD_PRESETS: ReadonlyArray<{ value: DashboardPreset; label: string }> = [
  { value: 'THIS_MONTH', label: 'Tháng này' },
  { value: 'LAST_MONTH', label: 'Tháng trước' },
  { value: 'LAST_7_DAYS', label: '7 ngày qua' },
  { value: 'LAST_30_DAYS', label: '30 ngày qua' },
  { value: 'THIS_QUARTER', label: 'Quý này' },
  { value: 'THIS_YEAR', label: 'Năm nay' },
];

export type DashboardBlockStatus = 'OK' | 'INSUFFICIENT_HISTORY' | 'ERROR';

export interface DashboardBlock<T> {
  status: DashboardBlockStatus;
  data: T | null;
  errorMessage: string | null;
  empty: boolean;
  notes: string[];
}

export interface DashboardFilterDraft {
  preset: DashboardPreset | '';
  fromDate: string;
  toDate: string;
  areaId: string;
  buildingId: string;
}

export interface DashboardAppliedFilter {
  fromDate: string;
  toDate: string;
  preset: string | null;
  areaId: string | null;
  areaName: string | null;
  areaActive: boolean | null;
  buildingId: string | null;
  buildingName: string | null;
  buildingActive: boolean | null;
  defaultFilter: boolean;
}

export interface DashboardAreaOption {
  id: string;
  name: string;
  active: boolean;
  statusLabel: string | null;
}

export interface DashboardBuildingOption {
  id: string;
  areaId: string;
  name: string;
  active: boolean;
  statusLabel: string | null;
}

export interface DashboardFilterOptions {
  areas: DashboardAreaOption[];
  buildings: DashboardBuildingOption[];
}

export interface RoomStatusKpi {
  asOfDate: string;
  totalActiveRooms: number;
  occupiedRooms: number;
  vacantRooms: number;
  reservedRooms: number;
  maintenanceRooms: number;
  expiringSoonRooms: number;
  expiryThresholdDays: number;
}

export interface DebtKpi {
  asOfDate: string;
  unpaidInvoiceCount: number;
  totalCurrentDebt: number;
  overdueInvoiceCount: number;
  totalOverdueDebt: number;
}

export interface NonProfitBreakdown {
  depositIn: number;
  depositOut: number;
  internalTransferIn: number;
  internalTransferOut: number;
  otherNonProfitIn: number;
  otherNonProfitOut: number;
}

export interface FinanceKpi {
  actualIncome: number;
  actualExpense: number;
  profitIncome: number;
  profitExpense: number;
  profit: number;
  nonProfitIncome: number;
  nonProfitExpense: number;
  nonProfitBreakdown: NonProfitBreakdown;
  hasUnallocatedParentEntries: boolean;
}

export interface DashboardDrilldownHints {
  vacantRooms: Record<string, string>;
  expiringSoonRooms: Record<string, string>;
  unpaidInvoices: Record<string, string>;
  overdueInvoices: Record<string, string>;
  actualIncome: Record<string, string>;
  actualExpense: Record<string, string>;
}

export interface DashboardSummary {
  appliedFilter: DashboardAppliedFilter;
  refreshedAt: string;
  refreshedAtDisplay: string;
  roomStatusBlock: DashboardBlock<RoomStatusKpi>;
  debtBlock: DashboardBlock<DebtKpi>;
  financeBlock: DashboardBlock<FinanceKpi>;
  drilldownHints: DashboardDrilldownHints;
}

export type DashboardGranularity = 'DAILY' | 'MONTHLY';

export interface FinanceChartPoint {
  key: string;
  label: string;
  bucketStartDate: string;
  bucketEndDate: string;
  partialPeriod: boolean;
  actualIncome: number;
  actualExpense: number;
  profit: number;
}

export interface OccupancyChartPoint {
  key: string;
  label: string;
  bucketStartDate: string;
  bucketEndDate: string;
  partialPeriod: boolean;
  occupiedRooms: number;
  activeRooms: number;
  occupancyRate: number | null;
  insufficientHistory: boolean;
}

export interface DashboardCharts {
  appliedFilter: DashboardAppliedFilter;
  refreshedAt: string;
  refreshedAtDisplay: string;
  granularity: DashboardGranularity;
  financeChartBlock: DashboardBlock<FinanceChartPoint[]>;
  occupancyChartBlock: DashboardBlock<OccupancyChartPoint[]>;
}

export interface DashboardFieldErrors {
  fromDate?: string;
  toDate?: string;
  scope?: string;
  form?: string;
}

export const dashboardMessages = {
  sessionInvalid: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại',
  forbidden: 'Bạn không có quyền thực hiện chức năng này',
  missingFromDate: 'Vui lòng chọn ngày bắt đầu',
  missingToDate: 'Vui lòng chọn ngày kết thúc',
  invalidDateOrder: 'Ngày bắt đầu không được sau ngày kết thúc',
  toDateInFuture: 'Ngày kết thúc không được vượt quá ngày hiện tại',
  rangeTooLong: 'Khoảng thời gian lọc tối đa là 24 tháng. Vui lòng thu hẹp khoảng thời gian',
  invalidScope: 'Khu vực hoặc tòa nhà không hợp lệ hoặc bạn không có quyền truy cập',
  buildingNotInArea: 'Tòa nhà không thuộc khu vực được chọn',
  kpiLoadError: 'Không thể tải dữ liệu Dashboard. Vui lòng thử lại sau',
  chartLoadError: 'Không thể tải biểu đồ thống kê. Vui lòng thử lại sau',
  insufficientHistory: 'Không đủ dữ liệu lịch sử để cung cấp chỉ số tại mốc đã chọn',
  inactiveLabel: 'Đã ngừng hoạt động',
} as const;
