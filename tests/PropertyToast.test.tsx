import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PropertyToast } from '../src/components/properties/PropertyToast';

describe('PropertyToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when notice is null', () => {
    const { container } = render(<PropertyToast notice={null} onDismiss={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('fades out after durationMs and then calls onDismiss', () => {
    const onDismiss = vi.fn();
    render(
      <PropertyToast
        notice={{ id: 1, kind: 'success', message: 'Khai báo phòng thành công' }}
        durationMs={3500}
        onDismiss={onDismiss}
      />
    );

    const toast = screen.getByRole('status');
    expect(toast.textContent).toContain('Khai báo phòng thành công');
    expect(toast.className).not.toContain('is-leaving');

    act(() => {
      vi.advanceTimersByTime(3499);
    });
    expect(toast.className).not.toContain('is-leaving');
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(toast.className).toContain('is-leaving');
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('pauses auto-dismiss while hovered and resumes on mouse leave', () => {
    const onDismiss = vi.fn();
    render(
      <PropertyToast
        notice={{ id: 2, kind: 'success', message: 'Thêm tầng thành công' }}
        durationMs={3500}
        onDismiss={onDismiss}
      />
    );

    const toast = screen.getByRole('status');
    fireEvent.mouseEnter(toast);

    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(toast.className).not.toContain('is-leaving');
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.mouseLeave(toast);
    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(toast.className).toContain('is-leaving');

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('fades out immediately when close button is clicked', () => {
    const onDismiss = vi.fn();
    render(
      <PropertyToast
        notice={{ id: 3, kind: 'error', message: 'Không thể tải danh sách tòa nhà' }}
        onDismiss={onDismiss}
      />
    );

    const toast = screen.getByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(toast.className).toContain('is-leaving');
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('resets fade-out state cleanly when a new notice arrives', () => {
    const onDismiss = vi.fn();
    const { rerender } = render(
      <PropertyToast
        notice={{ id: 1, kind: 'success', message: 'Thêm tầng thành công' }}
        durationMs={3500}
        onDismiss={onDismiss}
      />
    );

    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(screen.getByRole('status').className).toContain('is-leaving');

    rerender(
      <PropertyToast
        notice={{ id: 2, kind: 'success', message: 'Khai báo phòng thành công' }}
        durationMs={3500}
        onDismiss={onDismiss}
      />
    );

    const nextToast = screen.getByRole('status');
    expect(nextToast.textContent).toContain('Khai báo phòng thành công');
    expect(nextToast.className).not.toContain('is-leaving');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
