import type { FastifyInstance } from 'fastify';
import { buildApp, type BuildAppOptions } from '../../src/app.js';

/** A ready app for app.inject(); close it in afterAll. */
export async function createTestApp(opts: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = await buildApp(opts);
  await app.ready();
  return app;
}
