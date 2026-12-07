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
   * by one of them. Default: private and loopback ranges (nginx and the Docker network), so a public client calling
   * port 3000 directly cannot pick its own rate-limit key with a forged header. Takes a comma-separated list of
   * addresses, CIDRs or proxy-addr names, or "true" / "false".
   */
  TRUST_PROXY: z
    .string()
    .min(1)
    .default('loopback,linklocal,uniquelocal')
    .transform((v): string | boolean => (v === 'true' ? true : v === 'false' ? false : v)),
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
