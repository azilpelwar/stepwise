import { z } from 'zod';

/**
 * Every variable has a safe, non-secret default so `docker compose up` works from a fresh clone.
 * Later slices add one variable per timer the spec defines.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  DATABASE_URL: z.string().min(1).default('postgres://app:app@db:5432/app'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(200).default(20),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
  /**
   * Which peers may set X-Forwarded-For (Fastify `trustProxy`): the client address is the right-most entry not sent
   * by one of them. docker-compose.yml sets nginx's fixed address, so only nginx is trusted. The default (dev/test,
   * no compose): loopback and private ranges, so a public client calling the API port directly cannot pick its own
   * rate-limit key. Takes a comma-separated list of addresses, CIDRs or proxy-addr names, "true" / "false", or a hop
   * count (digits only, e.g. "1"), parsed as a number so the app boots; Fastify 5 fails closed on a hop count (it
   * cannot check the peer), so X-Forwarded-For is then ignored and every request is keyed on its peer address.
   */
  TRUST_PROXY: z
    .string()
    .min(1)
    .default('loopback,linklocal,uniquelocal')
    .transform((v): string | boolean | number =>
      v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? Number(v) : v,
    ),
  /** content/ tree seeded at startup (CT-5); relative paths resolve against the working directory. */
  CONTENT_DIR: z.string().min(1).default('./content'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${issues}`);
  }
  return parsed.data;
}

export const config = loadConfig();
