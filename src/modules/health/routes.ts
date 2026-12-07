import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { methodNotAllowed } from '../../plugins/read-only-routes.js';

const healthBody = z.object({ status: z.literal('ok') });

/** `GET /health` (FR-56, NFR-8): checks the database and answers exactly `{"status":"ok"}`. Not under /api. */
export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.withTypeProvider<ZodTypeProvider>().get('/health', { schema: { response: { 200: healthBody } } }, async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' as const };
  });
  methodNotAllowed(app, '/health');
}
