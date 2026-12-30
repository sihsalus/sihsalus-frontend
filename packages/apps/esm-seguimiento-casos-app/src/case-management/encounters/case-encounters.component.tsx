import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { FormEncounters } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../config-schema';
import { caseMonitoringEditPrivilege } from '../../utils/constants';

const CaseEncounters: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const session = useSession();
  const { caseManagementForms } = useConfig<ConfigObject>();

  return (
    <FormEncounters
      canEdit={userHasAccess(caseMonitoringEditPrivilege, session?.user)}
      emptyText={t('noEncounterToDisplay', 'There are no follow-up encounters to display for this patient.')}
      forms={caseManagementForms}
      patientUuid={patientUuid}
      title={t('caseEncounter', 'Clinical case follow-up')}
    />
  );
};

export default CaseEncounters;
