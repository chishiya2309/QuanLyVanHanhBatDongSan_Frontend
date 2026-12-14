export const MAX_ROOM_PRICE = 999_999_999_999;

export function formatVndInput(value: number | string): string {
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  const digits = typeof value === 'string' ? value : String(Math.max(0, Math.trunc(value)));
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseVndInput(raw: string): string {
  return raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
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
