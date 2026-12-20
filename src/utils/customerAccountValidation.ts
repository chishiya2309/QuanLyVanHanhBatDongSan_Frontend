import { customerAccountMessages as m, type CustomerAccountFieldErrors, type ProvisionCustomerAccountFields, type ResetCustomerAccountPasswordFields } from '../types/customerAccount';
import { isValidEmail, isValidVietnamesePhone } from './loginIdentifier';

export function validateCustomerAccountPassword(fields: ResetCustomerAccountPasswordFields): CustomerAccountFieldErrors {
  const errors: CustomerAccountFieldErrors = {};
  if (!fields.password) errors.password = m.passwordRequired;
  else if (Array.from(fields.password).length < 8) errors.password = m.passwordShort;
  else if (new TextEncoder().encode(fields.password).length > 72) errors.password = m.passwordLong;
  if (!fields.confirmPassword) errors.confirmPassword = m.confirmationRequired;
  else if (fields.confirmPassword !== fields.password) errors.confirmPassword = m.confirmationMismatch;
  return errors;
}

export function validateCustomerAccount(fields: ProvisionCustomerAccountFields): CustomerAccountFieldErrors {
  const errors: CustomerAccountFieldErrors = {};
  const identifier = fields.email.trim();
  if (!identifier) errors.email = m.emailRequired;
  else if (!isValidVietnamesePhone(identifier) && !isValidEmail(identifier)) errors.email = m.emailInvalid;
  return { ...errors, ...validateCustomerAccountPassword(fields) };
}
