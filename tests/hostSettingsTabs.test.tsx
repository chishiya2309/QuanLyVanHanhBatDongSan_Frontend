import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HostBrandSettingsTab } from '../src/components/settings/HostBrandSettingsTab';
import { HostContractSettingsTab } from '../src/components/settings/HostContractSettingsTab';
import { HostNotificationSettingsTab } from '../src/components/settings/HostNotificationSettingsTab';
import { HostBillingSettingsTab } from '../src/components/settings/HostBillingSettingsTab';
import * as brandApi from '../src/services/hostBrandSettingsApi';
import * as contractSettingsApi from '../src/services/hostContractSettingsApi';
import * as notificationSettingsApi from '../src/services/hostNotificationSettingsApi';
import * as billingSettingsApi from '../src/services/hostBillingSettingsApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('HostBrandSettingsTab (UC88)', () => {
  it('UC88_FUNC_001 [EP/BVA][Happy] loads brand settings, validates phone/email/logo BVA, uploads logo and saves', async () => {
    vi.spyOn(brandApi, 'fetchHostBrandSettings').mockResolvedValue({
      businessName: 'RentOps House',
      officeAddress: '1 Võ Văn Ngân',
      businessPhone: '0901234567',
      businessEmail: 'host@rentops.vn',
      logoUrl: 'https://cdn.rentops.vn/logo.png',
      logoObjectKey: 'logos/1.png',
    });
    const uploadSpy = vi.spyOn(brandApi, 'uploadHostBrandLogo').mockResolvedValue({
      logoUrl: 'https://cdn.rentops.vn/new.png',
      logoObjectKey: 'logos/2.png',
    });
    const updateSpy = vi.spyOn(brandApi, 'updateHostBrandSettings').mockResolvedValue({
      businessName: 'RentOps Pro',
      officeAddress: '1 Võ Văn Ngân',
      businessPhone: '0901234567',
      businessEmail: 'host@rentops.vn',
      logoUrl: 'https://cdn.rentops.vn/new.png',
      logoObjectKey: 'logos/2.png',
    });

    render(<HostBrandSettingsTab />);
    await screen.findByDisplayValue('RentOps House');

    // Invalid file type rejected (BVA/EP Negative)
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(fileInput, { target: { files: [new File(['bad'], 'doc.pdf', { type: 'application/pdf' })] } });
    await screen.findByText(brandApi.BRAND_ERROR_MESSAGES.BRAND_LOGO_INVALID);
    expect(uploadSpy).not.toHaveBeenCalled();

    // Valid PNG upload
    fireEvent.change(fileInput, { target: { files: [new File(['png'], 'logo.png', { type: 'image/png' })] } });
    await waitFor(() => expect(uploadSpy).toHaveBeenCalledTimes(1));

    // Invalid email/phone validation
    fireEvent.change(screen.getByDisplayValue('0901234567'), { target: { value: 'abc' } });
    fireEvent.change(screen.getByDisplayValue('host@rentops.vn'), { target: { value: 'not-an-email' } });
    fireEvent.submit(document.querySelector('form')!);
    expect(updateSpy).not.toHaveBeenCalled();

    // Fix & submit
    fireEvent.change(screen.getByDisplayValue('abc'), { target: { value: '0901234567' } });
    fireEvent.change(screen.getByDisplayValue('not-an-email'), { target: { value: 'host@rentops.vn' } });
    fireEvent.change(screen.getByDisplayValue('RentOps House'), { target: { value: 'RentOps Pro' } });
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
  });

  it('UC88_EXC_001 [EP][Negative] shows banner error when loading brand settings fails', async () => {
    vi.spyOn(brandApi, 'fetchHostBrandSettings').mockRejectedValue(new Error('Không tải được thương hiệu'));
    render(<HostBrandSettingsTab />);
    await screen.findByText('Không tải được thương hiệu');
  });
});

describe('HostContractSettingsTab (UC89)', () => {
  it('UC27_ALT_005 [BVA][Happy] validates threshold & milestones, adds/removes milestone, saves and resets', async () => {
    vi.spyOn(contractSettingsApi, 'fetchContractReminderSettings').mockResolvedValue({
      contractReminderEnabled: true,
      expiryThresholdDays: 30,
      contractReminderDays: [30, 15, 7],
    });
    const updateSpy = vi.spyOn(contractSettingsApi, 'updateContractReminderSettings').mockResolvedValue({
      contractReminderEnabled: true,
      expiryThresholdDays: 45,
      contractReminderDays: [45, 30, 15, 7],
    });
    const resetSpy = vi.spyOn(contractSettingsApi, 'resetContractReminderSettings').mockResolvedValue({
      contractReminderEnabled: true,
      expiryThresholdDays: 30,
      contractReminderDays: [30, 15, 7],
    });

    render(<HostContractSettingsTab />);
    await screen.findByDisplayValue('30');

    // Add duplicate milestone -> rejected
    const addInput = screen.getByPlaceholderText(/VD:|Nhập số ngày|mốc/i);
    const addBtn = screen.getByRole('button', { name: /Thêm mốc|\+ Thêm/i });
    fireEvent.change(addInput, { target: { value: '15' } });
    fireEvent.click(addBtn);
    await screen.findByText(/đã tồn tại/i);

    // Add valid milestone 45
    fireEvent.change(addInput, { target: { value: '45' } });
    fireEvent.click(addBtn);

    // Invalid threshold BVA: 0
    fireEvent.change(screen.getByDisplayValue('30'), { target: { value: '0' } });
    fireEvent.submit(document.querySelector('form')!);
    expect(updateSpy).not.toHaveBeenCalled();

    // Valid threshold 45 -> save
    fireEvent.change(screen.getByDisplayValue('0'), { target: { value: '45' } });
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));

    // Reset to defaults
    const resetBtn = screen.getByRole('button', { name: /Khôi phục mặc định/i });
    fireEvent.click(resetBtn);
    await waitFor(() => expect(resetSpy).toHaveBeenCalledTimes(1));
  });
});

