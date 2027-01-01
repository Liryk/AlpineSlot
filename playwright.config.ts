import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);
const host = '127.0.0.1';
const port = 5174;
const baseURL = `http://${host}:${port}`;

export default defineConfig({
  testDir: './e2e/specs',
  testMatch: '**/*.e2e.ts',
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // Parallel WebGL sessions can stall Chromium context teardown during tracing.
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: isCI ? 'on-first-retry' : 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run dev -- --mode e2e --host ${host} --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
