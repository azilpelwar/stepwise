import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * Caching for the read-only API (FR-58, D-026):
 * - every `/api/*` response gets `Cache-Control: public, max-age=300`, except 429 and 5xx (`no-store`);
 * - routes set a strong ETag with `setEtag()`; a 200 whose ETag matches `If-None-Match` (exact, weak `W/` form,
 *   one of a comma-separated list, or `*`) becomes `304` with an empty body and the same ETag and Cache-Control.
 * `/health` and other non-API routes are untouched.
 */

export const API_CACHE_CONTROL = 'public, max-age=300';

export function setEtag(reply: FastifyReply, hash: string): void {
  reply.header('etag', `"${hash}"`);
}

const opaque = (tag: string) => tag.trim().replace(/^W\//, '');

/** RFC 9110 weak comparison, as If-None-Match requires. */
export function etagMatches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  if (ifNoneMatch.trim() === '*') return true;
  const want = opaque(etag);
  return ifNoneMatch.split(',').some((t) => opaque(t) === want);
}

const isApi = (url: string) => {
  const p = url.split('?')[0]!;
  return p === '/api' || p.startsWith('/api/');
};

export function registerEtag(app: FastifyInstance): void {
  app.addHook('onSend', async (req: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    if (!isApi(req.url)) return payload;
    const status = reply.statusCode;
    if (status === 429 || status >= 500) {
      reply.header('cache-control', 'no-store');
      return payload;
    }
    reply.header('cache-control', API_CACHE_CONTROL);
    const etag = reply.getHeader('etag');
    if (status === 200 && typeof etag === 'string' && etagMatches(req.headers['if-none-match'], etag)) {
      reply.code(304);
      reply.removeHeader('content-type');
      reply.removeHeader('content-length');
      return '';
    }
    return payload;
  });
}
