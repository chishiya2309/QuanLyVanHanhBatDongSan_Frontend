import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rentalContractApi as rentals, handoverApi } from '../src/services/rentalContractApi';
import * as deposits from '../src/services/depositContractApi';
import { authenticatedFetch } from '../src/services/sessionClient';
import { AuthApiError, getCsrfToken } from '../src/services/authApi';
import { ok, failure } from './apiMock';

vi.mock('../src/services/sessionClient', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('../src/services/authApi', async importOriginal => ({
  ...await importOriginal<typeof import('../src/services/authApi')>(), getCsrfToken: vi.fn(),
}));

const send = vi.mocked(authenticatedFetch);

beforeEach(() => {
  vi.mocked(getCsrfToken).mockResolvedValue({ headerName: 'X-Csrf', token: 'verified' });
  send.mockImplementation(async () => ok({ id: 'contract' }));
});
afterEach(() => vi.resetAllMocks());

it.each([
  ['/rental-contracts/a%2Fb', () => rentals.getRentalContractDetail('a/b')],
  ['/rental-contracts/c/amendments', () => rentals.getContractAmendments('c')],
  ['/rental-contracts/c/transfer-available-rooms', () => rentals.getTransferAvailableRooms('c')],
  ['/rental-contracts/available-customers', () => rentals.getAvailableCustomers()],
  ['/rental-contracts/available-rooms', () => rentals.getAvailableRooms()],
  ['/rental-contracts/expiring?days=30&page=0&size=20', () => rentals.getExpiringRentalContracts()],
  ['/rental-contracts/expiring-count?days=0', () => rentals.countExpiringRentalContracts(0)],
  ['/rental-contracts/my-contracts?page=0&size=10', () => rentals.getMyRentalContracts()],
  ['/rental-contracts/c/termination-record', () => rentals.getTerminationRecord('c')],
  ['/rental-contracts/c/handover-template?type=MOVE_IN', () => handoverApi.getTemplate('c')],
  ['/rental-contracts/c/handovers', () => handoverApi.getList('c')],
  ['/rental-contracts/c/handovers/a%2Fb', () => handoverApi.getDetail('c', 'a/b')],
  ['/deposit-contracts?overview=true&page=0', () => deposits.getDepositOverview('page=0')],
  ['/deposit-contracts?keyword=A+B&roomId=r&page=0&size=5',
    () => deposits.getDepositContracts({ keyword: 'A B', roomId: 'r', page: 0, size: 5 })],
  ['/deposit-contracts/c', () => deposits.getDepositContractDetail('c')],
  ['/deposit-contracts/available-customers', () => deposits.getAvailableCustomersForDeposit()],
  ['/deposit-contracts/available-rooms', () => deposits.getAvailableRoomsForDeposit()],
] as const)('TC-UC28-01 [EP] routes contract read %s', async (path, read) => {
  await read();
  expect(String(send.mock.calls[0][0]).endsWith(path)).toBe(true);
  expect(getCsrfToken).not.toHaveBeenCalled();
});

it('TC-UC28-02 [BVA] keeps all date bounds and page zero', async () => {
  const filters = {
    startDateFrom: '2024-02-29', startDateTo: '2024-02-29',
    endDateFrom: '2025-02-28', endDateTo: '2025-02-28',
    areaId: 'a', buildingId: 'b', roomId: 'r', keyword: ' A&B ', page: 0, size: 20,
  };
  await rentals.searchRentalContracts(filters);
  const url = new URL(String(send.mock.calls[0][0]), 'https://test.invalid');
  expect(Object.fromEntries(url.searchParams)).toEqual({ ...filters, keyword: 'A&B', page: '0', size: '20' });
});

it('TC-UC24-01 [EP] cancels without supplying a refund instruction', async () => {
  await expect(deposits.cancelDepositContract('c', 'Changed plans')).resolves.toEqual({ id: 'contract' });
  const [url, init] = send.mock.calls[0];
  expect(String(url)).toMatch(/deposit-contracts\/c\/cancel$/);
  expect(init).toMatchObject({ method: 'POST', headers: { 'X-Csrf': 'verified' } });
  expect(JSON.parse(String(init?.body))).toEqual({ reason: 'Changed plans' });
});

it('TC-UC29-01 [EP] confirms a single encoded report id', async () => {
  await handoverApi.confirm('a/b', 'x?y');
  const [url, init] = send.mock.calls[0];
  expect(String(url).endsWith('/rental-contracts/a%2Fb/handover/x%3Fy/confirm')).toBe(true);
  expect(init).toMatchObject({ method: 'POST', headers: { 'X-Csrf': 'verified' } });
});

it.each([
  ['rental', () => handoverApi.confirm('c', 'h')],
  ['deposit', () => deposits.cancelDepositContract('c', 'Duplicate')],
] as const)('TC-UC28-03 [EP] %s write exposes validation errors and stops on expired session', async (_, write) => {
  send.mockResolvedValueOnce(failure(409, 'Conflict', { status: 'stale' }));
  await expect(write()).rejects.toMatchObject({ status: 409, message: 'Conflict', fieldErrors: { status: 'stale' } });
  vi.mocked(getCsrfToken).mockRejectedValueOnce(new AuthApiError(401, 'expired'));
  await expect(write()).rejects.toMatchObject({ status: 401 });
  expect(send).toHaveBeenCalledTimes(1);
});
