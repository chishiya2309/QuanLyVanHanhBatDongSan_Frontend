const channelName = 'rentops:property-changes';
type Change = 'FLOOR_CREATED' | 'FLOOR_UPDATED' | 'FLOOR_DELETED' | 'ROOM_CREATED' | 'ROOM_UPDATED'
  | 'BUILDING_UPDATED' | 'BUILDING_STATUS_CHANGED';

export function publishPropertyChange(path: string, method: string) {
  if (typeof BroadcastChannel === 'undefined') return;
  const [, resource, buildingId, action] = path.split('/');
  let type: Change;
  if (action === 'floors') type = method === 'POST' ? 'FLOOR_CREATED' : method === 'DELETE' ? 'FLOOR_DELETED' : 'FLOOR_UPDATED';
  else if (action === 'rooms' || resource === 'rooms') type = method === 'POST' ? 'ROOM_CREATED' : 'ROOM_UPDATED';
  else type = action === 'activate' || action === 'deactivate' ? 'BUILDING_STATUS_CHANGED' : 'BUILDING_UPDATED';
  // Notifications are hints only. Never let a browser restriction turn a saved write into an error.
  try {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage({ type, buildingId: resource === 'buildings' ? buildingId : undefined });
    channel.close();
  } catch { /* Revalidate on focus and on open. */ }
}

export function watchPropertyChanges(notify: (buildingId?: string) => void) {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = event => notify(event.data?.buildingId);
    return () => channel.close();
  } catch { return; }
}
