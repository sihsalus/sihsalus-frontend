import * as dotenv from 'dotenv';
import { loginToOpenmrsAndWriteStorageState } from './utils/e2e-api';

dotenv.config();

// The BrowserStack run (playwright.browserstack.config.ts) has read-only specs
// only, so it signs in and stops there. The clinical gate's remote preflight
// (global-setup.ts) guards specs that write clinical data, and none runs here.
async function browserstackSetup() {
  await loginToOpenmrsAndWriteStorageState({ locale: 'es', storageStatePath: 'e2e/storage-state.json' });
}

export default browserstackSetup;
