import { isValidIsoDate } from './dashboardValidation';

export function toIsoDate(text: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return '';
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return isValidIsoDate(iso) ? iso : '';
}

export function dateInputError(text: string, label: string): string | undefined {
  if (!text.trim()) return `Vui lòng nhập ${label.toLowerCase()}`;
  return toIsoDate(text) ? undefined : `${label} không hợp lệ`;
}
