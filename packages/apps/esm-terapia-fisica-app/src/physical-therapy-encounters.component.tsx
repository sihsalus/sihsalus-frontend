import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { FormEncounters } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from './config-schema';

const PhysicalTherapyEncounters: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const session = useSession();
  const { forms } = useConfig<ConfigObject>();

  return (
    <FormEncounters
      canEdit={userHasAccess('app:hoja.clinica.terapiaFisica.editar', session?.user)}
      emptyText={t('noPhysicalTherapyEncounters', 'There are no physical therapy encounters for this patient.')}
      forms={forms}
      patientUuid={patientUuid}
      title={t('physicalTherapyEncounters', 'Physical therapy encounters')}
    />
  );
};

export default PhysicalTherapyEncounters;
