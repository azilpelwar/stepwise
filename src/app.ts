import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { config } from './config.js';
import { catalogRoutes } from './modules/catalog/routes.js';
import { healthRoutes } from './modules/health/routes.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerEtag } from './plugins/etag.js';
import { genReqId, registerRequestId } from './plugins/request-id.js';

export interface BuildAppOptions {
  /** Overrides config.RATE_LIMIT_MAX (tests use a small value to prove 429). */
  rateLimitMax?: number;
}

/** Registers plugins and routes; never listens (tests use app.inject()). */
export async function buildApp(opts: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.headers["x-api-key"]',
          'res.headers["set-cookie"]',
          '*.password',
          '*.token',
          '*.secret',
        ],
        censor: '[redacted]',
      },
    },
    genReqId,
    // nginx in front sets X-Forwarded-For; rate limiting keys on the real client IP.
    trustProxy: true,
    bodyLimit: 100 * 1024,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registerRequestId(app);
  registerErrorHandler(app);
  registerEtag(app);

  await app.register(helmet);
  // Same origin only: the browser reaches the API through the web container's /api proxy, so no CORS headers.
  await app.register(cors, { origin: false });
  await app.register(rateLimit, {
    max: opts.rateLimitMax ?? config.RATE_LIMIT_MAX,
    timeWindow: '1 minute',
  });

  await app.register(healthRoutes);
  // The spec puts the read API under /api; nginx keeps the prefix (D-012).
  await app.register(catalogRoutes, { prefix: '/api' });

  return app;
}
