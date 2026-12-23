import { readdirSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import { getSpaBaseUrl, getSpaUrl, shouldIgnoreHTTPSErrors } from './e2e/utils/e2e-urls';

dotenv.config();

const testDir = path.join(__dirname, 'e2e', 'tests');
const clinicalSpec = process.env.E2E_CLINICAL_SPEC;
if (clinicalSpec) {
  if (process.env.E2E_GATE_TARGET !== 'DEV') throw new Error('A focused clinical run requires DEV.');
  if (
    !/^[a-z0-9][a-z0-9-]*\.spec\.ts$/.test(clinicalSpec) ||
    !readdirSync(testDir, { withFileTypes: true }).some((file) => file.isFile() && file.name === clinicalSpec)
  ) {
    throw new Error('Select an existing clinical spec filename from e2e/tests.');
  }
}

const BASE_URL = getSpaBaseUrl();
const storageState = process.env.E2E_SKIP_AUTH === 'true' ? undefined : 'e2e/storage-state.json';
const webServerCommand = process.env.E2E_WEB_SERVER_COMMAND ?? 'yarn start';
const webServer =
  process.env.E2E_DISABLE_WEB_SERVER === 'true'
    ? undefined
    : {
        command: webServerCommand,
        url: getSpaUrl('login'),
        timeout: 120_000,
        reuseExistingServer: !process.env.CI,
      };

export default defineConfig({
  testDir,
  ...(clinicalSpec && { testMatch: path.join(testDir, clinicalSpec), preserveOutput: 'never' }),
  timeout: 60_000,
  retries: 2,
  workers: 2,
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: BASE_URL,
    storageState,
    ignoreHTTPSErrors: shouldIgnoreHTTPSErrors(),
    trace: clinicalSpec ? 'off' : 'on-first-retry',
    screenshot: clinicalSpec ? 'off' : 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'tablet', use: { viewport: { width: 1024, height: 768 } } },
    { name: 'mobile', use: { viewport: { width: 375, height: 812 } } },
  ],
  webServer,
});
