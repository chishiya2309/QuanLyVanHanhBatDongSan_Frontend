import { useEffect, useState } from 'react';
import { isOffline } from '../services/connectionErrors';

export function useConnectionStatus() {
  const [status, setStatus] = useState<'online' | 'offline' | 'restored'>(() => isOffline() ? 'offline' : 'online');

  useEffect(() => {
    const offline = () => setStatus('offline');
    const online = () => setStatus(previous => previous === 'offline' ? 'restored' : previous);
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, []);

  useEffect(() => {
    if (status !== 'restored') return;
    const timer = window.setTimeout(() => setStatus('online'), 4500);
    return () => window.clearTimeout(timer);
  }, [status]);

  return status;
}
