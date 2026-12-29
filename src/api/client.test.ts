import { describe, expect, it, vi } from 'vitest';
import { runSingleFlightRefresh, type AuthTokenResponse } from './client';

const sampleTokens: AuthTokenResponse = {
  accessToken: 'new-access-token',
  refreshToken: 'new-refresh-token',
  expiresInSeconds: 900,
  user: {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'admin@commerce.local',
    displayName: 'Admin User',
    role: 'admin',
    createdAt: '2026-12-29T00:00:00Z',
  },
};

describe('runSingleFlightRefresh', () => {
  it('deduplicates concurrent 401 refreshes into a single network call', async () => {
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    }));
    const onSaveTokens = vi.fn();
    const onClearTokens = vi.fn();

    const deps = {
      baseUrl: 'http://example.test',
      fetchImpl: fetchMock,
      getTokens: () => ({ accessToken: 'old-access', refreshToken: 'old-refresh' }),
      onSaveTokens,
      onClearTokens,
    };

    const p1 = runSingleFlightRefresh(deps);
    const p2 = runSingleFlightRefresh(deps);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('http://example.test/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: 'old-refresh' }),
    });

    resolveFetch(
      new Response(JSON.stringify(sampleTokens), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const [t1, t2] = await Promise.all([p1, p2]);
    expect(t1).toBe('new-access-token');
    expect(t2).toBe('new-access-token');
    expect(onSaveTokens).toHaveBeenCalledTimes(1);
    expect(onSaveTokens).toHaveBeenCalledWith(sampleTokens);
    expect(onClearTokens).not.toHaveBeenCalled();
  });

  it('clears tokens and returns null when refresh endpoint rejects', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('unauthorized', { status: 401 }));
    const onSaveTokens = vi.fn();
    const onClearTokens = vi.fn();

    const token = await runSingleFlightRefresh({
      baseUrl: 'http://example.test',
      fetchImpl: fetchMock,
      getTokens: () => ({ accessToken: 'old-access', refreshToken: 'expired-refresh' }),
      onSaveTokens,
      onClearTokens,
    });

    expect(token).toBeNull();
    expect(onSaveTokens).not.toHaveBeenCalled();
    expect(onClearTokens).toHaveBeenCalledTimes(1);
  });

  it('clears tokens without fetching when refreshToken is missing', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const onClearTokens = vi.fn();

    const token = await runSingleFlightRefresh({
      baseUrl: 'http://example.test',
      fetchImpl: fetchMock,
      getTokens: () => null,
      onClearTokens,
    });

    expect(token).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onClearTokens).toHaveBeenCalledTimes(1);
  });
});
