import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { FormEncounters } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from './config-schema';

const Screenings: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const session = useSession();
  const { forms } = useConfig<ConfigObject>();

  return (
    <FormEncounters
      canEdit={userHasAccess('app:hoja.clinica.tamizajes.editar', session?.user)}
      emptyText={t('noScreenings', 'There are no screenings recorded for this patient.')}
      forms={forms}
      patientUuid={patientUuid}
      title={t('tamizajes', 'Screenings')}
    />
  );
};

export default Screenings;
