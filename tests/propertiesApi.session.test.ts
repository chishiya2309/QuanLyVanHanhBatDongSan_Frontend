import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getBuildings, PropertyApiError } from '../src/services/propertiesApi';
import { invalidateSession, rememberSession } from '../src/services/sessionClient';

const MOCK_USER = {
  accountId: 'acc-1',
  loginName: 'host@example.com',
  role: 'HOST' as const,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('propertiesApi silent session refresh', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    invalidateSession();
    rememberSession(MOCK_USER);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('silently refreshes session on 401 and replays GET /buildings successfully', async () => {
    let buildingsAttempts = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/buildings')) {
        buildingsAttempts += 1;
        if (buildingsAttempts === 1) {
          return jsonResponse(401, { status: 401, message: 'Unauthorized' });
        }
        return jsonResponse(200, {
          status: 200,
          data: [{ id: 'b-1', name: 'Chung cư mini Bình An', areaId: 'a-1', areaName: 'HCMUTE' }],
        });
      }
      if (url.endsWith('/auth/me')) {
        return jsonResponse(401, { status: 401, message: 'Expired' });
      }
      if (url.endsWith('/auth/csrf')) {
        return jsonResponse(200, {
          status: 200,
          data: { headerName: 'X-CSRF-TOKEN', token: 'csrf-123' },
        });
      }
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse(200, { status: 200, data: MOCK_USER });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const buildings = await getBuildings();
    expect(buildings).toHaveLength(1);
    expect(buildings[0].name).toBe('Chung cư mini Bình An');
    expect(buildingsAttempts).toBe(2);
  });

  it('maps terminal 401 from /auth/refresh into PropertyApiError(401)', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/buildings') || url.endsWith('/auth/me') || url.endsWith('/auth/refresh')) {
        return jsonResponse(401, { status: 401, message: 'Unauthorized' });
      }
      if (url.endsWith('/auth/csrf')) {
        return jsonResponse(200, {
          status: 200,
          data: { headerName: 'X-CSRF-TOKEN', token: 'csrf-123' },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(getBuildings()).rejects.toSatisfy(
      (err: unknown) => err instanceof PropertyApiError && err.status === 401
    );
  });

  it('maps transient refresh failure (503) into PropertyApiError(503) instead of 401', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/buildings')) {
        return jsonResponse(401, { status: 401, message: 'Unauthorized' });
      }
      if (url.endsWith('/auth/me')) {
        return jsonResponse(503, { status: 503, message: 'Service Unavailable' });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(getBuildings()).rejects.toSatisfy(
      (err: unknown) => err instanceof PropertyApiError && err.status === 503
    );
  });
});
