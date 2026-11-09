import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5173;
const SERVER_PORT = 8787;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    viewport: { width: 1440, height: 1100 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm --filter @catan/server dev',
      url: `http://127.0.0.1:${SERVER_PORT}/health`,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: `pnpm --filter @catan/web exec vite dev --host 127.0.0.1 --port ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
