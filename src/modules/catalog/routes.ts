import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { setEtag } from '../../plugins/etag.js';
import { methodNotAllowed } from '../../plugins/read-only-routes.js';
import { patternList, problemDetail, problemList } from './schema.js';
import * as service from './service.js';

/**
 * Read-only catalogue (FR-53–FR-55), registered under the `/api` prefix. Cache headers and 304 come from the etag
 * plugin; errors from the global error handler.
 */
export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();

  r.get('/patterns', { schema: { response: { 200: patternList } } }, async (_req, reply) => {
    const { etag, body } = await service.listPatterns();
    setEtag(reply, etag);
    return body;
  });

  r.get('/problems', { schema: { response: { 200: problemList } } }, async (_req, reply) => {
    const { etag, body } = await service.listProblems();
    setEtag(reply, etag);
    return body;
  });

  // `:ref` is the problem's public id (`/problems/4`, D-057) or its slug (old links). It is checked in the service,
  // so a malformed one gets the same 404 as an unknown one (D-011).
  r.get<{ Params: { ref: string } }>(
    '/problems/:ref',
    { schema: { response: { 200: problemDetail } } },
    async (req, reply) => {
      const { etag, body } = await service.getProblem(req.params.ref);
      setEtag(reply, etag);
      return body;
    },
  );
  // Paths with more segments (e.g. /api/problems/../x) can never name a problem: same 404 body.
  r.get('/problems/*', async () => service.getProblem(''));

  methodNotAllowed(app, '/patterns');
  methodNotAllowed(app, '/problems');
  methodNotAllowed(app, '/problems/:ref');
}
