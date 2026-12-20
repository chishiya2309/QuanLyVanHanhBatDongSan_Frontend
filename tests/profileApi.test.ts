import { describe, expect, it } from 'vitest';
import { getPersonalProfile, ProfileApiError, updateAdminProfile, updateHostProfile } from '../src/services/profileApi';
import { profileMessages as m } from '../src/types/profile';
import { adminProfile, customerProfile, hostProfile } from './fixtures/profiles';
import { failure, installApi, ok } from './apiMock';

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsText(blob); });
}

describe('profile API', () => {
  it.each([adminProfile, hostProfile, customerProfile])('loads $role using cookies and no-store', async (profile) => {
    const api = installApi(profile);
    expect(await getPersonalProfile()).toEqual(profile);
    expect(api.fetchMock).toHaveBeenCalledWith('/api/v1/profile', expect.objectContaining({ method: 'GET', credentials: 'include', cache: 'no-store', headers: expect.objectContaining({ Accept: 'application/json' }) }));
    const getInit = api.fetchMock.mock.calls.find(([url, init]) => url === '/api/v1/profile' && init?.method === 'GET')?.[1];
    expect(getInit?.headers).not.toHaveProperty('Cache-Control');
  });
  it('whitelists Admin JSON fields and sends CSRF using the supplied header name', async () => {
    const api = installApi(adminProfile);
    api.csrf.mockResolvedValueOnce(ok({ token: 'custom-token', headerName: 'X-Profile-CSRF' }));
    const payload = { fullName: ' Admin mới ', phoneNumber: '', email: 'forged@example.com', id: 'other', role: 'HOST' };
    await updateAdminProfile(payload);
    const init = api.patchProfile.mock.calls[0][0];
    expect(JSON.parse(String(init.body))).toEqual({ fullName: 'Admin mới', phoneNumber: null });
    expect(init).toMatchObject({ credentials: 'include', cache: 'no-store', headers: { 'X-Profile-CSRF': 'custom-token', 'Content-Type': 'application/json' } });
    expect(init.headers).not.toHaveProperty('Cache-Control');
  });
  it('whitelists Host JSON and supports explicit logo/address removal', async () => {
    const api = installApi(hostProfile);
    await updateHostProfile({ businessName: ' Host ', phoneNumber: '+84987654321', officeAddress: ' ', removeLogo: true, accountId: 'other' } as Parameters<typeof updateHostProfile>[0]);
    expect(JSON.parse(String(api.patchProfile.mock.calls[0][0].body))).toEqual({ businessName: 'Host', phoneNumber: '+84987654321', officeAddress: null, removeLogo: true });
  });
  it.each(['ADMIN', 'HOST'] as const)('normalizes domestic phones in %s JSON without mutating the payload', async (role) => {
    const api = installApi(role === 'ADMIN' ? adminProfile : hostProfile);
    const phoneNumber = '  0347983243  ';
    const payload = role === 'ADMIN'
      ? { fullName: adminProfile.fullName, phoneNumber }
      : { businessName: hostProfile.businessName, phoneNumber, removeLogo: false };
    if ('fullName' in payload) await updateAdminProfile(payload);
    else await updateHostProfile(payload);
    expect(JSON.parse(String(api.patchProfile.mock.calls[0][0].body)).phoneNumber).toBe('+84347983243');
    expect(payload.phoneNumber).toBe(phoneNumber);
  });
  it('clears an optional Admin phone containing only whitespace', async () => {
    const api = installApi(adminProfile);
    await updateAdminProfile({ fullName: adminProfile.fullName, phoneNumber: '   ' });
    expect(JSON.parse(String(api.patchProfile.mock.calls[0][0].body)).phoneNumber).toBeNull();
  });
  it('uses a JSON Blob plus a binary logo without setting multipart Content-Type', async () => {
    const api = installApi(hostProfile);
    const file = new File(['image'], 'logo.png', { type: 'image/png' });
    await updateHostProfile({ businessName: ' Host ', phoneNumber: '0989897676', officeAddress: ' Office ', removeLogo: false }, file);
    const init = api.patchProfile.mock.calls[0][0];
    const body = init.body as FormData;
    const json = body.get('profile') as Blob;
    expect(json.type).toBe('application/json');
    expect(JSON.parse(await readBlob(json))).toEqual({ businessName: 'Host', phoneNumber: '+84989897676', officeAddress: 'Office', removeLogo: false });
    expect(body.get('logo')).toBe(file);
    expect(init.headers).not.toHaveProperty('Content-Type');
    expect(init.headers).toHaveProperty('X-CSRF-TOKEN', 'csrf-fixture');
  });
  it.each([[400, m.emailProtected], [401, m.sessionInvalid], [403, m.forbidden], [404, m.notFound], [409, m.phoneDuplicate], [500, m.saveFailure]] as const)('preserves status and messages for HTTP %i', async (status, message) => {
    const api = installApi(hostProfile);
    if (status === 401) api.me.mockImplementation(async () => failure(401, 'expired'));
    api.patchProfile.mockResolvedValueOnce(failure(status, message, { phoneNumber: message }));
    await expect(updateHostProfile({ ...hostProfile, removeLogo: false })).rejects.toMatchObject({ status, message, fieldErrors: status === 401 ? {} : { phoneNumber: message } });
  });
  it('normalizes malformed responses, network errors and CSRF failures', async () => {
    const api = installApi(adminProfile);
    api.getProfile.mockResolvedValueOnce(ok({ role: 'UNKNOWN' }));
    await expect(getPersonalProfile()).rejects.toBeInstanceOf(ProfileApiError);
    api.patchProfile.mockRejectedValueOnce(new TypeError('offline'));
    await expect(updateAdminProfile(adminProfile)).rejects.toMatchObject({ status: 0, message: m.saveFailure });
    api.csrf.mockResolvedValueOnce(failure(401, 'expired'));
    await expect(updateAdminProfile(adminProfile)).rejects.toMatchObject({ status: 503, message: m.saveFailure });
  });
});
