import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DepositGrid } from '../src/components/contracts/DepositGrid';
import { parseDepositContractRoute } from '../src/utils/depositContractNavigation';
import type { DepositOverview } from '../src/types/depositContract';

const result: DepositOverview = {
  page: 0, size: 15, totalElements: 16, totalPages: 2, today: '2026-12-18',
  summary: { total: 16, reserved: 12, upcoming: 2, overdue: 1, outstanding: 5,
    missing: 500000, required: 12500000, cancelled: 1, draft: 1, converted: 2 },
  buildings: [{ id: 'b', name: 'Bình An' }],
  balances: { a: { received: 12000000, refunded: 0 } },
  content: [{ id: 'a', contractNumber: 'HDC-1', status: 'RESERVED', customerId: 'c',
    customerName: 'An', roomId: 'r', roomCode: 'P101', roomName: '101', floorLevel: 1,
    buildingName: 'Bình An', reservedFrom: '2026-12-16', moveInDate: '2026-12-17',
    amountRequired: 12500000, createdAt: '2026-12-16', updatedAt: '2026-12-16' }],
};

function show() {
  const onNavigate = vi.fn();
  const action = vi.fn();
  render(<DepositGrid route={{ keyword: 'An', buildingId: 'b' }} result={result}
    loading={false} failed={false} onRetry={action} onNavigate={onNavigate}
    onEdit={action} onCancel={action} onConvert={action} onCash={action} onDetail={action} onExport={action} />);
  return () => parseDepositContractRoute('/deposit-contracts', onNavigate.mock.lastCall?.[0].split('?')[1]);
}

it('preserves filters across sorting, tabs and pagination', () => {
  const route = show();
  expect(screen.getByText('Quá 1 ngày')).toBeTruthy();
  expect(screen.getByText('Cọc 16/12/2026')).toBeTruthy();
  expect(screen.getByText('Thiếu 500.000 VNĐ', { selector: 'td small' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cuối' }));
  expect(route()).toMatchObject({ page: 1, keyword: 'An', buildingId: 'b' });
  fireEvent.click(screen.getByRole('button', { name: 'Ngày nhận' }));
  expect(route()).toMatchObject({ sort: 'moveInDate', direction: 'desc' });
  fireEvent.click(screen.getByRole('button', { name: /Quá ngày nhận/ }));
  expect(route()).toMatchObject({ focus: 'overdue' });
  fireEvent.click(screen.getByRole('button', { name: /Đã hủy/ }));
  expect(route()).toMatchObject({ status: 'CANCELLED' });
});

it('debounces a search and retains the selected building', async () => {
  const route = show();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'minh' } });
  await waitFor(() => expect(route()).toMatchObject({ keyword: 'minh', buildingId: 'b' }));
});
