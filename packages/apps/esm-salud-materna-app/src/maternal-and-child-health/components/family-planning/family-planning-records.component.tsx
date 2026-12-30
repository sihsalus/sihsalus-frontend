import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../../config-schema';
import { familyPlanningEditPrivilege } from '../../../constants';
import { useFormControls } from '../../../hooks/useRecordedControls';
import CareSummaryTable from '../../../ui/care-summary-table/care-summary-table.component';

interface FamilyPlanningProps {
  patientUuid: string;
}

/** What PF-001 records: the counseling and the method that was chosen or given. */
export const ContraceptiveMethods: React.FC<FamilyPlanningProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { encounterTypes, followUpConcepts: concepts, formsList } = useConfig<ConfigObject>();
  const records = useFormControls(patientUuid, encounterTypes.familyPlanning, formsList.familyPlanningCounselingForm);

  return (
    <CareSummaryTable
      {...records}
      editPrivilege={familyPlanningEditPrivilege}
      emptyStateText={t('familyPlanningCounseling_lower', 'family planning counseling sessions')}
      formUuid={formsList.familyPlanningCounselingForm}
      patientUuid={patientUuid}
      recordName={t('visit', 'Visit')}
      rows={[
        {
          id: 'method',
          label: t('contraceptiveMethod', 'Contraceptive method'),
          concepts: [concepts.contraceptiveMethod],
        },
        { id: 'counseling', label: t('counselingGiven', 'Counseling given'), concepts: [concepts.counselingGiven] },
        { id: 'remarks', label: t('observations', 'Observations'), concepts: [concepts.remarks] },
        { id: 'next', label: t('nextAppointment', 'Next appointment'), concepts: [concepts.nextDate] },
      ]}
      title={t('counselingAndMethod', 'Counseling and method')}
    />
  );
};

/** What PF-002 records: how the use of the method goes. */
export const FamilyPlanningFollowUp: React.FC<FamilyPlanningProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { encounterTypes, followUpConcepts: concepts, formsList } = useConfig<ConfigObject>();
  const records = useFormControls(patientUuid, encounterTypes.familyPlanning, formsList.familyPlanningFollowupForm);

  return (
    <CareSummaryTable
      {...records}
      editPrivilege={familyPlanningEditPrivilege}
      emptyStateText={t('familyPlanningFollowUp_lower', 'family planning controls')}
      formUuid={formsList.familyPlanningFollowupForm}
      patientUuid={patientUuid}
      rows={[
        {
          id: 'method',
          label: t('contraceptiveMethod', 'Contraceptive method'),
          concepts: [concepts.contraceptiveMethod],
        },
        { id: 'adherence', label: t('adherence', 'Adherence'), concepts: [concepts.adherence] },
        {
          id: 'adverseEffects',
          label: t('adverseEffects', 'Adverse effects or difficulties'),
          concepts: [concepts.adverseEffects],
        },
        { id: 'plan', label: t('planOrMethodChange', 'Plan or change of method'), concepts: [concepts.plan] },
        { id: 'next', label: t('nextAppointment', 'Next appointment'), concepts: [concepts.nextDate] },
      ]}
      title={t('familyPlanningFollowUp', 'Family planning follow-up')}
    />
  );
};
