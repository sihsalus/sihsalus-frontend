import { defineConfigSchema, getAsyncLifecycle, registerBreadcrumbs } from '@openmrs/esm-framework';

import { configSchema } from './config-schema';

export const importTranslation = require.context('../translations', false, /.json$/, 'lazy');

const moduleName = '@sihsalus/esm-dyaku-app';
const options = {
  featureName: 'dyaku-patients',
  moduleName,
};

export function startupApp(): void {
  defineConfigSchema(moduleName, configSchema);

  registerBreadcrumbs([
    {
      path: `${globalThis.spaBase}/dyaku-patients`,
      // t('minsaPatients', 'Patients at MINSA')
      title: () =>
        Promise.resolve(globalThis.i18next.t('minsaPatients', { defaultValue: 'Patients at MINSA', ns: moduleName })),
      parent: `${globalThis.spaBase}/system-administration`,
    },
  ]);
}

export const dyakuPatientsLink = getAsyncLifecycle(
  () => import('./dyaku-patients/dyaku-patients-link.component'),
  options,
);

export const dyakuPatientsPage = getAsyncLifecycle(() => import('./root.component'), options);
