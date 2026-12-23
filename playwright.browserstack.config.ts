import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// BrowserStack (browserstack.yml) turns each Playwright project into one per
// platform, so the local desktop/tablet/mobile projects would triple every run.
// Here there is a single project, and the platform decides browser and device.
export default defineConfig({
  ...base,
  // Playwright's video and trace do not work over BrowserStack's remote sessions.
  use: { ...base.use, trace: 'off' },
  globalSetup: './e2e/browserstack-setup.ts',
  // They ask the server for files, so no browser takes part.
  grepInvert: /@http/,
  projects: [{ name: 'browserstack' }],
});
