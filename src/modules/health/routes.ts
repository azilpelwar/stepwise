import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { methodNotAllowed } from '../../plugins/read-only-routes.js';

const healthBody = z.object({ status: z.literal('ok') });

/** `GET /health` (FR-56, NFR-8): checks the database and answers exactly `{"status":"ok"}`. Not under /api. */
export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.withTypeProvider<ZodTypeProvider>().get(
    '/health',
    {
      schema: { response: { 200: healthBody } },
      // Own rate-limit bucket (same limit, per client): a client that used up its /api budget, or every visitor
      // behind the host's reverse proxy sharing one address (docs/REDTEAM.md A-2), must not turn /health into 429.
      config: { rateLimit: { groupId: 'health' } },
    },
    async () => {
      await pool.query('SELECT 1');
      return { status: 'ok' as const };
    },
  );
  methodNotAllowed(app, '/health');
}
