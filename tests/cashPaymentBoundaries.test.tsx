import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CashPayment } from '../src/components/invoice/CashPayment';
import { AuthApiError } from '../src/services/authErrors';
import { invoiceRequest } from '../src/services/invoiceApi';

vi.mock('../src/services/invoiceApi', () => ({ invoiceRequest: vi.fn() }));
const api = vi.mocked(invoiceRequest);
const context = {
  remaining: '1000', total: '1500', paidAmount: '500', invoiceNumber: 'HD01',
  roomCode: '101', defaultFundingSourceId: 'fund', paidAt: '2025-01-02T00:00:00Z',
};

async function openForm() {
  api.mockReset().mockResolvedValueOnce(context).mockResolvedValueOnce([{ id: 'fund', name: 'Quỹ A' }]);
  const props = { endpoint: '/invoices/host/1', opener: document.createElement('button'),
    onClose: vi.fn(), onRefresh: vi.fn(), onSuccess: vi.fn() };
  render(<CashPayment {...props} />);
  const amount = await screen.findByLabelText(/Số tiền thanh toán/);
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thanh toán' }));
  return { ...props, amount, submit };
}

it('UC44 · chặn tiền lẻ, số âm, dư nợ vượt mức và thời điểm tương lai trước khi ghi', async () => {
  const { amount, submit } = await openForm();
  for (const [value, expected] of [['0.5', 'số nguyên'], ['0', 'lớn hơn 0'], ['-1', 'lớn hơn 0'], ['1001', 'vượt quá']]) {
    fireEvent.change(amount, { target: { value } });
    submit();
    expect(screen.getByRole('alert').textContent).toContain(expected);
  }
  fireEvent.change(amount, { target: { value: '1000' } });
  fireEvent.change(screen.getByLabelText(/Ngày giờ/), { target: { value: '2999-01-01T00:00' } });
  submit();
  expect(screen.getByRole('alert').textContent).toContain('tương lai');
  expect(api).toHaveBeenCalledTimes(2);
});

it('UC44 · tải lại dư nợ khi có thay đổi đồng thời, không gửi lại số tiền cũ', async () => {
  const { submit, onRefresh, onSuccess } = await openForm();
  api.mockRejectedValueOnce(new AuthApiError(409, 'Dư nợ đã đổi', {}, 'CASH_PAYMENT_STALE'))
    .mockResolvedValueOnce({ ...context, remaining: '200', paidAmount: '1300' });
  submit();
  await screen.findByText(/Dư nợ đã đổi/);
  expect(onRefresh).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  submit();
  expect(screen.getByRole('alert').textContent).toContain('vượt quá');
  expect(api).toHaveBeenCalledTimes(4);
  expect(onSuccess).not.toHaveBeenCalled();
});

it('UC44 · yêu cầu chọn nguồn khác nếu quỹ đã ngừng hoạt động', async () => {
  const { submit, onSuccess } = await openForm();
  api.mockRejectedValueOnce(new AuthApiError(409, 'Quỹ đóng', {}, 'CASH_PAYMENT_SOURCE_INACTIVE'))
    .mockResolvedValueOnce([{ id: 'new', name: 'Quỹ B' }]);
  submit();
  await screen.findByRole('option', { name: 'Quỹ B' });
  expect(screen.queryByRole('option', { name: 'Quỹ A' })).toBeNull();
  submit();
  expect(screen.getByRole('alert').textContent).toContain('chọn nguồn tiền');
  expect(onSuccess).not.toHaveBeenCalled();
});
