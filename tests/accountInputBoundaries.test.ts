import { describe, expect, it } from 'vitest';
import { validateGoogleOnboarding } from '../src/schemas/googleOnboardingValidation';
import { validateChangePassword } from '../src/schemas/changePasswordValidation';
import { validateResetPassword } from '../src/schemas/passwordRecoveryValidation';
import { validateLogo, MAX_LOGO_BYTES, validateHostProfile } from '../src/schemas/profileValidation';

describe('account input boundaries', () => {
  it.each([36, 37])('checks UTF-8 byte length consistently with %i two-byte characters', count => {
    const password = 'é'.repeat(count);
    const data = { newPassword: password, confirmPassword: password };
    const google = validateGoogleOnboarding({ ...data, password, fullName: '', phoneNumber: '' }, 'SET_PASSWORD');
    const change = validateChangePassword({ ...data, currentPassword: 'current' });
    const recovery = validateResetPassword(data);
    expect(Object.keys(google)).toEqual(count === 36 ? [] : ['password']);
    for (const errors of [change, recovery]) {
      expect(Object.keys(errors)).toEqual(count === 36 ? [] : ['newPassword']);
    }
  });

  it('checks identity fields for Google registration alongside both password errors', () => {
    const result = validateGoogleOnboarding({
      fullName: 'x'.repeat(256), phoneNumber: 'abc', password: 'short', confirmPassword: 'other',
    }, 'REGISTER_HOST');
    expect(Object.keys(result).sort()).toEqual(['confirmPassword', 'fullName', 'password', 'phoneNumber']);
  });

  it('accepts a PNG at the size limit and rejects removal combined with upload', () => {
    const png = new File([new Uint8Array(MAX_LOGO_BYTES)], 'logo.png', { type: 'image/png' });
    expect(validateLogo(png)).toBeUndefined();
    const errors = validateHostProfile({ businessName: 'Host', phoneNumber: '0901234567', removeLogo: true }, png);
    expect(errors.logo).toBeTruthy();
    expect(validateLogo(new File([png, 'a'], png.name, { type: png.type }))).toBeTruthy();
  });
});
