import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { RejectProofDialog } from '../../src/components/payment-proofs/RejectProofDialog';

it('UC46 · yêu cầu lý do cụ thể và chấp nhận đúng 500 ký tự', async () => {
  const user = userEvent.setup();
  const onConfirm = vi.fn();
  render(<RejectProofDialog open roomCode="P102" submitting={false} onCancel={vi.fn()} onConfirm={onConfirm} />);
  await user.click(screen.getByRole('radio', { name: 'Lý do khác' }));
  const reason = screen.getByRole('textbox');
  const submit = screen.getByRole('button', { name: 'Xác nhận từ chối' });
  for (const value of ['   ', 'a'.repeat(501)]) {
    fireEvent.change(reason, { target: { value } });
    await user.click(submit);
    expect(screen.getByRole('alert').textContent).toMatch(value.trim() ? /500 ký tự/ : /nhập lý do/);
    expect(onConfirm).not.toHaveBeenCalled();
  }
  fireEvent.change(reason, { target: { value: 'b'.repeat(500) } });
  await user.click(submit);
  expect(onConfirm).toHaveBeenCalledExactlyOnceWith('b'.repeat(500));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('UC46 · khóa thao tác đóng và gửi lặp trong khi lưu', async () => {
  const user = userEvent.setup();
  const props = { open: true, roomCode: 'P102', onCancel: vi.fn(), onConfirm: vi.fn() };
  const { rerender } = render(<RejectProofDialog {...props} submitting />);
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Đang xử lý...' }));
  expect(props.onCancel).not.toHaveBeenCalled();
  expect(props.onConfirm).not.toHaveBeenCalled();
  rerender(<RejectProofDialog {...props} submitting={false} />);
  await user.keyboard('{Escape}');
  expect(props.onCancel).toHaveBeenCalledTimes(1);
});
