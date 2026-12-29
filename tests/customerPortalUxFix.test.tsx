import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RentalProfilePage } from '../src/components/rentalProfile/RentalProfilePage';
import VietQrPayment from '../src/components/invoice/VietQrPayment';
import * as rentalProfileApi from '../src/services/rentalProfileApi';

vi.mock('../src/services/rentalProfileApi', async () => {
  const actual = await vi.importActual<typeof rentalProfileApi>('../src/services/rentalProfileApi');
  return {
    ...actual,
    getRentalProfile: vi.fn(),
  };
});

describe('Customer Portal UX Fixes & Contract Visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays contract terms, rent, deposit, handed-over assets, and quick links in RentalProfilePage', async () => {
    vi.mocked(rentalProfileApi.getRentalProfile).mockResolvedValue({
      profile: {
        fullName: 'Hoàng Văn K',
        phone: '0901234567',
        email: 'k@example.com',
        identityType: 'CCCD',
        identityNo: '079099001234',
        birthDate: '1999-05-12',
        address: 'TP.HCM',
      },
      roomsStatus: 'LOADED',
      roomsMessage: null,
      rooms: [
        {
          code: 'P103',
          name: 'Phòng 103',
          area: 28,
          floor: 'Tầng 1',
          buildingName: 'Tòa nhà A',
          buildingAddress: '258 Hoàng Hoa Thám',
          contractNumber: 'HD-2026-001',
          rent: 3500000,
          depositRequired: 3500000,
          startDate: '2026-01-01',
          endDate: '2026-12-31',
          assets: [
            { name: 'Máy lạnh Daikin', condition: 'GOOD' },
            { name: 'Giường gỗ', condition: 'GOOD' },
          ],
        },
      ],
    });

    const onNavigatePath = vi.fn();
    render(
      <RentalProfilePage
        allowed
        onSessionExpired={vi.fn()}
        onNavigatePath={onNavigatePath}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByText('HD-2026-001').length).toBeGreaterThan(0);
    });

    expect(screen.getAllByText(/01\/01\/2026 – 31\/12\/2026/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Máy lạnh Daikin \(Tốt\), Giường gỗ \(Tốt\)/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Hóa đơn & thanh toán VietQR/i }));
    expect(onNavigatePath).toHaveBeenCalledWith('/invoices/customer');
  });

  it('renders prominent green confirmation banner when VietQR receipt is pending host approval', () => {
    const { container } = render(
      <VietQrPayment
        entry={{ kind: 'customer', invoiceId: 'inv-1' }}
        invoiceNumber="HD-2026-001"
        remaining="3500000"
        transferable
        transfer={{ status: 'AVAILABLE' }}
        pending
        pendingAmount="3500000"
        onSubmitted={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );

    const banner = container.querySelector('.vietqr-status-banner');
    expect(banner).toBeTruthy();
    expect(container.querySelector('#vietqr-payment-section')).toBeTruthy();
    expect(screen.getByText('Đang chờ chủ trọ xác nhận')).toBeTruthy();
  });

  it('collapses handed-over assets into a details toggle when room has more than 3 assets', async () => {
    vi.mocked(rentalProfileApi.getRentalProfile).mockResolvedValue({
      profile: {
        fullName: 'Anh Đức',
        phone: '0909999999',
        email: null,
        identityType: null,
        identityNo: null,
        birthDate: null,
        address: null,
      },
      roomsStatus: 'LOADED',
      roomsMessage: null,
      rooms: [
        {
          code: 'P205',
          name: 'Phòng 205',
          area: 25,
          floor: 'Tầng 2',
          buildingName: 'Tòa A',
          buildingAddress: '123 Lê Lợi',
          assets: [
            { name: 'Máy lạnh', condition: 'GOOD' },
            { name: 'Giường gỗ', condition: 'GOOD' },
            { name: 'Tủ quần áo', condition: 'GOOD' },
            { name: 'Bàn làm việc', condition: 'GOOD' },
          ],
        },
      ],
    });

    render(<RentalProfilePage allowed onSessionExpired={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getAllByText('Xem danh sách 4 tài sản bàn giao').length).toBeGreaterThan(0);
    });
  });
});
