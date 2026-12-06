import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InvoiceDispatchHistorySection } from '../src/components/invoice/InvoiceDispatchHistorySection';

describe('InvoiceDispatchHistorySection', () => {
  it('renders dispatch audit logs including E9a partial failure error and refresh button', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();

    render(
      <InvoiceDispatchHistorySection
        loading={false}
        error=""
        polling={false}
        onRefresh={onRefresh}
        items={[
          {
            dispatchId: 'd-1',
            sentAt: '2026-12-06T04:00:00Z',
            sentByAccountId: 'acc-1',
            sentByName: 'Chủ trọ Minh',
            selectedChannels: ['IN_APP', 'EMAIL'],
            customMessage: 'Nhờ thanh toán đúng hạn',
            paidResend: false,
            status: 'PARTIAL_FAILED',
            channelStates: { IN_APP: 'SUCCEEDED', EMAIL: 'FAILED' },
            attemptCount: 4,
            lastError: 'EMAIL: Brevo 503 timeout',
            updatedAt: '2026-12-06T04:08:00Z',
          },
        ]}
      />,
    );

    expect(screen.getByText(/Chủ trọ Minh/i)).toBeTruthy();
    expect(screen.getByText('Thành công một phần')).toBeTruthy();
    expect(screen.getByText('Ứng dụng: Thành công')).toBeTruthy();
    expect(screen.getByText('Email: Thất bại')).toBeTruthy();
    expect(screen.getByText('Nhờ thanh toán đúng hạn')).toBeTruthy();
    expect(screen.getByText(/Brevo 503 timeout/i)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Làm mới' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
