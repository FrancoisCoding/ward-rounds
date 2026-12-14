import { defineConfig, devices } from '@playwright/test';

const serverMode = process.env.CI || process.env.WARD_ROUNDS_TEST_PRODUCTION === '1'
  ? 'start' : 'dev';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:3141',
    channel: process.env.WARD_ROUNDS_TEST_SYSTEM_CHROME === '1' ? 'chrome' : undefined,
  },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: {
      width: 768, height: 1024,
    }, hasTouch: true } },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: [
    {
      command: 'node tests/study-provider.mjs',
      url: 'http://127.0.0.1:3139/health',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `node node_modules/next/dist/bin/next ${serverMode} --hostname 127.0.0.1 --port 3141`,
      url: 'http://127.0.0.1:3141',
      env: {
        QUIZ_RUNNER: 'standalone',
        WARD_ROUNDS_SKELETON_CAPTURE: '1',
        SUPABASE_PROJECT_URL: 'http://127.0.0.1:3139',
        SUPABASE_PUBLISHABLE_KEY: 'local-browser-test',
        // Keep browser tests off any real database named in a local .env file.
        QUIZ_WORKER_DATABASE_URL: '',
        SUPABASE_DIRECT_CONNECT_STRING: '',
      },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
