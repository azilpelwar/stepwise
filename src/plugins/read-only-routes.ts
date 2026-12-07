import type { FastifyInstance, FastifyReply } from 'fastify';
import { ErrorCode } from '../lib/errors.js';

const OTHER_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] as const;

function reject(reply: FastifyReply) {
  return reply
    .status(405)
    .header('allow', 'GET, HEAD')
    .type('application/json; charset=utf-8')
    .send({ error: ErrorCode.methodNotAllowed, message: 'Method not allowed' });
}

/**
 * The API is read-only (D-009): a known path called with any method other than GET/HEAD answers
 * 405 `{"error":"method_not_allowed",...}` with `Allow: GET, HEAD`, instead of a misleading 404.
 * Call once per GET route, with the same URL pattern. Answers in onRequest, so a request body is never parsed.
 */
export function methodNotAllowed(app: FastifyInstance, url: string): void {
  app.route({
    method: [...OTHER_METHODS],
    url,
    onRequest: async (_req, reply) => reject(reply),
    handler: async (_req, reply) => reject(reply),
  });
}
