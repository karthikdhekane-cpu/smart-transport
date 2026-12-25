import { defineConfig, devices } from '@playwright/test';

if (process.env.CAMPBUS_E2E_ISOLATED !== '1' ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== 'demo-campbus' ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
  throw new Error('Run npm run test:e2e to start the isolated demo environment');
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 75000,
  reporter: [['dot'], ['json', { outputFile: 'test-results/regression.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:3137',
    launchOptions: { executablePath: process.env.CAMPBUS_BROWSER_PATH },
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
