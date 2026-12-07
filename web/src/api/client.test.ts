import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet } from './client';

function mockFetch(impl: () => Promise<Response>) {
  const fn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(impl);
  vi.stubGlobal('fetch', fn);
  return fn;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('apiGet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('calls /api + path and returns the parsed body', async () => {
    const fetchFn = mockFetch(async () => json(200, [{ slug: 'two-sum' }]));
    await expect(apiGet('/problems')).resolves.toEqual([{ slug: 'two-sum' }]);
    expect(fetchFn.mock.calls[0]?.[0]).toBe('/api/problems');
  });

  it("rejects with the API's error code and message", async () => {
    mockFetch(async () => json(404, { error: 'not_found', message: 'Problem not found' }));
    const err = await apiGet('/problems/nope').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, code: 'not_found', message: 'Problem not found' });
  });

  it('rejects with a readable message when the error body is not JSON', async () => {
    mockFetch(async () => new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(apiGet('/problems')).rejects.toMatchObject({ status: 502, code: 'http_error' });
  });

  it('rejects with network_error when the request cannot be sent', async () => {
    mockFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(apiGet('/problems')).rejects.toMatchObject({ status: 0, code: 'network_error' });
  });
});
