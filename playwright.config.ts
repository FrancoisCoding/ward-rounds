import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: { baseURL: 'http://127.0.0.1:3137' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: {
      width: 768, height: 1024,
    }, hasTouch: true } },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: {
    command: 'npm run dev -- --hostname 127.0.0.1 --port 3137',
    url: 'http://127.0.0.1:3137',
    reuseExistingServer: !process.env.CI,
  },
});
