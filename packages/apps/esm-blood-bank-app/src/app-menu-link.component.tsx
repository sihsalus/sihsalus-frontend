import { ConfigurableLink, useConfig } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';

import type { BloodBankConfig } from './config-schema';
import { basePath, moduleName } from './constants';

export default function AppMenuLink() {
  const { t } = useTranslation(moduleName);
  const { enabled } = useConfig<BloodBankConfig>();

  if (!enabled) return null;

  return (
    <ConfigurableLink to={`${globalThis.spaBase}${basePath}`}>{t('appTitle', 'Banco de Sangre')}</ConfigurableLink>
  );
}
