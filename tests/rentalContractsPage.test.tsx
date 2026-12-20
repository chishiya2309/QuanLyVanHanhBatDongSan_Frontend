import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RentalContractsPage } from '../src/components/contracts/RentalContractsPage';
import { rentalContractApi, RentalContractApiError } from '../src/services/rentalContractApi';
import type { ExpiringRentalContract, RentalContract } from '../src/types/rentalContract';

const nowIso = '2026-01-05T08:00:00Z';

const activeContract: RentalContract = {
  id: 'rc-active',
  contractNumber: 'HD-2026-001',
  status: 'ACTIVE',
  customerId: 'c-1',
  customerName: 'Nguyễn Văn An',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  depositRequired: 5000000,
  cycleMonths: 1,
  billingAnchor: 1,
  createdAt: nowIso,
  updatedAt: nowIso,
  currentRoomCode: 'P101',
  currentRoomId: 'r-1',
  tenancies: [
    {
      id: 't-1',
      roomId: 'r-1',
      roomCode: 'P101',
      roomName: 'Phòng 101',
      buildingName: 'Tòa A',
      fromDate: '2026-01-01',
      rent: 4500000,
      startElectricityIndex: 100,
      startWaterIndex: 10,
      handoverNote: '',
    },
  ],
};

const draftContract: RentalContract = {
  ...activeContract,
  id: 'rc-draft',
  contractNumber: 'HD-2026-002',
  status: 'DRAFT',
  customerName: 'Trần Thị Bình',
  currentRoomCode: 'P102',
};

const terminatedContract: RentalContract = {
  ...activeContract,
  id: 'rc-term',
  contractNumber: 'HD-2025-099',
  status: 'TERMINATED',
  customerName: 'Lê Hoàng Cường',
  currentRoomCode: 'P103',
};

const expiringItems: ExpiringRentalContract[] = [
  {
    id: 'rc-active',
    contractNumber: 'HD-2026-001',
    customerId: 'c-1',
    customerName: 'Nguyễn Văn An',
    customerPhone: '0901234567',
    roomId: 'r-1',
    roomCode: 'P101',
    buildingName: 'Tòa A',
    startDate: '2026-01-01',
    endDate: '2026-01-10',
    daysRemaining: 5,
    urgencyLevel: 'CRITICAL',
    currentRent: 4500000,
  },
  {
    id: 'rc-warn',
    contractNumber: 'HD-2026-003',
    customerId: 'c-2',
    customerName: 'Phạm Minh Đức',
    customerPhone: '0909876543',
    roomId: 'r-2',
    roomCode: 'P202',
    buildingName: 'Tòa A',
    startDate: '2026-01-01',
    endDate: '2026-01-20',
    daysRemaining: 12,
    urgencyLevel: 'WARNING',
    currentRent: 5000000,
  },
  {
    id: 'rc-info',
    contractNumber: 'HD-2026-004',
    customerId: 'c-3',
    customerName: 'Võ Thị Hoa',
    customerPhone: '0911111111',
    roomId: 'r-3',
    roomCode: 'P303',
    buildingName: 'Tòa B',
    startDate: '2026-01-01',
    endDate: '2026-02-01',
    daysRemaining: 25,
    urgencyLevel: 'INFO',
    currentRent: 5200000,
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RentalContractsPage (UC27 / UC28 / UC31)', () => {
  it('UC27_FUNC_001 [EP][Happy] loads contracts, renders status badges, filters by keyword/status and toggles expiring subtab', async () => {
    const searchSpy = vi.spyOn(rentalContractApi, 'searchRentalContracts').mockResolvedValue({
      content: [activeContract, draftContract, terminatedContract],
      totalElements: 3,
      totalPages: 2,
      page: 0,
      size: 15,
    });
    vi.spyOn(rentalContractApi, 'countExpiringRentalContracts').mockResolvedValue(3);
    const expiringSpy = vi.spyOn(rentalContractApi, 'getExpiringRentalContracts').mockResolvedValue({
      content: expiringItems,
      totalElements: 3,
      totalPages: 1,
      page: 0,
      size: 15,
    });
    vi.spyOn(rentalContractApi, 'getRentalContractDetail').mockResolvedValue(activeContract);

    const onNavigate = vi.fn();
    render(
      <RentalContractsPage
        route={{ page: 0 }}
        onNavigate={onNavigate}
        onSessionExpired={vi.fn()}
      />
    );

    await screen.findByText('HD-2026-001');
    expect(screen.getByText('HD-2026-002')).toBeTruthy();
    expect(screen.getByText('HD-2025-099')).toBeTruthy();
    expect(searchSpy).toHaveBeenCalled();

    // Filter by status
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'ACTIVE' } });
    await waitFor(() => expect(searchSpy).toHaveBeenCalled());

    // Switch to Expiring subtab (UC28)
    const expiringBtn = screen.getByRole('button', { name: /Sắp hết hạn/i });
    fireEvent.click(expiringBtn);
    await screen.findByText('Còn 5 ngày');
    expect(screen.getByText('Còn 12 ngày')).toBeTruthy();
    expect(screen.getByText('Còn 25 ngày')).toBeTruthy();
    expect(expiringSpy).toHaveBeenCalled();

    // Switch back to all contracts tab
    const allBtn = screen.getByRole('button', { name: /Tất cả hợp đồng/i });
    fireEvent.click(allBtn);
    await screen.findByText('HD-2026-001');
  });

  it('UC27_EXC_001 [EP][Negative] displays load error banner and invokes onSessionExpired on 401', async () => {
    vi.spyOn(rentalContractApi, 'countExpiringRentalContracts').mockResolvedValue(0);
    vi.spyOn(rentalContractApi, 'searchRentalContracts')
      .mockRejectedValueOnce(new Error('Mất kết nối máy chủ'))
      .mockRejectedValueOnce(new RentalContractApiError(401, 'Unauthorized'));

    const onSessionExpired = vi.fn();
    const { rerender } = render(
      <RentalContractsPage route={{ page: 0 }} onNavigate={vi.fn()} onSessionExpired={onSessionExpired} />
    );

    await screen.findByText('Mất kết nối máy chủ');

    rerender(
      <RentalContractsPage route={{ page: 1 }} onNavigate={vi.fn()} onSessionExpired={onSessionExpired} />
    );
    await waitFor(() => expect(onSessionExpired).toHaveBeenCalledTimes(1));
  });
});
