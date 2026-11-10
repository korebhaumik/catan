import { defineConfig, devices } from '@playwright/test';

const web = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './e2e-pwa',
  timeout: 45_000,
  reporter: 'list',
  use: { baseURL: web, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'mobile', use: devices['Pixel 7'] },
  ],
  webServer: [
    { command: 'pnpm --filter @catan/web preview --host 127.0.0.1 --port 4173 --strictPort', url: web },
    { command: 'pnpm --filter @catan/server dev', url: 'http://127.0.0.1:8787/health', reuseExistingServer: true },
  ],
});
