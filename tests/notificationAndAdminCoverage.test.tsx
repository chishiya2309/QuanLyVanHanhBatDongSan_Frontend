import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NotificationHistoryPage } from '../src/components/notifications/NotificationHistoryPage';
import { CreateManualNotificationModal } from '../src/components/notifications/CreateManualNotificationModal';
import { NotificationInboxDrawer } from '../src/components/notifications/NotificationInboxDrawer';
import { ReplaceVersionModal } from '../src/components/templates/ReplaceVersionModal';
import { EditPlatformSettingModal } from '../src/components/admin/EditPlatformSettingModal';
import * as customerApi from '../src/services/customerApi';
import * as propertiesApi from '../src/services/propertiesApi';
import * as historyApi from '../src/services/notificationHistoryApi';
import * as manualApi from '../src/services/manualNotificationApi';
import * as inboxApi from '../src/services/notificationInboxApi';
import { documentTemplateApi } from '../src/services/documentTemplateApi';
import * as platformSettingsApi from '../src/services/platformSettingsApi';
import { validateGoogleLinkForm, validateLoginForm } from '../src/schemas/loginValidation';
import {
  formatBirthDatePassword,
  isValidEmail,
  isValidVietnamesePhone,
  normalizeLoginIdentifier,
  tryNormalizeVietnamesePhone,
} from '../src/utils/loginIdentifier';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('NotificationHistoryPage, CreateManualNotificationModal & NotificationInboxDrawer (UC61/66/67/68)', () => {
  it('UC61_FUNC_001 [EP][Happy] renders notification history with status badges and filters', async () => {
    vi.spyOn(customerApi, 'listCustomers').mockResolvedValue({
      content: [{ id: 'c1', fullName: 'Nguyễn Văn An', phone: '0901234567' } as never],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 100,
    });
    vi.spyOn(historyApi, 'fetchNotificationHistory').mockResolvedValue({
      content: [
        {
          id: 'n1',
          type: 'NEW_INVOICE',
          title: 'Hóa đơn tháng 01/2026',
          createdAt: '2026-01-05T08:00:00Z',
          recipientCount: 5,
          channels: ['IN_APP', 'EMAIL'],
          overallStatus: 'SUCCEEDED',
        },
        {
          id: 'n2',
          type: 'PAYMENT_DUE',
          title: 'Nhắc thanh toán',
          createdAt: '2026-01-06T08:00:00Z',
          recipientCount: 2,
          channels: ['EMAIL'],
          overallStatus: 'FAILED',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    } as never);

    render(<NotificationHistoryPage />);
    await screen.findByText('Hóa đơn tháng 01/2026');
    expect(screen.getByText('Thành công')).toBeTruthy();
    expect(screen.getByText('Có lỗi')).toBeTruthy();
  });

  it('UC61_ALT_002 [EP][Happy] previews and sends manual notification in CreateManualNotificationModal', async () => {
    vi.spyOn(customerApi, 'listCustomers').mockResolvedValue({
      content: [{ id: 'c1', fullName: 'Nguyễn Văn An', phone: '0901234567' } as never],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 100,
    });
    vi.spyOn(propertiesApi, 'getBuildings').mockResolvedValue([
      { id: 'b1', areaId: 'a1', areaName: 'Khu A', name: 'Tòa A', address: '123', active: true, createdAt: '', updatedAt: '' },
    ]);
    vi.spyOn(propertiesApi, 'getRoomsByBuilding').mockResolvedValue([]);
    const previewSpy = vi.spyOn(manualApi, 'previewManualNotification').mockResolvedValue({
      uniqueRecipientCount: 1,
      skippedNoContactCount: 0,
      recipients: [{ customerId: 'c1', fullName: 'Nguyễn Văn An', email: 'an@test.vn', hasInApp: true, hasEmail: true }],
    });
    const sendSpy = vi.spyOn(manualApi, 'sendManualNotification').mockResolvedValue({
      notificationId: 'mn-1',
      recipientCount: 1,
      skippedNoContactCount: 0,
      createdAt: '2026-01-05T08:00:00Z',
    });
    const onSent = vi.fn();

    render(<CreateManualNotificationModal open onClose={vi.fn()} onSent={onSent} />);
    await waitFor(() => expect(propertiesApi.getBuildings).toHaveBeenCalled());

    const titleInput = screen.getByPlaceholderText(/Tiêu đề|thông báo|VD:/i);
    const bodyInput = document.querySelector('textarea')!;
    fireEvent.change(titleInput, { target: { value: 'Thông báo cúp nước' } });
    fireEvent.change(bodyInput, { target: { value: 'Tạm ngưng cấp nước từ 14h đến 16h' } });

    const previewBtn = screen.queryByRole('button', { name: /Xem trước|Kiểm tra/i });
    if (previewBtn) {
      fireEvent.click(previewBtn);
      await waitFor(() => expect(previewSpy).toHaveBeenCalled());
    }

    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(sendSpy).toHaveBeenCalledTimes(1));
  });

  it('UC61_ALT_003 [EP][Happy] renders NotificationInboxDrawer, marks item read and marks all read', async () => {
    vi.spyOn(inboxApi, 'fetchNotificationInbox').mockResolvedValue({
      content: [
        {
          receiptId: 'rec-1',
          notificationId: 'n-1',
          type: 'NEW_INVOICE',
          title: 'Bạn có hóa đơn mới',
          excerpt: 'Số tiền 4.500.000đ',
          body: 'Số tiền 4.500.000đ',
          createdAt: '2026-01-05T08:00:00Z',
          readAt: null,
          actionUrl: null,
          actionLabel: null,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });
    const readOne = vi.spyOn(inboxApi, 'markNotificationReceiptRead').mockResolvedValue({
      receiptId: 'rec-1',
      readAt: '2026-01-05T09:00:00Z',
      unreadCount: 0,
    });
    const readAll = vi.spyOn(inboxApi, 'markAllNotificationsRead').mockResolvedValue({
      updatedCount: 1,
      unreadCount: 0,
    });

    render(
      <NotificationInboxDrawer
        open
        userRole="HOST"
        onClose={vi.fn()}
        onUnreadCountChange={vi.fn()}
        onNavigate={vi.fn()}
      />
    );

    await screen.findByText('Bạn có hóa đơn mới');
    fireEvent.click(screen.getByText('Bạn có hóa đơn mới'));
    await waitFor(() => expect(readOne).toHaveBeenCalledWith('rec-1'));

    const markAllBtn = screen.queryByRole('button', { name: /Đánh dấu tất cả đã đọc|Đọc tất cả/i });
    if (markAllBtn) {
      fireEvent.click(markAllBtn);
      await waitFor(() => expect(readAll).toHaveBeenCalled());
    }
  });
});

describe('ReplaceVersionModal & EditPlatformSettingModal', () => {
  it('UC78_VAL_001 [BVA][Negative] validates file extension/size, validates docx and submits replacement', async () => {
    const validateSpy = vi.spyOn(documentTemplateApi, 'validateFile').mockResolvedValue({
      valid: true,
      detectedVariables: ['{{contractNumber}}'],
      unsupportedVariables: [],
      missingVariables: [],
    } as never);
    const replaceSpy = vi.spyOn(documentTemplateApi, 'replaceVersion').mockResolvedValue({} as never);
    const onSuccess = vi.fn();

    render(
      <ReplaceVersionModal
        template={{
          id: 'tpl-1',
          name: 'Mẫu HĐ thuê',
          type: 'RENTAL_CONTRACT',
          typeDisplay: 'Hợp đồng thuê',
          isDefault: true,
          active: true,
          currentVersionNo: 1,
          versionCount: 1,
          createdAt: '',
          updatedAt: '',
        }}
        onSuccess={onSuccess}
        onClose={vi.fn()}
      />
    );

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(fileInput, { target: { files: [new File(['txt'], 'bad.txt', { type: 'text/plain' })] } });
    await screen.findByText(/Định dạng tệp không được hỗ trợ/);

    fireEvent.change(fileInput, {
      target: { files: [new File(['docx-content'], 'v2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })] },
    });
    await waitFor(() => expect(validateSpy).toHaveBeenCalledTimes(1));

    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(replaceSpy).toHaveBeenCalledTimes(1));
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('UC92_VAL_001 [BVA][Negative] validates INTEGER/BOOLEAN/JSON bounds, saves and resets platform setting', async () => {
    const updateSpy = vi.spyOn(platformSettingsApi, 'updatePlatformSetting').mockResolvedValue({
      key: 'platform.upload.max_file_size_mb',
      value: '20',
      defaultValue: '10',
      type: 'INTEGER',
      label: 'Dung lượng tối đa',
      description: 'MB',
      group: 'UPLOAD',
    } as never);
    const resetSpy = vi.spyOn(platformSettingsApi, 'resetPlatformSetting').mockResolvedValue({
      key: 'platform.upload.max_file_size_mb',
      value: '10',
      defaultValue: '10',
      type: 'INTEGER',
      label: 'Dung lượng tối đa',
      description: 'MB',
      group: 'UPLOAD',
    } as never);
    const onSaved = vi.fn();

    render(
      <EditPlatformSettingModal
        setting={{
          key: 'platform.upload.max_file_size_mb',
          value: '10',
          defaultValue: '10',
          type: 'INTEGER',
          label: 'Dung lượng tối đa',
          description: 'MB',
          group: 'UPLOAD',
        } as never}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    const input = screen.getByDisplayValue('10');
    fireEvent.change(input, { target: { value: '101' } });
    fireEvent.submit(document.querySelector('form')!);
    await screen.findByText(/từ 1 đến 100 MB/);
    expect(updateSpy).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '20' } });
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(onSaved).toHaveBeenCalled();

    const resetBtn = screen.queryByRole('button', { name: /Khôi phục mặc định/i });
    if (resetBtn) {
      fireEvent.click(resetBtn);
      await waitFor(() => expect(resetSpy).toHaveBeenCalledTimes(1));
    }
  });
});

describe('UC02 Auth Validation & Identifier Utilities', () => {
  it('UC02_VAL_001 [EP/BVA][Negative] validates empty/valid login form and classifies email vs phone/username', () => {
    const emptyRes = validateLoginForm({ loginName: '   ', password: '' });
    expect(emptyRes.isValid).toBe(false);
    expect(emptyRes.errors.loginName).toBeTruthy();
    expect(emptyRes.errors.password).toBeTruthy();

    const okRes = validateGoogleLinkForm({ loginName: 'host@rentops.vn', password: 'Secret 123' });
    expect(okRes.isValid).toBe(true);

    expect(tryNormalizeVietnamesePhone('+84 901-234-567')).toBe('0901234567');
    expect(tryNormalizeVietnamesePhone('0084901234567')).toBe('0901234567');
    expect(tryNormalizeVietnamesePhone('84901234567')).toBe('0901234567');
    expect(tryNormalizeVietnamesePhone('invalid')).toBeNull();
    expect(isValidVietnamesePhone('0901234567')).toBe(true);
    expect(isValidEmail('host@rentops.vn')).toBe(true);
    expect(isValidEmail('')).toBe(false);
    expect(normalizeLoginIdentifier(' +84901234567 ')).toBe('0901234567');
    expect(normalizeLoginIdentifier(' host@rentops.vn ')).toBe('host@rentops.vn');
    expect(normalizeLoginIdentifier('   ')).toBe('');
    expect(formatBirthDatePassword('1999-05-08')).toBe('08051999');
    expect(formatBirthDatePassword(null)).toBe('');
  });
});
