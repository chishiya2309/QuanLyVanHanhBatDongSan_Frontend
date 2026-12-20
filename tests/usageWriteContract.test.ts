import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { authenticatedFetch } from '../src/services/sessionClient';
import { getCsrfToken, clearCsrfCache } from '../src/services/csrfClient';
import { addDiscountAdjustment, addFeeAdjustment, recordQuantity, recordCustomFee } from '../src/services/usageApi';
import { decodeAdjustmentItem, decodeServiceUsageItem, parseUsageJson } from '../src/services/usageCodec';
import { failure } from './apiMock';

vi.mock('../src/services/sessionClient', () => ({ authenticatedFetch: vi.fn(), sessionGuard: () => () => true }));
vi.mock('../src/services/csrfClient', () => ({ getCsrfToken: vi.fn(), clearCsrfCache: vi.fn() }));
const send = vi.mocked(authenticatedFetch);
const periodId = '33333333-3333-4333-8333-333333333333';
const roomServiceId = '44444444-4444-4444-8444-444444444444';
const saved = { id: '55555555-5555-4555-8555-555555555555', periodId, recordedAt: '2026-12-10T01:00:00Z' };
const custom = { roomServiceId, periodId, amount: 12000 };
const created = (data: unknown) => Response.json({ status: 201, message: 'Saved', data }, { status: 201 });

beforeEach(() => {
  vi.mocked(getCsrfToken).mockResolvedValue({ headerName: 'X-Csrf', token: 'verified' });
});
afterEach(() => { vi.resetAllMocks(); });

it('TC-UC38-01 [BVA] preserves fractional quantities beyond binary float precision on the wire', async () => {
  const quantity = '0.1234567890123456789';
  const data = { ...saved, roomServiceId, serviceName: 'Water', manualAmount: null, quantity };
  const text = JSON.stringify({ status: 201, message: 'Saved', data }).replace(JSON.stringify(quantity), quantity);
  send.mockResolvedValueOnce(new Response(text, { status: 201 }));
  await expect(recordQuantity({ periodId, roomServiceId, quantity })).resolves.toEqual(data);
  expect(send.mock.calls[0][1]?.body).toContain('"quantity":' + quantity);
  expect(decodeServiceUsageItem({ ...data, quantity: parseUsageJson(quantity), method: 'QUANTITY' }).quantity).toBe(quantity);
});

it.each([
  ['FEE', addFeeAdjustment],
  ['DISCOUNT', addDiscountAdjustment],
] as const)('TC-UC38-02 [EP] verifies saved %s and optimistic version', async (type, submit) => {
  const data = { ...saved, description: 'Parking', amount: 12000, type };
  send.mockResolvedValueOnce(created(data));
  await expect(submit({ periodId, description: ' Parking ', amount: 12000, concurrencyVersion: 'v1' }))
    .resolves.toEqual(decodeAdjustmentItem(data));
  const [url, init] = send.mock.calls[0];
  expect(String(url).endsWith('/period-adjustments/' + type.toLowerCase())).toBe(true);
  expect(JSON.parse(String(init?.body))).toEqual({ periodId, description: 'Parking', amount: 12000, concurrencyVersion: 'v1' });
});

it('TC-UC38-03 [BVA] rejects a saved fee outside the safe integer range', async () => {
  const data = { ...saved, roomServiceId, serviceName: 'Custom', manualAmount: Number.MAX_SAFE_INTEGER, quantity: null };
  send.mockResolvedValueOnce(created(data)).mockResolvedValueOnce(created({ ...data, manualAmount: data.manualAmount + 1 }));
  await expect(recordCustomFee(custom)).resolves.toEqual(data);
  await expect(recordCustomFee(custom)).rejects.toMatchObject({ status: 201, phase: 'uncertain' });
});

it('TC-UC38-04 [EP] does not resubmit an ambiguous write after transport or decoding failures', async () => {
  send.mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce(new Response('bad JSON', { status: 201 }))
    .mockResolvedValueOnce(failure(503, 'retry later'));
  for (const status of [0, 201, 503]) {
    await expect(recordCustomFee(custom)).rejects.toMatchObject({ status, phase: 'uncertain' });
  }
  expect(send).toHaveBeenCalledTimes(3);
});

it('TC-UC38-05 [EP] retains field errors and invalidates rejected CSRF tokens', async () => {
  send.mockResolvedValueOnce(failure(409, 'stale', { periodId: 'closed' })).mockResolvedValueOnce(failure(403, 'CSRF'));
  await expect(recordCustomFee(custom)).rejects.toMatchObject({ phase: 'write', fieldErrors: { periodId: 'closed' } });
  await expect(recordCustomFee(custom)).rejects.toMatchObject({ status: 403 });
  expect(clearCsrfCache).toHaveBeenCalledOnce();
});
