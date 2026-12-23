import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E Configuration for StockFlow
 *
 * Configured for testing Vite frontend against Express API.
 * Uses chromium headless by default.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: false, // Run sequentially for stateful workflow
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.CI
    ? [
        {
          command: 'npm --prefix ../server start',
          url: 'http://localhost:5000/api/health',
          reuseExistingServer: false,
          timeout: 15000,
        },
        {
          command: 'npm run dev',
          url: 'http://localhost:5173',
          reuseExistingServer: false,
          timeout: 15000,
        },
      ]
    : undefined,
});
