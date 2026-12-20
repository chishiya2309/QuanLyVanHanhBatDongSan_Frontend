import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '../src/services/propertiesApi';
import { authenticatedFetch } from '../src/services/sessionClient';
import { getCsrfToken } from '../src/services/authApi';
import { ok, failure } from './apiMock';

vi.mock('../src/services/sessionClient', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('../src/services/authApi', async importOriginal => ({
  ...await importOriginal<typeof import('../src/services/authApi')>(), getCsrfToken: vi.fn(),
}));

const send = vi.mocked(authenticatedFetch);
const floor = { name: 'Ground', level: 0 };
const building = { name: 'West', areaId: 'a', address: '12 Street' };
const room = { code: '101', name: 'Studio', floorId: 'f', expectedFloorLevel: 0, area: 20, defaultRent: 100, defaultDeposit: 0 };
const postMessage = vi.fn();

beforeEach(() => {
  vi.stubGlobal('BroadcastChannel', class { postMessage = postMessage; close = vi.fn(); });
  vi.mocked(getCsrfToken).mockResolvedValue({ headerName: 'X-Token', token: 'verified' });
  send.mockImplementation(async () => ok({ id: 'saved' }));
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['/areas', () => api.getAreas()],
  ['/buildings/active-areas', () => api.getActiveAreas()],
  ['/buildings/a%2Fb', () => api.getBuilding('a/b')],
  ['/buildings/b/floors', () => api.getFloors('b')],
  ['/buildings/b/rooms', () => api.getRoomsByBuilding('b')],
  ['/buildings/b/rooms/r', () => api.getRoomDetail('r', 'b')],
  ['/rooms/r/detail', () => api.getRoomDetail('r')],
  ['/rooms/r/history', () => api.getRoomHistory('r')],
  ['/buildings/b/overview', () => api.getBuildingOverview('b')],
  ['/rooms/search', () => api.searchRooms({ keyword: ' ' })],
  ['/rooms/search?keyword=A+%26+B&areaId=a&buildingId=b&floorId=f&status=VACANT',
    () => api.searchRooms({ keyword: ' A & B ', areaId: 'a', buildingId: 'b', floorId: 'f', status: 'VACANT' })],
] as const)('keeps reads scoped to %s', async (path, read) => {
  await read();
  expect(String(send.mock.calls[0][0])).toMatch('/api/v1' + path);
  expect(send.mock.calls[0][1]).toMatchObject({ cache: 'no-store', credentials: 'include' });
  expect(postMessage).not.toHaveBeenCalled();
});

it.each([
  ['POST', '/areas', () => api.createArea({ name: 'East' })],
  ['PUT', '/areas/a', () => api.updateArea('a', { name: 'East' })],
  ['PATCH', '/areas/a/deactivate', () => api.deactivateArea('a')],
  ['PATCH', '/areas/a/activate', () => api.activateArea('a')],
  ['POST', '/buildings', () => api.createBuilding(building)],
  ['PUT', '/buildings/b', () => api.updateBuilding('b', building)],
  ['PATCH', '/buildings/b/area', () => api.changeBuildingArea('b', { targetAreaId: 'a' })],
  ['PATCH', '/buildings/b/deactivate', () => api.deactivateBuilding('b')],
  ['PATCH', '/buildings/b/activate', () => api.activateBuilding('b')],
  ['POST', '/buildings/b/floors', () => api.createFloor('b', floor)],
  ['PUT', '/buildings/b/floors/f', () => api.updateFloor('b', 'f', { ...floor, version: 2 })],
  ['DELETE', '/buildings/b/floors/f', () => api.deleteFloor('b', 'f')],
  ['POST', '/buildings/b/rooms', () => api.createRoom('b', room)],
  ['PUT', '/buildings/b/rooms/r', () => api.updateRoom('r', room, 'b')],
  ['PUT', '/rooms/r', () => api.updateRoom('r', room)],
] as const)('sends CSRF with %s %s and notifies tabs', async (method, path, write) => {
  await write();
  const [url, init] = send.mock.calls[0];
  expect(String(url).endsWith(path)).toBe(true);
  expect(init).toMatchObject({ method, headers: { 'X-Token': 'verified' } });
  expect(postMessage).toHaveBeenCalledTimes(1);
});

it('preserves field errors without broadcasting a failed write', async () => {
  send.mockResolvedValueOnce(failure(409, 'duplicate', { level: 'taken' }));
  await expect(api.createFloor('b', floor)).rejects.toMatchObject({
    status: 409, fieldErrors: { level: 'taken' }, outcomeUnknown: false,
  });
  expect(postMessage).not.toHaveBeenCalled();
});

it.each([502, 504])('reports unresolved write when gateway returns %i', async status => {
  send.mockResolvedValueOnce(new Response('', { status }));
  await expect(api.createFloor('b', floor)).rejects.toMatchObject({ status, outcomeUnknown: true });
});

it('distinguishes a lost response from a failed read', async () => {
  send.mockRejectedValue(new TypeError('network'));
  await expect(api.createArea({ name: 'Zone' })).rejects.toMatchObject({ outcomeUnknown: true });
  await expect(api.getAreas()).rejects.toMatchObject({ outcomeUnknown: false });
});

it('does not treat a missing floor id as a confirmed save', async () => {
  send.mockResolvedValueOnce(ok({}));
  await expect(api.createFloor('b', floor)).rejects.toMatchObject({ outcomeUnknown: true });
});
