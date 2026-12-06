import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SendInvoiceModal } from '../src/components/invoice/SendInvoiceModal';
import * as api from '../src/services/invoiceDispatchApi';
import type { SendInvoicePreview } from '../src/types/invoiceDispatch';

function makePreview(overrides: Partial<SendInvoicePreview> = {}): SendInvoicePreview {
  return {
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-2026-001',
    roomCode: 'P101',
    buildingName: 'Nhà Trọ A',
    customerId: 'cust-1',
    customerName: 'Nguyễn Văn A',
    customerPhone: '0901234567',
    customerEmail: 'khach@example.com',
    billingPeriodFrom: '2026-11-01',
    billingPeriodTo: '2026-11-30',
    dueDate: '2026-12-15',
    totalAmount: 3500000,
    paidAmount: 1000000,
    remainingAmount: 2500000,
    costSummary: [{ name: 'Tiền phòng', quantity: 1, unitPrice: 3500000, amount: 3500000 }],
    channels: {
      inApp: { available: true, defaultSelected: true, destination: 'Nguyễn Văn A', disabledReason: null },
      email: { available: true, defaultSelected: true, destination: 'khach@example.com', disabledReason: null },
    },
    defaultTitle: 'Thông báo hóa đơn INV-2026-001 kỳ 12/2026',
    maxCustomMessageLength: 500,
    paidResendWarningRequired: false,
    paidResendWarningMessage: null,
    cooldownActive: false,
    cooldownRemainingSeconds: 0,
    lastSentAt: null,
    ...overrides,
  };
}

describe('SendInvoiceModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders preview details and submits selected channels with custom message', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchSendInvoicePreview').mockResolvedValueOnce(makePreview());
    const sendSpy = vi.spyOn(api, 'sendInvoiceToCustomer').mockResolvedValueOnce({
      dispatchId: 'disp-1',
      invoiceId: 'inv-1',
      selectedChannels: ['IN_APP', 'EMAIL'],
      status: 'PENDING',
      paidResend: false,
      createdAt: '2026-12-06T04:00:00Z',
      message: 'Yêu cầu gửi hóa đơn đã được tiếp nhận và đang chuyển phát.',
    });
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(<SendInvoiceModal invoiceId="inv-1" onClose={onClose} onSuccess={onSuccess} />);

    expect(await screen.findByText('INV-2026-001')).toBeTruthy();
    expect(screen.getByText('Nguyễn Văn A')).toBeTruthy();
    expect(screen.getByText('Tiền phòng')).toBeTruthy();

    const textarea = screen.getByLabelText(/Lời nhắn gửi kèm/i);
    await user.type(textarea, 'Nhờ bạn thanh toán đúng hạn giúp mình nhé');
    await user.click(screen.getByRole('button', { name: 'Xác nhận gửi' }));

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith('inv-1', {
        channels: ['IN_APP', 'EMAIL'],
        customMessage: 'Nhờ bạn thanh toán đúng hạn giúp mình nhé',
        confirmPaidResend: false,
      });
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('disables unavailable channel with reason (3a) and allows single-channel send (4a)', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchSendInvoicePreview').mockResolvedValueOnce(
      makePreview({
        channels: {
          inApp: { available: true, defaultSelected: true, destination: 'Nguyễn Văn A', disabledReason: null },
          email: { available: false, defaultSelected: false, destination: null, disabledReason: 'Khách thuê chưa có địa chỉ email hợp lệ.' },
        },
      }),
    );
    const sendSpy = vi.spyOn(api, 'sendInvoiceToCustomer').mockResolvedValueOnce({
      dispatchId: 'disp-2',
      invoiceId: 'inv-1',
      selectedChannels: ['IN_APP'],
      status: 'PENDING',
      paidResend: false,
      createdAt: '2026-12-06T04:00:00Z',
      message: 'Yêu cầu gửi hóa đơn đã được tiếp nhận và đang chuyển phát.',
    });

    render(<SendInvoiceModal invoiceId="inv-1" onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect(await screen.findByText('Khách thuê chưa có địa chỉ email hợp lệ.')).toBeTruthy();
    const emailCheckbox = screen.getByRole('checkbox', { name: /Thư điện tử/i }) as HTMLInputElement;
    expect(emailCheckbox.disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Xác nhận gửi' }));
    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith('inv-1', expect.objectContaining({ channels: ['IN_APP'] }));
    });
  });

  it('requires confirmation checkbox when invoice is already paid (3b)', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchSendInvoicePreview').mockResolvedValueOnce(
      makePreview({
        paidAmount: 3500000,
        remainingAmount: 0,
        paidResendWarningRequired: true,
        paidResendWarningMessage: 'Hóa đơn này đã thanh toán đầy đủ. Bạn có muốn gửi lại thông tin hóa đơn để khách đối chiếu không?',
      }),
    );
    const sendSpy = vi.spyOn(api, 'sendInvoiceToCustomer').mockResolvedValueOnce({
      dispatchId: 'disp-3',
      invoiceId: 'inv-1',
      selectedChannels: ['IN_APP', 'EMAIL'],
      status: 'PENDING',
      paidResend: true,
      createdAt: '2026-12-06T04:00:00Z',
      message: 'Yêu cầu gửi hóa đơn đã được tiếp nhận và đang chuyển phát.',
    });

    render(<SendInvoiceModal invoiceId="inv-1" onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect(await screen.findByText(/Hóa đơn này đã thanh toán đầy đủ/i)).toBeTruthy();
    const submitBtn = screen.getByRole('button', { name: 'Xác nhận gửi' }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    await user.click(screen.getByRole('checkbox', { name: /Tôi xác nhận gửi lại thông tin hóa đơn/i }));
    expect(submitBtn.disabled).toBe(false);
    await user.click(submitBtn);

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith('inv-1', expect.objectContaining({ confirmPaidResend: true }));
    });
  });

  it('blocks submission during 30s cooldown (E4a) and cancels cleanly without POST (5a)', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchSendInvoicePreview').mockResolvedValueOnce(
      makePreview({ cooldownActive: true, cooldownRemainingSeconds: 20 }),
    );
    const sendSpy = vi.spyOn(api, 'sendInvoiceToCustomer');
    const onClose = vi.fn();

    render(<SendInvoiceModal invoiceId="inv-1" onClose={onClose} onSuccess={vi.fn()} />);

    expect(await screen.findByText(/Vui lòng đợi tối thiểu 30 giây/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Xác nhận gửi' }) as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('shows E2b error when customer has no contact channel', async () => {
    vi.spyOn(api, 'fetchSendInvoicePreview').mockRejectedValueOnce(
      new api.InvoiceDispatchApiError(
        400,
        'Khách thuê chưa có tài khoản ứng dụng hoặc địa chỉ email nhận thông báo. Vui lòng cập nhật thông tin liên hệ của khách thuê hoặc xuất tệp PDF (UC53) để gửi trực tiếp',
        'NOTIFICATION_NO_CONTACT_DESTINATION',
      ),
    );

    render(<SendInvoiceModal invoiceId="inv-1" onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect((await screen.findByRole('alert')).textContent).toContain('xuất tệp PDF (UC53)');
  });
});