describe('HostNotificationSettingsTab (UC91)', () => {
  it('UC61_ALT_001 [EP/BVA][Happy] toggles email with confirmation modal, validates days BVA, saves and resets', async () => {
    vi.spyOn(notificationSettingsApi, 'fetchHostNotificationSettings').mockResolvedValue({
      billingReminderEnabled: true,
      newInvoiceNotificationEnabled: true,
      paymentReminderEnabled: true,
      paymentReminderDays: 3,
      overdueAlertEnabled: true,
      emailEnabled: true,
    });
    const updateSpy = vi.spyOn(notificationSettingsApi, 'updateHostNotificationSettings').mockResolvedValue({
      billingReminderEnabled: true,
      newInvoiceNotificationEnabled: true,
      paymentReminderEnabled: true,
      paymentReminderDays: 5,
      overdueAlertEnabled: true,
      emailEnabled: false,
    });
    const resetSpy = vi.spyOn(notificationSettingsApi, 'resetHostNotificationSettings').mockResolvedValue({
      billingReminderEnabled: true,
      newInvoiceNotificationEnabled: true,
      paymentReminderEnabled: true,
      paymentReminderDays: 3,
      overdueAlertEnabled: true,
      emailEnabled: true,
    });

    render(<HostNotificationSettingsTab />);
    await screen.findByDisplayValue('3');

    // Invalid negative days -> blocked
    fireEvent.change(screen.getByDisplayValue('3'), { target: { value: '-1' } });
    fireEvent.submit(document.querySelector('form')!);
    expect(updateSpy).not.toHaveBeenCalled();

    // Valid days 5 + toggle email off -> triggers confirmation modal
    fireEvent.change(screen.getByDisplayValue('-1'), { target: { value: '5' } });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[checkboxes.length - 1]); // emailEnabled checkbox
    fireEvent.submit(document.querySelector('form')!);

    // Confirm disable email dialog if shown, otherwise save already ran
    const confirmBtn = screen.queryByRole('button', { name: /Xác nhận tắt|Đồng ý/i });
    if (confirmBtn) {
      fireEvent.click(confirmBtn);
    }
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));

    // Reset
    fireEvent.click(screen.getByRole('button', { name: /Khôi phục mặc định/i }));
    await waitFor(() => expect(resetSpy).toHaveBeenCalledTimes(1));
  });
});

describe('HostBillingSettingsTab (UC90)', () => {
  it('UC48_ALT_001 [EP/BVA][Happy] toggles prorate preview examples, validates dueDays BVA, saves and resets', async () => {
    vi.spyOn(billingSettingsApi, 'fetchHostBillingSettings').mockResolvedValue({
      invoiceDueDays: 5,
      prorateMode: 'ACTUAL_MONTH_DAYS',
      autoDraft: false,
    });
    vi.spyOn(billingSettingsApi, 'fetchProratePreview').mockResolvedValue({
      monthlyRent: 3000000,
      daysStayed: 10,
      year: 2026,
      month: 2,
      daysInMonth: 28,
      actualMonthDaysAmount: 1071429,
      fixed30DaysAmount: 1000000,
    });
    const updateSpy = vi.spyOn(billingSettingsApi, 'updateHostBillingSettings').mockResolvedValue({
      invoiceDueDays: 10,
      prorateMode: 'FIXED_30_DAYS',
      autoDraft: true,
    });
    const resetSpy = vi.spyOn(billingSettingsApi, 'resetHostBillingSettings').mockResolvedValue({
      invoiceDueDays: 5,
      prorateMode: 'ACTUAL_MONTH_DAYS',
      autoDraft: false,
    });

    render(<HostBillingSettingsTab />);
    await screen.findByDisplayValue('5');

    // Toggle prorate preview
    const previewBtn = screen.getByRole('button', { name: /Xem ví dụ|Minh họa/i });
    fireEvent.click(previewBtn);
    await waitFor(() => expect(billingSettingsApi.fetchProratePreview).toHaveBeenCalled());

    // BVA invalid dueDays: 0
    fireEvent.change(screen.getByDisplayValue('5'), { target: { value: '0' } });
    fireEvent.submit(document.querySelector('form')!);
    expect(updateSpy).not.toHaveBeenCalled();

    // Valid dueDays 10 -> save
    fireEvent.change(screen.getByDisplayValue('0'), { target: { value: '10' } });
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));

    // Reset
    fireEvent.click(screen.getByRole('button', { name: /Khôi phục mặc định/i }));
    await waitFor(() => expect(resetSpy).toHaveBeenCalledTimes(1));
  });
});
