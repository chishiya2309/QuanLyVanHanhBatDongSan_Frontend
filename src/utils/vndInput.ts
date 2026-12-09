const MAX_VND_DIGITS = 15;

export function formatVndInput(value: number | ''): string {
  if (value === '' || !Number.isFinite(value)) return '';
  const normalized = Math.max(0, Math.trunc(value));
  return String(normalized).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseVndInput(raw: string): number | '' {
  const digits = raw.replace(/\D/g, '').slice(0, MAX_VND_DIGITS);
  if (digits === '') return '';
  return Number(digits);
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
