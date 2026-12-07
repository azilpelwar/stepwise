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
 * EN-27 baselines exist for Linux only (web/e2e/__screenshots__/linux; font rasterising differs per platform), so
 * the `visual` project runs on Linux, or elsewhere with VISUAL=1 (`make visual` sets it; `make visual UPDATE=1`
 * writes that platform's baselines).
 */
const VISUAL = process.platform === 'linux' || process.env.VISUAL === '1';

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
  // The chromium project runs one test at a time (timing assertions); EN-27 shots run in parallel after it.
  workers: 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['visual/**', 'perf/**'],
      workers: 1,
      use: { ...devices['Desktop Chrome'], channel: browserChannel() },
    },
    ...(VISUAL
      ? [
          {
            // EN-27 baselines per platform: font rasterising differs between Linux, macOS and Windows.
            name: 'visual',
            testDir: './e2e/visual',
            snapshotPathTemplate: '{testDir}/../__screenshots__/{platform}/{arg}{ext}',
            dependencies: ['chromium'],
            fullyParallel: true,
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
            dependencies: [VISUAL ? 'visual' : 'chromium'],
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
        DATABASE_URL: `postgres://app:app@localhost:${DB_DEV_PORT}/app_e2e`,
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
      // FR-44: the About page's build links (same default as docker-compose.yml).
      env: { VITE_REPO_URL: process.env.VITE_REPO_URL || 'https://github.com/azilpelwar/stepwise' },
    },
    ...(PERF
      ? [
          {
            // Always a fresh build of the current source, never a stale server; /api is proxied to the API above.
            command: `npx vite build --manifest --logLevel warn && npx vite preview --port ${PREVIEW_PORT} --strictPort`,
            url: `http://localhost:${PREVIEW_PORT}`,
            reuseExistingServer: false,
            timeout: 120_000,
            env: { VITE_REPO_URL: process.env.VITE_REPO_URL || 'https://github.com/azilpelwar/stepwise' },
          },
        ]
      : []),
  ],
});
