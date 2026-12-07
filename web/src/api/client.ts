import type { ApiErrorBody } from './types';

/** Base path of the API. Vite (dev) and nginx (Docker) proxy it to the API and keep the prefix (D-012). */
export const API_BASE = '/api';

/** A failed request, with the API's `error` code and `message` (or a network/parse fallback). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function isErrorBody(v: unknown): v is ApiErrorBody {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as ApiErrorBody).error === 'string' &&
    typeof (v as ApiErrorBody).message === 'string'
  );
}

/**
 * The only `fetch` in the app. `path` is relative to /api (e.g. `/problems`). Resolves with the parsed JSON;
 * rejects with ApiError carrying the API's message, or a plain-language one when the network or body fails.
 */
export async function apiGet<T>(path: string, init: { signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: init.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'network_error', 'Could not reach the server. Check your connection and try again.');
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    if (isErrorBody(body)) throw new ApiError(res.status, body.error, body.message);
    throw new ApiError(res.status, 'http_error', `The server answered with an error (${res.status}).`);
  }
  if (body === null)
    throw new ApiError(res.status, 'bad_response', 'The server sent a response that could not be read.');
  return body as T;
}
