import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PropertyStatusTable } from '../src/components/dashboard/PropertyStatusTable';
import { MetricSection } from '../src/components/dashboard/MetricSection';
import { RevenueCashflowChart } from '../src/components/dashboard/RevenueCashflowChart';
import { UrgentTasksList } from '../src/components/dashboard/UrgentTasksList';
import { QuickActionBar } from '../src/components/dashboard/QuickActionBar';

afterEach(() => { vi.useRealTimers(); });

it('filters all attention states and clears room-specific feedback after 2.5s', () => {
  vi.useFakeTimers();
  const rooms = (['VACANT', 'OVERDUE', 'MAINTENANCE', 'EXPIRING'] as const).map((status, i) => ({
    id: status, roomNumber: 'R' + i, propertyName: 'Building', floor: 1, tenantName: i ? 'Tenant' : null,
    tenantPhone: null, status, statusLabel: status, monthlyRent: 1500000, overdueDays: 5, daysUntilExpiry: 10,
  }));
  render(<PropertyStatusTable rooms={rooms} />);
  const [all, ...filters] = screen.getAllByRole('tab');
  for (const tab of filters) {
    fireEvent.click(tab);
    expect(screen.getAllByRole('row')).toHaveLength(2);
    const room = screen.getByText(/^R\d$/).textContent;
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText(/Đã chọn/).textContent).toContain(room);
    act(() => { vi.advanceTimersByTime(2500); });
    expect(screen.queryByText(/Đã chọn/)).toBeNull();
  }
  fireEvent.click(all);
  expect(screen.getAllByRole('row')).toHaveLength(5);
});

it('reports the actual percentage on hover and keeps chart figures separate from monthly KPIs', () => {
  render(<>
    <MetricSection metrics={{
      occupancyRate: 50, totalRooms: 2, occupiedRooms: 1, vacantRooms: 1, monthlyRevenueActual: 7000000,
      monthlyRevenueExpected: 9000000, revenueGrowthMoM: 1, pendingIssuesCount: 2, urgentIssuesCount: 1,
      expiringContractsCount: 1, expiringDaysWindow: 30,
    }} />
    <RevenueCashflowChart data={[{ month: 'T6', actual: 5000000, expected: 10000000 }]} />
  </>);
  expect(screen.getByText(/1 \/ 2 phòng/)).toBeTruthy();
  const label = screen.getByText('T6');
  fireEvent.mouseEnter(label);
  expect(screen.getByText(/50.0% chỉ tiêu/)).toBeTruthy();
  expect(screen.getByText('5.000.000 ₫')).toBeTruthy();
  fireEvent.mouseLeave(label.closest('g')!);
  expect(screen.queryByText(/50.0% chỉ tiêu/)).toBeNull();
});

it('disables only the resolved urgent task and clears its feedback', () => {
  vi.useFakeTimers();
  const alerts = (['critical', 'warning', 'info'] as const).map(severity => ({
    id: severity, severity, actionText: severity, roomNumber: 'R1', propertyName: 'Building',
    category: 'MAINTENANCE' as const, title: 'Repair', description: 'Door', daysDiffText: 'Today',
  }));
  render(<UrgentTasksList alerts={alerts} />);
  fireEvent.click(screen.getByText('critical'));
  expect((screen.getByText(/Đã gửi xử lý/) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByText('warning') as HTMLButtonElement).disabled).toBe(false);
  expect(screen.getByText(/Đã kích hoạt/)).toBeTruthy();
  act(() => { vi.advanceTimersByTime(2500); });
  expect(screen.queryByText(/Đã kích hoạt/)).toBeNull();
});

it('maps dashboard shortcuts to their distinct destinations', () => {
  const action = vi.fn();
  render(<QuickActionBar onActionClick={action} />);
  for (const label of [/Tạo hợp đồng/, /Thêm khách/, /Ghi chỉ số/, /Báo sự cố/]) {
    fireEvent.click(screen.getByRole('button', { name: label }));
  }
  expect(action.mock.calls.flat()).toEqual(['create-contract', 'add-tenant', 'record-utilities', 'report-issue']);
});
