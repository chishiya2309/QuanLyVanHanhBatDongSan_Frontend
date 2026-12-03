// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import VietQrPayment from '../src/components/invoice/VietQrPayment';
import { AuthApiError } from '../src/services/authErrors';
import * as api from '../src/services/vietQrPaymentApi';

vi.mock('../src/services/vietQrPaymentApi', async importOriginal => ({
  ...await importOriginal<typeof api>(),
  fetchVietQr: vi.fn(),
  submitReceipt: vi.fn(),
}));

const transfer = {
  status: 'READY', bankName: 'Ngân hàng A', accountNumber: '123456',
  accountHolder: 'Chủ tài khoản', reference: 'HD045', amount: '3500000', png: 'aW1hZ2U=',
};
const result: api.ReceiptResult = {
  status: 'SUBMITTED', requiresConfirmation: false, message: '', proofId: 'proof-1',
  matchStatus: 'EXACT_MATCH', mismatchWarning: null,
};
const refresh = vi.fn();
const qr = vi.mocked(api.fetchVietQr);
const submit = vi.mocked(api.submitReceipt);
const file = new File(['test'], 'receipt.png', { type: 'image/png' });
const pay = 'Thanh toán chuyển khoản (VietQR)';
const send = 'Gửi xác nhận thanh toán';
const upload = 'Tải lên ảnh biên lai chuyển khoản';

function Scenario({ entry = { invoiceId: 'inv-45' }, initialAmount, status = 'READY', transferable = true }: {
  entry?: api.PaymentEntry; initialAmount?: string; status?: string; transferable?: boolean;
}) {
  const [pendingAmount, setPendingAmount] = useState(initialAmount);
  return <VietQrPayment entry={entry} invoiceNumber="HD045" remaining="3500000"
    transfer={{ ...transfer, status }} transferable={transferable} pending={Boolean(pendingAmount)}
    pendingAmount={pendingAmount} onSubmitted={setPendingAmount} onRefresh={refresh} />;
}

function selectImage(selected = file) {
  fireEvent.change(screen.getByLabelText(upload), { target: { files: [selected] } });
}

beforeEach(() => {
  qr.mockReset().mockResolvedValue(transfer);
  submit.mockReset().mockResolvedValue(result);
  refresh.mockClear();
  vi.stubGlobal('URL', Object.assign(class extends URL {}, {
    createObjectURL: vi.fn(() => 'blob:receipt'), revokeObjectURL: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('requests the full QR, validates the partial amount and hides the previous QR until updated', async () => {
  render(<Scenario />);
  fireEvent.click(screen.getByRole('button', { name: pay }));
  await screen.findByRole('img', { name: 'Mã VietQR chuyển khoản' });
  expect(qr).toHaveBeenCalledWith({ invoiceId: 'inv-45' }, undefined, expect.any(AbortSignal));
  expect(screen.getByRole('link', { name: 'Lưu ảnh mã QR' }).getAttribute('download')).toBe('HD045-VietQR.png');

  fireEvent.click(screen.getByRole('button', { name: 'Thanh toán số tiền khác' }));
  const amount = screen.getByLabelText('Số tiền chuyển (VND)');
  fireEvent.change(amount, { target: { value: '3500000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cập nhật mã QR' }));
  expect(screen.queryByRole('img', { name: 'Mã VietQR chuyển khoản' })).toBeNull();
  expect(qr).toHaveBeenCalledTimes(1);

  qr.mockResolvedValue({ ...transfer, amount: '1500000' });
  fireEvent.change(amount, { target: { value: '1500000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cập nhật mã QR' }));
  await screen.findByLabelText(upload);
  selectImage();
  fireEvent.click(screen.getByRole('button', { name: send }));
  expect(await screen.findByText('Đang chờ chủ trọ xác nhận')).toBeTruthy();
  expect(submit).toHaveBeenCalledWith({ invoiceId: 'inv-45' }, {
    amount: '1500000', file, confirmMismatch: false, replacePending: false,
  }, expect.any(AbortSignal));
  expect(screen.queryByRole('link', { name: 'Lưu ảnh mã QR' })).toBeNull();
});

it('validates the upload limit, keeps the selected file after network errors and allows retry', async () => {
  submit.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  render(<Scenario />);
  fireEvent.click(screen.getByRole('button', { name: pay }));
  await screen.findByLabelText(upload);
  selectImage(new File(['text'], 'receipt.txt', { type: 'text/plain' }));
  expect(screen.getByRole('alert').textContent).toContain('tối đa 10MB');
  selectImage(new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'over.png', { type: 'image/png' }));
  expect(screen.getByRole('alert').textContent).toContain('tối đa 10MB');
  const limit = new File([new Uint8Array(10 * 1024 * 1024)], 'limit.webp', { type: 'image/webp' });
  selectImage(limit);
  fireEvent.click(screen.getByRole('button', { name: send }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Kết nối mạng gián đoạn'));
  expect(screen.getByRole('img', { name: 'Xem trước ảnh biên lai chuyển khoản' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: send }));
  expect(await screen.findByText('Đang chờ chủ trọ xác nhận')).toBeTruthy();
  expect(submit.mock.calls.map(([, receipt]) => receipt.file)).toEqual([limit, limit]);
});

it('uses the server-provided partial amount when replacing a receipt from a public link', async () => {
  render(<Scenario entry={{ token: 'test-token' }} initialAmount="750000" />);
  expect(screen.queryByRole('button', { name: pay })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại biên lai khác' }));
  selectImage();
  fireEvent.click(screen.getByRole('button', { name: send }));
  await waitFor(() => expect(submit).toHaveBeenCalledWith({ token: 'test-token' }, {
    amount: '750000', file, confirmMismatch: false, replacePending: true,
  }, expect.any(AbortSignal)));
});

it('shows the duplicate warning, offers another upload and hides payment when it is unavailable', async () => {
  const duplicate = 'Biên lai này đã được sử dụng cho một giao dịch trước đó. Vui lòng kiểm tra lại';
  submit.mockRejectedValueOnce(new AuthApiError(409, duplicate));
  const page = render(<Scenario />);
  fireEvent.click(screen.getByRole('button', { name: pay }));
  await screen.findByLabelText(upload);
  selectImage();
  fireEvent.click(screen.getByRole('button', { name: send }));
  expect(await screen.findByText(duplicate)).toBeTruthy();
  expect(refresh).not.toHaveBeenCalled();

  page.rerender(<Scenario transferable={false} />);
  expect(screen.getByText('Hóa đơn này đã hoàn tất thanh toán hoặc không còn hiệu lực')).toBeTruthy();
  expect(screen.queryByRole('button', { name: send })).toBeNull();
  page.unmount();
  render(<Scenario status="MISSING_INSTRUCTIONS" />);
  expect(screen.getByText(/Chủ trọ chưa cập nhật tài khoản ngân hàng/)).toBeTruthy();
});
