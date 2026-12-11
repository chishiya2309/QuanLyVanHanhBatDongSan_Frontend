import { beforeEach, describe, expect, it } from 'vitest';
import { captureRecoveryEntry, recoveryPath } from '../src/utils/recoveryNavigation';

describe('recoveryNavigation', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('normalizes trailing slashes for forgot-password and reset-password routes', () => {
    expect(recoveryPath('/forgot-password')).toBe('/forgot-password');
    expect(recoveryPath('/forgot-password/')).toBe('/forgot-password');
    expect(recoveryPath('/reset-password')).toBe('/reset-password');
    expect(recoveryPath('/reset-password/')).toBe('/reset-password');
    expect(recoveryPath('/reset-password///')).toBe('/reset-password');
    expect(recoveryPath('/login')).toBeNull();
    expect(recoveryPath('/')).toBeNull();
  });

  it('captures hash token from /reset-password/#token=... and strips token and trailing slash from URL', () => {
    window.history.replaceState(null, '', '/reset-password/#token=abc123XYZ');

    const entry = captureRecoveryEntry();

    expect(entry).toEqual({ path: '/reset-password', token: 'abc123XYZ' });
    expect(window.location.pathname).toBe('/reset-password');
    expect(window.location.hash).toBe('');
  });

  it('returns null token when duplicate or empty tokens are present', () => {
    window.history.replaceState(null, '', '/reset-password/#token=one&token=two');
    expect(captureRecoveryEntry()).toEqual({ path: '/reset-password', token: null });

    window.history.replaceState(null, '', '/reset-password/#token=%20%20');
    expect(captureRecoveryEntry()).toEqual({ path: '/reset-password', token: null });
  });
});
