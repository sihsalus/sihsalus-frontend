import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { FormEncounters } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from './config-schema';

const PsychologyEncounters: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const session = useSession();
  const { forms } = useConfig<ConfigObject>();

  return (
    <FormEncounters
      canEdit={userHasAccess('app:hoja.clinica.psicologia.editar', session?.user)}
      emptyText={t('noPsychologyEncounters', 'There are no psychology encounters for this patient.')}
      forms={forms}
      patientUuid={patientUuid}
      title={t('psychologyEncounters', 'Psychology encounters')}
    />
  );
};

export default PsychologyEncounters;
