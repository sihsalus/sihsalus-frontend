import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  globalSetup: undefined,
  use: { ...base.use, trace: 'off', storageState: undefined },
  grepInvert: /@http/,
  projects: [{ name: 'browserstack' }],
});
