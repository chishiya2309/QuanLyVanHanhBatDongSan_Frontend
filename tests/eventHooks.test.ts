import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useHostNotificationStream } from '../src/hooks/useHostNotificationStream';
import { useConnectionStatus } from '../src/hooks/useConnectionStatus';

it('drops malformed notices, updates the listener without reconnecting and closes on disable', () => {
  const connections: Stream[] = [];
  class Stream extends EventTarget {
    close = vi.fn();
    constructor(readonly url: string, readonly options: EventSourceInit) {
      super();
      connections.push(this);
    }
    send(data: string) {
      this.dispatchEvent(new MessageEvent('payment-proof-submitted', { data }));
    }
  }
  vi.stubGlobal('EventSource', Stream);
  const first = vi.fn();
  const latest = vi.fn();
  const { rerender } = renderHook(({ enabled, callback }) => useHostNotificationStream(enabled, callback), {
    initialProps: { enabled: true, callback: first },
  });
  const source = connections[0];
  expect(source.options.withCredentials).toBe(true);
  source.send('{');
  source.send('{}');
  expect(first).not.toHaveBeenCalled();
  rerender({ enabled: true, callback: latest });
  expect(connections).toHaveLength(1);
  const payload = JSON.stringify({ id: 'n', metadata: { proofId: 'p', roomCode: 'A1' } });
  source.send(payload);
  expect(latest).toHaveBeenCalledWith(expect.objectContaining({ notificationId: 'n', proofId: 'p', roomCode: 'A1' }));
  rerender({ enabled: false, callback: latest });
  source.send(payload);
  expect(source.close).toHaveBeenCalledOnce();
  expect(latest).toHaveBeenCalledOnce();
});

it('cancels the connection restored timer when a second outage occurs', () => {
  vi.useFakeTimers();
  try {
    const { result } = renderHook(useConnectionStatus);
    const emit = (event: string) => act(() => { window.dispatchEvent(new Event(event)); });
    emit('offline');
    emit('online');
    expect(result.current).toBe('restored');
    emit('offline');
    act(() => { vi.advanceTimersByTime(4500); });
    expect(result.current).toBe('offline');
    emit('online');
    act(() => { vi.advanceTimersByTime(4500); });
    expect(result.current).toBe('online');
  } finally {
    vi.useRealTimers();
  }
});
