import {
  dashboardMessages,
  type DashboardCharts,
  type DashboardFilterDraft,
  type DashboardFilterOptions,
  type DashboardSummary,
} from '../types/dashboardOverview';
import { authenticatedFetch, invalidateSession, sessionGuard } from './sessionClient';

const BASE = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export class DashboardApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = 'DashboardApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

interface ApiEnvelope<T> {
  status?: number;
  message?: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}

function buildFilterQuery(filter: DashboardFilterDraft, refresh: boolean): string {
  const params = new URLSearchParams();
  if (filter.preset) {
    params.set('preset', filter.preset);
  } else {
    if (filter.fromDate) params.set('fromDate', filter.fromDate);
    if (filter.toDate) params.set('toDate', filter.toDate);
  }
  if (filter.areaId) params.set('areaId', filter.areaId);
  if (filter.buildingId) params.set('buildingId', filter.buildingId);
  if (refresh) params.set('refresh', 'true');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

async function requestDashboard<T>(
  path: string,
  fallbackError: string,
  signal?: AbortSignal,
): Promise<T> {
  const guard = sessionGuard(() => !signal?.aborted);
  const response = await authenticatedFetch(
    `${BASE}${path}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    },
    { shouldSend: guard },
  );

  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await response.json()) as ApiEnvelope<T>;
  } catch {
    // Non-JSON response body; keep body as null.
  }

  if (response.status === 401) {
    invalidateSession();
    throw new DashboardApiError(401, body?.message || dashboardMessages.sessionInvalid);
  }

  if (response.status === 403) {
    throw new DashboardApiError(403, body?.message || dashboardMessages.forbidden);
  }

  if (!response.ok) {
    throw new DashboardApiError(
      response.status,
      body?.message || fallbackError,
      body?.fieldErrors ?? {},
    );
  }

  if (!body || body.data === undefined) {
    throw new DashboardApiError(response.status, fallbackError);
  }

  return body.data;
}

export function fetchDashboardFilterOptions(
  areaId?: string,
  signal?: AbortSignal,
): Promise<DashboardFilterOptions> {
  const qs = areaId ? `?areaId=${encodeURIComponent(areaId)}` : '';
  return requestDashboard<DashboardFilterOptions>(
    `/dashboard/filter-options${qs}`,
    dashboardMessages.kpiLoadError,
    signal,
  );
}

export function fetchDashboardSummary(
  filter: DashboardFilterDraft,
  refresh = false,
  signal?: AbortSignal,
): Promise<DashboardSummary> {
  const qs = buildFilterQuery(filter, refresh);
  return requestDashboard<DashboardSummary>(
    `/dashboard/summary${qs}`,
    dashboardMessages.kpiLoadError,
    signal,
  );
}

export function fetchDashboardCharts(
  filter: DashboardFilterDraft,
  refresh = false,
  signal?: AbortSignal,
): Promise<DashboardCharts> {
  const qs = buildFilterQuery(filter, refresh);
  return requestDashboard<DashboardCharts>(
    `/dashboard/charts${qs}`,
    dashboardMessages.chartLoadError,
    signal,
  );
}
