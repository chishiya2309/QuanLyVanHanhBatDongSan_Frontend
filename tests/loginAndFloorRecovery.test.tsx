import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useBuildingFloorSync } from '../src/hooks/useBuildingFloorSync';
import { useLogin } from '../src/hooks/useLogin';
import * as auth from '../src/services/authApi';
import * as property from '../src/services/propertiesApi';
import type { Floor } from '../src/types/properties';

function LoginForm({ success }: { success: () => void }) {
  const login = useLogin('', success);
  return <form onSubmit={login.handleSubmit}>
    <input aria-label="Login" name="loginName" id="loginName" onChange={login.handleChange} />
    <input aria-label="Secret" name="password" id="password" onChange={login.handleChange} />
    <button>Submit</button>
    <output>{login.generalError || login.fieldErrors.password || login.status}</output>
  </form>;
}

it('focuses login errors and clears a server error before retry without trimming the password', async () => {
  const success = vi.fn();
  const user = { accountId: 'a', loginName: 'example', role: 'HOST' as const, hostId: 'h', customerId: null };
  const login = vi.spyOn(auth, 'login')
    .mockRejectedValueOnce(new auth.AuthApiError(422, 'invalid', { password: 'field error' }))
    .mockRejectedValueOnce(new auth.AuthApiError(401, 'unauthorized'))
    .mockResolvedValueOnce(user);
  render(<LoginForm success={success} />);
  const submit = screen.getByText('Submit');
  const name = screen.getByLabelText('Login');
  const password = screen.getByLabelText('Secret');
  fireEvent.click(submit);
  expect(document.activeElement).toBe(name);
  expect(login).not.toHaveBeenCalled();
  fireEvent.change(name, { target: { value: user.loginName } });
  fireEvent.change(password, { target: { value: 'wrong' } });
  fireEvent.click(submit);
  await screen.findByText('field error');
  expect(document.activeElement).toBe(password);
  fireEvent.change(password, { target: { value: 'second' } });
  fireEvent.click(submit);
  await screen.findByText('unauthorized');
  fireEvent.change(password, { target: { value: ' secret ' } });
  expect(screen.queryByText('unauthorized')).toBeNull();
  fireEvent.click(submit);
  await waitFor(() => expect(success).toHaveBeenCalledWith(user));
  expect(login).toHaveBeenLastCalledWith({ loginName: user.loginName, password: ' secret ' });
});

it('shares pending floor reads and ignores late responses after switching buildings', async () => {
  const stale = Promise.withResolvers<Floor[]>();
  const load = vi.spyOn(property, 'getFloors').mockReturnValueOnce(stale.promise)
    .mockRejectedValueOnce(new property.PropertyApiError(401, 'expired')).mockResolvedValue([]);
  const expired = vi.fn();
  const changed = vi.fn();
  const { result, rerender } = renderHook((id: string) => useBuildingFloorSync(id, false, expired, changed),
    { initialProps: 'a' });
  const pending = result.current.refresh();
  expect(load).toHaveBeenCalledTimes(1);
  rerender('b');
  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(expired).toHaveBeenCalledOnce();
  await act(async () => {
    stale.resolve([]);
    expect(await pending).toBeUndefined();
  });
  expect(result.current.failed).toBe(true);
  await act(async () => { await result.current.verify(); });
  expect(result.current.failed).toBe(false);
  expect(result.current.checking).toBe(false);
  expect(load).toHaveBeenLastCalledWith('b');
});

it('rejects a mismatched matrix and reloads the correct floors after reconnecting', async () => {
  const matrix = {
    buildingId: 'b', buildingName: 'Building', active: true, address: 'address',
    floors: [{ floorId: 'f', floorName: 'Ground', floorLevel: 0, rooms: [], version: 1, createdAt: '', updatedAt: '' }],
  };
  vi.spyOn(property, 'getBuildingOverview').mockResolvedValueOnce({ ...matrix, buildingId: 'other' })
    .mockResolvedValue(matrix);
  const expired = vi.fn();
  const changed = vi.fn();
  const { result } = renderHook(() => useBuildingFloorSync('b', true, expired, changed));
  await waitFor(() => expect(result.current.failed).toBe(true));
  fireEvent(window, new Event('online'));
  await waitFor(() => expect(result.current.overview).toEqual(matrix));
  expect(result.current.floors[0]).toMatchObject({ id: 'f', roomCount: 0, buildingId: 'b' });
  expect(changed).toHaveBeenCalledOnce();
});
