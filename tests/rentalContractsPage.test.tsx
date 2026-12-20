import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RentalContractsPage } from '../src/components/contracts/RentalContractsPage';
import { rentalContractApi, RentalContractApiError } from '../src/services/rentalContractApi';
import type { RentalContract } from '../src/types/rentalContract';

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RentalContractsPage (UC27 / UC28 / UC31)', () => {
  it('UC27_FUNC_001 [EP][Happy] loads overview, renders KPIs, status badges, and triggers filter navigation', async () => {
    const overviewSpy = vi.spyOn(rentalContractApi, 'getRentalOverview').mockResolvedValue({
      content: [activeContract, draftContract, terminatedContract],
      totalElements: 3,
      totalPages: 2,
      page: 0,
      size: 15,
      today: '2026-01-08',
      summary: {
        total: 3,
        active: 1,
        draft: 1,
        terminated: 1,
        expiring: 1,
        overdue: 0,
        outstanding: 1,
        monthly_rent: 4500000,
        missing: 4500000,
      },
      buildings: [{ id: 'b-1', name: 'Tòa A' }],
      balances: {
        'rc-1': { received: 0, refunded: 0 },
      },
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
    expect(overviewSpy).toHaveBeenCalled();

    // Filter by clicking KPI card "Sắp hết hạn"
    fireEvent.click(screen.getByRole('button', { name: /Sắp hết hạn/i }));
    expect(onNavigate).toHaveBeenCalledWith(expect.stringContaining('focus=expiring'));

    // Filter by status chip "Đang hiệu lực"
    fireEvent.click(screen.getByRole('button', { name: /^Đang hiệu lực 1$/i }));
    expect(onNavigate).toHaveBeenCalledWith(expect.stringContaining('status=ACTIVE'));

    // Filter by building dropdown
    fireEvent.change(screen.getByLabelText('Tòa nhà'), { target: { value: 'b-1' } });
    expect(onNavigate).toHaveBeenCalledWith(expect.stringContaining('buildingId=b-1'));
  });

  it('UC27_EXC_001 [EP][Negative] displays load error banner and invokes onSessionExpired on 401', async () => {
    vi.spyOn(rentalContractApi, 'getRentalOverview')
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
