import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest, RawRequestDefaultExpression } from 'fastify';
import { AppError, ErrorCode, type ErrorBody } from '../lib/errors.js';

function send(reply: FastifyReply, status: number, body: ErrorBody) {
  // Transient errors must never be cached (D-026).
  if (status === 429 || status >= 500) reply.header('cache-control', 'no-store');
  return reply.status(status).type('application/json; charset=utf-8').send(body);
}

/** One error shape everywhere; never a stack trace, SQL text or internal message. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err: FastifyError | AppError, req, reply) => {
    if (err instanceof AppError) {
      return send(reply, err.status, { error: err.code, message: err.message });
    }
    const status = (err as FastifyError).statusCode ?? 500;
    if (status === 429) {
      return send(reply, 429, { error: ErrorCode.rateLimited, message: 'Too many requests' });
    }
    if ((err as FastifyError).validation) {
      return send(reply, 400, { error: ErrorCode.validation, message: 'Request is not valid' });
    }
    if (status >= 400 && status < 500) {
      // Fastify's own client errors (bad JSON, unsupported media type, body too large, ...).
      const code = status === 413 ? 'payload_too_large' : status === 415 ? 'unsupported_media_type' : 'bad_request';
      return send(reply, status, { error: code, message: 'Request is not valid' });
    }
    req.log.error({ err }, 'unhandled error');
    return send(reply, 500, { error: ErrorCode.internal, message: 'Internal server error' });
  });
}

/**
 * 404 for unknown routes. Call after @fastify/rate-limit is registered: Fastify's not-found handler skips the
 * plugin's route hooks, so the limit is attached explicitly (otherwise unknown paths, and bad URLs rewritten by
 * `rewriteBadUrl`, would never be rate limited).
 */
export function registerNotFound(app: FastifyInstance): void {
  app.setNotFoundHandler({ preHandler: app.rateLimit() }, (_req, reply) =>
    send(reply, 404, { error: ErrorCode.notFound, message: 'Route not found' }),
  );
}

/** find-my-way's default `maxParamLength`: a longer path parameter is a framework error, not a route match. */
const MAX_PARAM_LENGTH = 100;

/**
 * Fastify `rewriteUrl`. A URL the router cannot take (an invalid percent-encoding such as `/api/problems/%C0%AF`, or a
 * segment over `MAX_PARAM_LENGTH`) would be answered from `frameworkErrors`, which skips every hook: no request id,
 * no helmet headers, no Cache-Control (FR-58) and no rate limit. Such a URL is rewritten to a sentinel path that goes
 * through the normal pipeline instead: under /api/problems/ the `/problems/*` route gives the FR-57 404 (D-011);
 * elsewhere the not-found handler answers. `req.originalUrl` keeps the URL as sent for the logs.
 */
export function rewriteBadUrl(req: RawRequestDefaultExpression): string {
  const url = req.url ?? '/';
  const q = url.search(/[?#]/);
  const path = q === -1 ? url : url.slice(0, q);
  let bad: boolean;
  try {
    decodeURIComponent(path);
    bad = path.split('/').some((seg) => seg.length > MAX_PARAM_LENGTH);
  } catch {
    bad = true;
  }
  if (!bad) return url;
  if (path.startsWith('/api/problems/')) return '/api/problems/_invalid-url_/_';
  if (path === '/api' || path.startsWith('/api/')) return '/api/_invalid-url_';
  return '/_invalid-url_';
}

/**
 * Fastify's `frameworkErrors` option, a fallback only: `rewriteBadUrl` keeps bad URLs out of it. Errors raised before
 * routing would otherwise get Fastify's default body, which echoes the URL and is not the API's shape. Anything other
 * than a bad URL or an over-long parameter is unexpected: logged and answered 500.
 */
export function frameworkErrorHandler(err: FastifyError, req: FastifyRequest, reply: FastifyReply): void {
  if (err.code === 'FST_ERR_BAD_URL' || err.code === 'FST_ERR_MAX_PARAM_LENGTH') {
    if (req.url.startsWith('/api/problems/')) {
      void send(reply, 404, { error: ErrorCode.notFound, message: 'Problem not found' });
      return;
    }
    void send(reply, 400, { error: 'bad_request', message: 'Request is not valid' });
    return;
  }
  req.log.error({ err }, 'framework error');
  void send(reply, 500, { error: ErrorCode.internal, message: 'Internal server error' });
}
