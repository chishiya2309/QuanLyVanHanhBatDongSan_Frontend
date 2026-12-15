import type { PropertiesRoute, RoomsRoute } from '../types/properties';
import { parseRoomServicesRoute } from './roomServiceNavigation';
import { parsePaymentPolicyRoute } from './roomPaymentPolicyNavigation';

export function parsePropertiesRoute(pathname: string, search: string): PropertiesRoute | null {
  if (!/^\/properties\/?$/.test(pathname)) return null;
  const params = new URLSearchParams(search);
  const tab = params.get('tab') === 'buildings' ? 'buildings' : 'areas';
  const create = params.get('create') === '1';
  return { tab, create };
}

export function propertiesUrl(tab: 'areas' | 'buildings' = 'areas', create = false): string {
  const params = new URLSearchParams();
  if (tab !== 'areas') params.set('tab', tab);
  if (create) params.set('create', '1');
  const qs = params.toString();
  return `/properties${qs ? `?${qs}` : ''}`;
}

export function parseRoomsRoute(pathname: string, search: string): RoomsRoute | null {
  const services = parseRoomServicesRoute(pathname, search);
  if (services) return { view: 'matrix', services: true, ...services };
  const paymentPolicy = parsePaymentPolicyRoute(pathname, search);
  if (paymentPolicy) return { view: 'matrix', paymentPolicy: true, ...paymentPolicy };
  if (!/^\/rooms\/?$/.test(pathname)) return null;
  const params = new URLSearchParams(search);
  const view = params.get('view') === 'table' ? 'table' : 'matrix';
  const buildingId = params.get('buildingId') || null;
  const roomId = params.get('roomId') || null;
  const actionParam = params.get('action');
  const action = actionParam === 'create' || actionParam === 'edit' || actionParam === 'detail' || actionParam === 'history'
    ? actionParam
    : null;
  const floorId = params.get('floorId') || null;

  const page = Number(params.get('page'));
  const size = Number(params.get('size'));
  return { ...(Number.isSafeInteger(page) && page > 1 ? { page } : {}),
    ...([50, 100].includes(size) ? { size } : {}),
    ...(params.get('sort') ? { sort: params.get('sort')! } : {}), view, buildingId, roomId, action, floorId, keyword: params.get('keyword') || undefined, areaId: params.get('areaId') || undefined, status: params.get('status') || undefined };
}

export function roomsUrl(params: {
  page?: number; size?: number; sort?: string;
  view?: 'matrix' | 'table';
  buildingId?: string | null;
  roomId?: string | null;
  action?: 'create' | 'edit' | 'detail' | 'history' | null;
  floorId?: string | null;
  keyword?: string;
  areaId?: string;
  status?: string;
}): string {
  const q = new URLSearchParams();
  if (params.view && params.view !== 'matrix') q.set('view', params.view);
  if (params.buildingId) q.set('buildingId', params.buildingId);
  if (params.roomId) q.set('roomId', params.roomId);
  if (params.action) q.set('action', params.action);
  if (params.floorId) q.set('floorId', params.floorId);
  if (params.keyword) q.set('keyword', params.keyword);
  if (params.areaId) q.set('areaId', params.areaId);
  if (params.status) q.set('status', params.status);
  if (params.page && params.page > 1) q.set('page', String(params.page));
  if (params.size && params.size !== 20) q.set('size', String(params.size));
  if (params.sort && params.sort !== 'location') q.set('sort', params.sort);
  const qs = q.toString();
  return `/rooms${qs ? `?${qs}` : ''}`;
}

