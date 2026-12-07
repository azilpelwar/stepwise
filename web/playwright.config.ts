import { existsSync } from 'node:fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const DB_DEV_PORT = process.env.DB_DEV_PORT ?? '55432';
const API_PORT = process.env.APP_PORT ?? '3000';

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
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: browserChannel() },
    },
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
  ],
});
