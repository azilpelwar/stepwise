import { existsSync } from 'node:fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const DB_DEV_PORT = process.env.DB_DEV_PORT ?? '55432';
const API_PORT = process.env.APP_PORT ?? '3000';
/**
 * NFR-1 timings (D-029) run only with PERF=1 (`make perf`): they need an idle machine and the production build
 * (`vite build` + `vite preview`, gzip like nginx).
 */
const PERF = process.env.PERF === '1';
const PREVIEW_PORT = process.env.PREVIEW_PORT ?? '4173';
/**
 * EN-27 baselines (web/e2e/__screenshots__/linux) are made in the pinned Playwright image of docker-compose.e2e.yml,
 * the same image CI runs. Font rasterising differs per machine and browser build, so a baseline is only valid in that
 * image: the `visual` project runs there (PW_PINNED_IMAGE=1, set by the compose file) or when VISUAL=1 forces it.
 * `make visual` runs it in the image; `make visual UPDATE=1` rewrites the baselines there.
 */
const VISUAL = process.env.PW_PINNED_IMAGE === '1' || process.env.VISUAL === '1';
/**
 * CI splits the functional e2e into jobs of about equal run time (measured 2026-12-08 in the pinned image: 910 s in
 * all). E2E_GROUP picks one: `smoke` is problems-smoke.spec.ts (~440 s, so CI halves it with --shard=1/2 and 2/2),
 * `mixed` is the files below (~230 s), and `rest` is every other spec (~240 s), so a new spec file always runs
 * somewhere. Unset: every spec. Re-measure and move files between groups when one job gets much slower.
 */
const E2E_GROUPS: Record<string, string[]> = {
  smoke: ['problems-smoke.spec.ts'],
  mixed: [
    'max-input.spec.ts',
    'catalogue.spec.ts',
    'about.spec.ts',
    'security.spec.ts',
    'shell.spec.ts',
    'build-chunks.spec.ts',
  ],
};
const E2E_GROUP = process.env.E2E_GROUP ?? '';
if (E2E_GROUP && E2E_GROUP !== 'rest' && !E2E_GROUPS[E2E_GROUP]) {
  throw new Error(`E2E_GROUP must be one of ${[...Object.keys(E2E_GROUPS), 'rest'].join(', ')}`);
}
const groupFilter =
  E2E_GROUP === 'rest'
    ? { testIgnore: ['visual/**', 'perf/**', ...Object.values(E2E_GROUPS).flat()] }
    : E2E_GROUP
      ? { testMatch: E2E_GROUPS[E2E_GROUP], testIgnore: ['visual/**', 'perf/**'] }
      : { testIgnore: ['visual/**', 'perf/**'] };
/** The e2e API's database. The pinned image reaches Postgres by its compose service name instead of localhost. */
const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? `postgres://app:app@localhost:${DB_DEV_PORT}/app_e2e`;

/**
 * Playwright's bundled Chromium when it is installed (`npx --prefix web playwright install chromium`, as CI does);
 * otherwise the system Google Chrome. PW_CHANNEL forces a channel (e.g. `chrome`, `msedge`).
 */
function browserChannel(): string | undefined {
  if (process.env.PW_CHANNEL) return process.env.PW_CHANNEL;
  try {
    if (existsSync(chromium.executablePath())) return undefined;
  } catch {
    // no bundled browser registered
  }
  return 'chrome';
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: true,
  retries: process.env.CI ? 1 : 0,
  // The chromium project runs one test at a time (timing assertions); EN-27 shots run 3 at a time, in their own run.
  workers: 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      ...groupFilter,
      workers: 1,
      // One test at a time still, but each test is its own unit, so CI can split one spec file across shards
      // (--shard) instead of handing a whole file (problems-smoke.spec.ts: ~7 min) to one job.
      fullyParallel: true,
      use: { ...devices['Desktop Chrome'], channel: browserChannel() },
    },
    ...(VISUAL
      ? [
          {
            // EN-27 baselines per platform: font rasterising differs between Linux, macOS and Windows.
            name: 'visual',
            testDir: './e2e/visual',
            snapshotPathTemplate: '{testDir}/../__screenshots__/{platform}/{arg}{ext}',
            // No dependency on `chromium`: CI runs the two projects in separate jobs, in parallel (see ci.yml), and
            // a local `make check` never runs both at once (`visual` runs only in the pinned image).
            fullyParallel: true,
            // A screenshot that differs differs again on a retry: a retry only doubles the time of a real failure.
            retries: 0,
            expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2 } },
            use: { ...devices['Desktop Chrome'], channel: browserChannel() },
          },
        ]
      : []),
    ...(PERF
      ? [
          {
            // One test at a time on the production build; `make perf` runs it alone (--no-deps).
            name: 'perf',
            testDir: './e2e/perf',
            dependencies: ['chromium'],
            workers: 1,
            fullyParallel: false,
            use: {
              ...devices['Desktop Chrome'],
              channel: browserChannel(),
              baseURL: `http://localhost:${PREVIEW_PORT}`,
            },
          },
        ]
      : []),
  ],
  webServer: [
    {
      // The real API against its own database (app_e2e on the dev Postgres from `make db`).
      command: 'npm run dev',
      cwd: '..',
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
        DATABASE_URL: E2E_DATABASE_URL,
        PORT: API_PORT,
        LOG_LEVEL: 'warn',
        // e2e runs many requests from one IP in a short time.
        RATE_LIMIT_MAX: '5000',
      },
    },
    {
      command: 'npm run dev',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    ...(PERF
      ? [
          {
            // Always a fresh build of the current source, never a stale server; /api is proxied to the API above.
            command: `npx vite build --manifest --logLevel warn && npx vite preview --port ${PREVIEW_PORT} --strictPort`,
            url: `http://localhost:${PREVIEW_PORT}`,
            reuseExistingServer: false,
            timeout: 120_000,
          },
        ]
      : []),
  ],
});
