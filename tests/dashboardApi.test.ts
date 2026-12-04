import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dashboardMessages } from '../src/types/dashboardOverview';
import {
  DashboardApiError,
  fetchDashboardCharts,
  fetchDashboardFilterOptions,
  fetchDashboardSummary,
} from '../src/services/dashboardApi';
import * as sessionClient from '../src/services/sessionClient';

vi.mock('../src/services/sessionClient', async () => {
  const actual = await vi.importActual<typeof import('../src/services/sessionClient')>('../src/services/sessionClient');
  return {
    ...actual,
    authenticatedFetch: vi.fn(),
    invalidateSession: vi.fn(),
  };
});

const mockedFetch = vi.mocked(sessionClient.authenticatedFetch);
const mockedInvalidate = vi.mocked(sessionClient.invalidateSession);

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('dashboardApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches filter options, summary with refresh=true, and charts', async () => {
    mockedFetch
      .mockResolvedValueOnce(jsonResponse(200, { status: 200, data: { areas: [], buildings: [] } }))
      .mockResolvedValueOnce(jsonResponse(200, { status: 200, data: { refreshedAtDisplay: '10:30' } }))
      .mockResolvedValueOnce(jsonResponse(200, { status: 200, data: { granularity: 'DAILY' } }));

    await fetchDashboardFilterOptions('area-1');
    expect(mockedFetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/dashboard/filter-options?areaId=area-1'),
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
      expect.any(Object),
    );

    await fetchDashboardSummary(
      { preset: '', fromDate: '2026-05-01', toDate: '2026-05-15', areaId: 'area-1', buildingId: '' },
      true,
    );
    expect(mockedFetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/dashboard/summary?fromDate=2026-05-01&toDate=2026-05-15&areaId=area-1&refresh=true'),
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
      expect.any(Object),
    );

    await fetchDashboardCharts(
      { preset: 'THIS_MONTH', fromDate: '2026-05-01', toDate: '2026-05-15', areaId: '', buildingId: '' },
      false,
    );
    expect(mockedFetch).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/dashboard/charts?preset=THIS_MONTH'),
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
      expect.any(Object),
    );
  });

  it('invalidates session on 401 (2d) and maps 403 (2e) and 404 (11j)', async () => {
    mockedFetch.mockResolvedValueOnce(
      jsonResponse(401, { message: dashboardMessages.sessionInvalid }),
    );
    await expect(fetchDashboardFilterOptions()).rejects.toMatchObject({
      status: 401,
      message: dashboardMessages.sessionInvalid,
    });
    expect(mockedInvalidate).toHaveBeenCalledTimes(1);

    mockedFetch.mockResolvedValueOnce(
      jsonResponse(403, { message: dashboardMessages.forbidden }),
    );
    await expect(fetchDashboardFilterOptions()).rejects.toBeInstanceOf(DashboardApiError);

    mockedFetch.mockResolvedValueOnce(
      jsonResponse(404, { message: dashboardMessages.invalidScope }),
    );
    await expect(
      fetchDashboardSummary(
        { preset: 'THIS_MONTH', fromDate: '2026-05-01', toDate: '2026-05-15', areaId: 'bad', buildingId: '' },
        false,
      ),
    ).rejects.toMatchObject({ status: 404, message: dashboardMessages.invalidScope });
  });
});
