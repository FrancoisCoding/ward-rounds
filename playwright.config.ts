import { defineConfig, devices } from '@playwright/test';

// Playwright stops its servers with taskkill. Without System32 on PATH that silently fails, and
// every run then hangs for minutes after the last test.
if (process.platform === 'win32') process.env.PATH += `;${process.env.SystemRoot}\\System32`;

/** Each folder under tests/e2e is a project, so one area can run alone. */
const areas = ['auth', 'library', 'play', 'study', 'community', 'shell'];
const serverMode = process.env.WARD_ROUNDS_TEST_DEV === '1' ? 'dev' : 'start';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  // Focus-return assertions race when browsers compete for CPU, so CI runs one browser per shard.
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: 'http://127.0.0.1:3141',
    channel: process.env.WARD_ROUNDS_TEST_SYSTEM_CHROME === '1' ? 'chrome' : undefined,
  },
  projects: [
    ...areas.map((area) => ({ name: area, testDir: './tests/e2e/' + area, use: devices['Desktop Chrome'] })),
    { name: 'phone', grep: /@phone/, use: devices['Pixel 7'] },
  ],
  // Never reuse a server: a leftover one serves an old build and hides real results.
  webServer: [
    {
      command: 'node tests/support/study-provider.mjs',
      url: 'http://127.0.0.1:3139/health',
      reuseExistingServer: false,
    },
    {
      command: `node node_modules/next/dist/bin/next ${serverMode} --hostname 127.0.0.1 --port 3141`,
      url: 'http://127.0.0.1:3141',
      reuseExistingServer: false,
      env: {
        QUIZ_RUNNER: 'standalone',
        WARD_ROUNDS_SKELETON_CAPTURE: '1',
        SUPABASE_PROJECT_URL: 'http://127.0.0.1:3139',
        SUPABASE_PUBLISHABLE_KEY: 'local-browser-test',
        // Keep browser tests off any real database named in a local .env file.
        QUIZ_WORKER_DATABASE_URL: '',
        SUPABASE_DIRECT_CONNECT_STRING: '',
      },
    },
  ],
});
