import {
  dashboardMessages,
  type DashboardBuildingOption,
  type DashboardFieldErrors,
  type DashboardFilterDraft,
  type DashboardPreset,
} from '../types/dashboardOverview';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getVietnamTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find(p => p.type === 'year')?.value ?? '2026';
  const month = parts.find(p => p.type === 'month')?.value ?? '01';
  const day = parts.find(p => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getVietnamGreeting(now: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = Number(hourStr) % 24;
  if (hour >= 5 && hour < 11) return 'Chào buổi sáng';
  if (hour >= 11 && hour < 14) return 'Chào buổi trưa';
  if (hour >= 14 && hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y
    && dt.getUTCMonth() === m - 1
    && dt.getUTCDate() === d
  );
}

function formatUtcDate(dt: Date): string {
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const targetMonthIndex = (m - 1) + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  return `${targetYear}-${pad2(normalizedMonth + 1)}-${pad2(clampedDay)}`;
}

export function resolvePresetDates(
  preset: DashboardPreset,
  todayIso: string,
): { fromDate: string; toDate: string } {
  const today = parseUtcDate(todayIso);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();

  switch (preset) {
    case 'THIS_MONTH':
      return {
        fromDate: `${year}-${pad2(month + 1)}-01`,
        toDate: todayIso,
      };
    case 'LAST_MONTH': {
      const prevStart = new Date(Date.UTC(year, month - 1, 1));
      const prevEnd = new Date(Date.UTC(year, month, 0));
      return {
        fromDate: formatUtcDate(prevStart),
        toDate: formatUtcDate(prevEnd),
      };
    }
    case 'LAST_7_DAYS': {
      const start = new Date(today.getTime() - 6 * 86_400_000);
      return { fromDate: formatUtcDate(start), toDate: todayIso };
    }
    case 'LAST_30_DAYS': {
      const start = new Date(today.getTime() - 29 * 86_400_000);
      return { fromDate: formatUtcDate(start), toDate: todayIso };
    }
    case 'THIS_QUARTER': {
      const quarterStartMonth = Math.floor(month / 3) * 3;
      return {
        fromDate: `${year}-${pad2(quarterStartMonth + 1)}-01`,
        toDate: todayIso,
      };
    }
    case 'THIS_YEAR':
      return {
        fromDate: `${year}-01-01`,
        toDate: todayIso,
      };
  }
}

export function createDefaultDashboardFilter(todayIso: string): DashboardFilterDraft {
  const { fromDate, toDate } = resolvePresetDates('THIS_MONTH', todayIso);
  return {
    preset: 'THIS_MONTH',
    fromDate,
    toDate,
    areaId: '',
    buildingId: '',
  };
}

export function validateDashboardFilter(
  draft: DashboardFilterDraft,
  todayIso: string,
  buildings: DashboardBuildingOption[],
): DashboardFieldErrors {
  const errors: DashboardFieldErrors = {};

  if (!draft.fromDate.trim()) {
    errors.fromDate = dashboardMessages.missingFromDate;
  }
  if (!draft.toDate.trim()) {
    errors.toDate = dashboardMessages.missingToDate;
  }

  if (!errors.fromDate && !errors.toDate) {
    if (!isValidIsoDate(draft.fromDate)) {
      errors.fromDate = dashboardMessages.missingFromDate;
    } else if (!isValidIsoDate(draft.toDate)) {
      errors.toDate = dashboardMessages.missingToDate;
    } else if (draft.fromDate > draft.toDate) {
      errors.fromDate = dashboardMessages.invalidDateOrder;
    } else if (draft.toDate > todayIso) {
      errors.toDate = dashboardMessages.toDateInFuture;
    } else if (draft.toDate > addMonthsIso(draft.fromDate, 24)) {
      errors.form = dashboardMessages.rangeTooLong;
    }
  }

  if (draft.areaId && draft.buildingId) {
    const matched = buildings.find(b => b.id === draft.buildingId);
    if (matched && matched.areaId !== draft.areaId) {
      errors.scope = dashboardMessages.buildingNotInArea;
    }
  }

  return errors;
}

export function hasDashboardFieldErrors(errors: DashboardFieldErrors): boolean {
  return Boolean(errors.fromDate || errors.toDate || errors.scope || errors.form);
}

export function formatVnDate(iso: string): string {
  if (!isValidIsoDate(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))} ₫`;
}

export function formatVndCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}
