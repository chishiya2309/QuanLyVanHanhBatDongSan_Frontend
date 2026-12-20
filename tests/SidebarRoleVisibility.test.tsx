import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from '../src/components/dashboard/Sidebar';

describe('Sidebar role-based visibility', () => {
  it('shows only customer navigation items and hides unauthorized host/admin items for CUSTOMER', () => {
    render(
      <Sidebar
        showOverview={false}
        showRentalProfile
        showProvisionalCharges
        invoiceLink={{ path: '/invoices', label: 'Hóa đơn của tôi', active: true, onNavigate: vi.fn() }}
      />
    );

    expect(screen.getByText('Xem hồ sơ và phòng đang thuê')).toBeTruthy();
    expect(screen.getByText('Tạm tính dịch vụ')).toBeTruthy();
    expect(screen.getByText('Hóa đơn của tôi')).toBeTruthy();
    expect(screen.getByText('Dịch vụ & Tài chính')).toBeTruthy();

    expect(screen.queryByText('Vận hành')).toBeNull();
    expect(screen.queryByText('Tổng quan')).toBeNull();
    expect(screen.queryByText('Phòng & Căn hộ')).toBeNull();
    expect(screen.queryByText('Mặt bằng & Phòng')).toBeNull();
    expect(screen.queryByText('Khách thuê')).toBeNull();
    expect(screen.queryByText('Quản lý hợp đồng')).toBeNull();
    expect(screen.queryByText('Hợp đồng thuê')).toBeNull();
    expect(screen.queryByText('Tài khoản Host')).toBeNull();
  });

  it('shows only admin navigation items and hides host/customer sections for ADMIN', () => {
    render(
      <Sidebar
        showOverview={false}
        showHostAccounts
        showAutoDraftJobs
        platformSettingsLink={{
          path: '/admin/platform-settings',
          label: 'Cài đặt nền tảng',
          active: false,
          onNavigate: vi.fn(),
        }}
      />
    );

    expect(screen.getByText('Tài khoản')).toBeTruthy();
    expect(screen.getByText('Tài khoản Host')).toBeTruthy();
    expect(screen.getByText('Tiến trình hóa đơn tự động')).toBeTruthy();
    expect(screen.getByText('Cài đặt nền tảng')).toBeTruthy();

    expect(screen.queryByText('Vận hành')).toBeNull();
    expect(screen.queryByText('Dịch vụ & Tài chính')).toBeNull();
    expect(screen.queryByText('Tổng quan')).toBeNull();
    expect(screen.queryByText('Phòng & Căn hộ')).toBeNull();
    expect(screen.queryByText('Khách thuê')).toBeNull();
    expect(screen.queryByText('Quản lý hợp đồng')).toBeNull();
  });

  it('shows host operational, service, and invoice items while hiding admin/customer-only items for HOST', () => {
    render(
      <Sidebar
        showOverview
        showProperties
        showRooms
        showAssets
        showCustomers
        showContracts
        showServices
        showProvisionalCharges
        invoiceLink={{ path: '/host/invoices', label: 'Quản lý hóa đơn', active: false, onNavigate: vi.fn() }}
      />
    );

    expect(screen.getByText('Vận hành')).toBeTruthy();
    expect(screen.getByText('Tổng quan')).toBeTruthy();
    expect(screen.getByText('Cơ sở & Tòa nhà')).toBeTruthy();
    expect(screen.getByText('Mặt bằng & Phòng')).toBeTruthy();
    expect(screen.getByText('Khách thuê')).toBeTruthy();
    expect(screen.getByText('Quản lý hợp đồng')).toBeTruthy();
    expect(screen.queryByText('Hợp đồng đặt cọc')).toBeNull();
    expect(screen.queryByText('Hợp đồng thuê')).toBeNull();
    expect(screen.getByText('Quản lý hóa đơn')).toBeTruthy();

    expect(screen.queryByText('Phòng & Căn hộ')).toBeNull();
    expect(screen.queryByText('Xem hồ sơ và phòng đang thuê')).toBeNull();
    expect(screen.queryByText('Tài khoản Host')).toBeNull();
  });
});
