import {
  DASHBOARD_PRESETS,
  type DashboardAppliedFilter,
  type DashboardDrilldownHints,
  type DashboardFilterDraft,
  type DashboardPreset,
} from '../types/dashboardOverview';
import { createDefaultDashboardFilter, isValidIsoDate, resolvePresetDates } from './dashboardValidation';
import { roomsUrl } from './propertyNavigation';
import { expiringLeaseUrl } from './expiringLeaseNavigation';
import { financeUrl } from './financeNavigation';
import { invoicePath } from '../services/invoiceApi';

const VALID_PRESETS = new Set<string>(DASHBOARD_PRESETS.map(p => p.value));

export function parseDashboardSearch(search: string, todayIso: string): DashboardFilterDraft {
  const params = new URLSearchParams(search);
  const rawPreset = params.get('preset')?.toUpperCase() ?? '';
  const preset = VALID_PRESETS.has(rawPreset) ? (rawPreset as DashboardPreset) : '';
  const fromDate = params.get('fromDate') ?? '';
  const toDate = params.get('toDate') ?? '';
  const areaId = params.get('areaId') ?? '';
  const buildingId = params.get('buildingId') ?? '';

  if (preset && !fromDate && !toDate) {
    const dates = resolvePresetDates(preset, todayIso);
    return { preset, fromDate: dates.fromDate, toDate: dates.toDate, areaId, buildingId };
  }

  if (isValidIsoDate(fromDate) && isValidIsoDate(toDate)) {
    return { preset, fromDate, toDate, areaId, buildingId };
  }

  const defaults = createDefaultDashboardFilter(todayIso);
  return { ...defaults, areaId, buildingId };
}

export function buildDashboardSearch(applied: DashboardAppliedFilter): string {
  const params = new URLSearchParams();
  if (applied.preset) {
    params.set('preset', applied.preset);
  } else {
    params.set('fromDate', applied.fromDate);
    params.set('toDate', applied.toDate);
  }
  if (applied.areaId) params.set('areaId', applied.areaId);
  if (applied.buildingId) params.set('buildingId', applied.buildingId);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function syncDashboardUrl(applied: DashboardAppliedFilter): void {
  if (typeof window === 'undefined') return;
  const pathname = window.location.pathname;
  if (pathname !== '/' && pathname !== '/dashboard') return;
  const nextSearch = buildDashboardSearch(applied);
  const nextUrl = `${pathname}${nextSearch}`;
  if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
    window.history.replaceState(window.history.state, '', nextUrl);
  }
}

export function buildVacantRoomsUrl(hints?: DashboardDrilldownHints): string {
  const h = hints?.vacantRooms ?? {};
  return roomsUrl({
    areaId: h.areaId || undefined,
    buildingId: h.buildingId || undefined,
    status: h.status || 'VACANT',
  });
}

export function buildExpiringRoomsUrl(hints?: DashboardDrilldownHints): string {
  const h = hints?.expiringSoonRooms ?? {};
  return expiringLeaseUrl({
    kind: 'expiring-leases',
    areaId: h.areaId || undefined,
    buildingId: h.buildingId || undefined,
    page: 0,
    size: 20,
    sort: 'daysRemaining,asc',
  });
}

export function buildInvoicesDebtUrl(
  hints: DashboardDrilldownHints | undefined,
  overdueOnly: boolean,
): string {
  const h = overdueOnly ? (hints?.overdueInvoices ?? {}) : (hints?.unpaidInvoices ?? {});
  const params = new URLSearchParams();
  if (h.areaId) params.set('areaId', h.areaId);
  if (h.buildingId) params.set('buildingId', h.buildingId);
  if (overdueOnly) {
    params.set('overdueOnly', 'true');
  } else {
    params.set('debtOnly', 'true');
  }
  const qs = params.toString();
  return `${invoicePath('host')}${qs ? `?${qs}` : ''}`;
}

export function buildCashLedgerDrilldownUrl(
  hints: DashboardDrilldownHints | undefined,
  direction: 'IN' | 'OUT',
): string {
  const h = direction === 'IN' ? (hints?.actualIncome ?? {}) : (hints?.actualExpense ?? {});
  return financeUrl({
    kind: 'cash-ledger',
    filter: {
      areaId: h.areaId || undefined,
      buildingId: h.buildingId || undefined,
      direction,
      fromDate: h.fromDate || undefined,
      toDate: h.toDate || undefined,
      transactionCategory: [],
    },
    page: 0,
    size: 20,
  });
}
