export const MAX_ROOM_PRICE = 999_999_999_999;

export function formatVndInput(value: number | string): string {
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  if (typeof value === 'number') {
    const digits = String(Math.max(0, Math.trunc(value)));
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  const trimmed = value.trim();
  if (!trimmed) return '';
  const sign = trimmed.startsWith('-') ? '-' : '';
  const digits = sign ? trimmed.slice(1) : trimmed;
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseVndInput(raw: string): string {
  return raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
}

export function clampVndDigits(digits: string, max?: number): string {
  if (!digits || max === undefined) return digits;
  const maxStr = String(Math.max(0, Math.trunc(max)));
  if (digits.length > maxStr.length) return maxStr;
  const num = Number(digits);
  if (Number.isFinite(num) && num > max) return maxStr;
  return digits;
}

export function parseVndNumber(digits: string): number {
  if (!digits) return 0;
  const parsed = Number(digits.replace(/[^\d-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function caretOffsetForDigitCount(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (formatted[i] >= '0' && formatted[i] <= '9') {
      seen += 1;
      if (seen === digitCount) return i + 1;
    }
  }
  return formatted.length;
}
