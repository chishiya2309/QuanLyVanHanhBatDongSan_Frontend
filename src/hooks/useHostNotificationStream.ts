import { useEffect, useRef } from 'react';
import type { HostNotificationItem } from '../types/autoDraftBilling';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export interface PaymentProofSubmittedEvent {
  notificationId: string;
  proofId: string;
  invoiceId?: string;
  roomCode: string;
  title: string;
  body: string;
  matchStatus?: string;
}

export function useHostNotificationStream(
  enabled: boolean,
  onPaymentProofSubmitted: (event: PaymentProofSubmittedEvent) => void,
) {
  const callbackRef = useRef(onPaymentProofSubmitted);
  useEffect(() => {
    callbackRef.current = onPaymentProofSubmitted;
  }, [onPaymentProofSubmitted]);

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return;

    const source = new EventSource(`${API_BASE}/host/notifications/stream`, {
      withCredentials: true,
    });

    const handleProofSubmitted = (rawEvent: MessageEvent<string>) => {
      try {
        const item = JSON.parse(rawEvent.data) as HostNotificationItem;
        const proofId = item?.metadata?.proofId;
        if (!proofId) return;
        const roomCode = item.metadata?.roomCode || 'Phòng';
        callbackRef.current({
          notificationId: item.id,
          proofId,
          invoiceId: item.metadata?.invoiceId,
          roomCode,
          title: item.title || `Phòng ${roomCode} đã gửi biên lai thanh toán`,
          body: item.body || '',
          matchStatus: item.metadata?.matchStatus,
        });
      } catch {
        // Ignore malformed SSE payload
      }
    };

    source.addEventListener('payment-proof-submitted', handleProofSubmitted as EventListener);

    return () => {
      source.removeEventListener('payment-proof-submitted', handleProofSubmitted as EventListener);
      source.close();
    };
  }, [enabled]);
}
