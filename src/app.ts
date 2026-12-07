import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { config } from './config.js';
import { catalogRoutes } from './modules/catalog/routes.js';
import { healthRoutes } from './modules/health/routes.js';
import {
  frameworkErrorHandler,
  registerErrorHandler,
  registerNotFound,
  rewriteBadUrl,
} from './plugins/error-handler.js';
import { registerEtag } from './plugins/etag.js';
import { genReqId, registerRequestId } from './plugins/request-id.js';

export interface BuildAppOptions {
  /** Overrides config.RATE_LIMIT_MAX (tests use a small value to prove 429). */
  rateLimitMax?: number;
  /** Overrides config.TRUST_PROXY. */
  trustProxy?: string | boolean | number;
  /** Tests only: where log lines go (default stdout) and at which level (default config.LOG_LEVEL). */
  logStream?: NodeJS.WritableStream;
  logLevel?: string;
}

/** Registers plugins and routes; never listens (tests use app.inject()). */
export async function buildApp(opts: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: opts.logLevel ?? config.LOG_LEVEL,
      ...(opts.logStream ? { stream: opts.logStream } : {}),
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
    // nginx in front overwrites X-Forwarded-For with its peer address; only the peers named by TRUST_PROXY (nginx's
    // fixed address in docker-compose.yml) may set it, so rate limiting keys on the real client IP (docs/REDTEAM.md).
    // A hop count (number) is accepted at runtime but Fastify 5 fails closed on it (trusts no peer); its types omit it.
    trustProxy: (opts.trustProxy ?? config.TRUST_PROXY) as string | boolean,
    // During shutdown, finish requests normally (with Connection: close) instead of Fastify's own 503 body, which
    // is not the API's error shape (D-003).
    return503OnClosing: false,
    bodyLimit: 100 * 1024,
    // Bad URLs are rewritten to a sentinel path so they pass through every hook (cache, helmet, rate limit);
    // frameworkErrors stays as a fallback.
    rewriteUrl: rewriteBadUrl,
    frameworkErrors: frameworkErrorHandler,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registerRequestId(app);
  registerErrorHandler(app);
  registerEtag(app);

  // NFR-5: the same policy as the web container's nginx (web/vite-csp.ts, D-019) minus the theme script's hash, which
  // only the HTML needs: no 'unsafe-inline' anywhere, no framing. Frame and referrer headers match nginx's too.
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
  // Same origin only: the browser reaches the API through the web container's /api proxy, so no CORS headers.
  await app.register(cors, { origin: false });
  await app.register(rateLimit, {
    max: opts.rateLimitMax ?? config.RATE_LIMIT_MAX,
    timeWindow: '1 minute',
  });
  registerNotFound(app);

  await app.register(healthRoutes);
  // The spec puts the read API under /api; nginx keeps the prefix (D-012).
  await app.register(catalogRoutes, { prefix: '/api' });

  return app;
}
