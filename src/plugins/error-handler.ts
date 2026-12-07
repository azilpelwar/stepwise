import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';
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

  app.setNotFoundHandler((_req, reply) => send(reply, 404, { error: ErrorCode.notFound, message: 'Route not found' }));
}
