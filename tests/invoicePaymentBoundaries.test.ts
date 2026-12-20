import { describe, expect, it } from 'vitest';
import { AuthApiError } from '../src/services/authErrors';
import { paymentMessages, type PaymentSource } from '../src/types/roomPaymentPolicy';
import { paymentDraft, validatePaymentDraft } from '../src/utils/roomPaymentPolicyValidation';
import {
  formatChannelList, formatNotificationStatusLabel, formatRentalStatusLabel, formatVndExact,
  isUncertainSubmissionError, mapIssuanceErrorGuidance,
} from '../src/utils/invoiceIssuanceHelpers';

describe('UC42 · phương thức thanh toán', () => {
  const cash: PaymentSource = { id: 'cash', name: 'Quỹ', active: true, type: 'CASH', bankDetails: null };
  const draft = { ...paymentDraft(), allowCash: true, cashDefaultId: cash.id };
  const choices = { CASH: [cash], BANK: null };

  it('cho phép chỉ dùng tiền mặt, yêu cầu nguồn khi bật chuyển khoản', () => {
    expect(validatePaymentDraft(paymentDraft(), choices)).toEqual({ allowCash: paymentMessages.methods });
    expect(validatePaymentDraft(draft, choices)).toEqual({});
    expect(validatePaymentDraft({ ...draft, allowTransfer: true }, choices))
      .toEqual({ bankDefaultId: paymentMessages.required });
  });

  it.each([
    [null, paymentMessages.sources],
    [[], paymentMessages.sourceInvalid],
    [[{ ...cash, type: 'BANK' as const }], paymentMessages.sourceType],
    [[{ ...cash, active: false }], paymentMessages.inactive],
  ] as [PaymentSource[] | null, string][])('từ chối nguồn không hợp lệ %j', (sources, message) => {
    expect(validatePaymentDraft(draft, { ...choices, CASH: sources })).toEqual({ cashDefaultId: message });
  });
});

describe('UC50 · phát hành hóa đơn', () => {
  it('không làm tròn số nguyên lớn hoặc nhầm số tiền thiếu với 0', () => {
    expect(formatVndExact('9007199254740993').replace(/\D/g, '')).toBe('9007199254740993');
    expect(formatVndExact('0')).toContain('0');
    expect(formatVndExact(null)).toBe('—');
  });

  it('phân biệt yêu cầu bị hủy, xung đột và mất kết nối', () => {
    expect(isUncertainSubmissionError(new DOMException('Cancel', 'AbortError'))).toBe(false);
    expect(isUncertainSubmissionError(new AuthApiError(409, 'Conflict'))).toBe(false);
    for (const error of [new Error('Offline'), new AuthApiError(0, ''), new AuthApiError(500, '')]) {
      expect(isUncertainSubmissionError(error)).toBe(true);
    }
  });

  it('đưa người dùng về đúng bản nháp khi dữ liệu đã thay đổi', () => {
    const context = { invoiceId: 'A/B' };
    const guidance = (code: string) => mapIssuanceErrorGuidance(new AuthApiError(409, 'Retry', {}, code), context);
    expect(guidance('INVOICE_STALE_SOURCE')).toMatchObject({
      needsReloadReview: true, fixRoute: { href: '/invoices/host/A%2FB' },
    });
    expect(guidance('INVOICE_NO_LINES').fixRoute?.href).toBe('/invoices/host/A%2FB');
    expect(guidance('INVOICE_NO_PAYMENT_METHOD').fixRoute).toBeUndefined();
    expect(guidance('UNKNOWN')).toEqual({ message: 'Retry' });
  });

  it('giữ trạng thái phát hành khi gửi thông báo lỗi và hiển thị kênh mới', () => {
    expect(formatNotificationStatusLabel('FAILED')).toContain('vẫn đã phát hành');
    expect(formatNotificationStatusLabel(null)).toContain('Chưa có');
    expect(formatChannelList(['EMAIL', 'SMS'])).toBe('Email, SMS');
    expect(formatChannelList([])).toContain('Không có');
    expect(formatRentalStatusLabel('TERMINATED')).toContain('Đã kết thúc');
    expect(formatRentalStatusLabel(null)).toBe('—');
  });
});
