import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../../config-schema';
import { cancerPreventionEditPrivilege } from '../../../constants';
import { useFormControls } from '../../../hooks/useRecordedControls';
import CareSummaryTable, { type ControlRow } from '../../../ui/care-summary-table/care-summary-table.component';

interface ScreeningsProps {
  patientUuid: string;
}

/** What CANCER-001 and CANCER-002 record. Only the second one asks for the counseling, and a row without answers is not shown. */
function useScreeningRows(): ControlRow[] {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { followUpConcepts: concepts } = useConfig<ConfigObject>();

  return [
    { id: 'method', label: t('screeningMethod', 'Method'), concepts: [concepts.screeningMethod] },
    { id: 'result', label: t('screeningResult', 'Result'), concepts: [concepts.screeningResult] },
    { id: 'counseling', label: t('counselingGiven', 'Counseling given'), concepts: [concepts.counselingGiven] },
    { id: 'remarks', label: t('observations', 'Observations'), concepts: [concepts.remarks] },
    { id: 'plan', label: t('planOrReferral', 'Plan or referral'), concepts: [concepts.plan] },
    { id: 'next', label: t('nextScreening', 'Next screening'), concepts: [concepts.nextDate] },
  ];
}

export const CervicalScreenings: React.FC<ScreeningsProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { encounterTypes, formsList } = useConfig<ConfigObject>();
  const screenings = useFormControls(
    patientUuid,
    encounterTypes.cervicalCancerScreening,
    formsList.cervicalCancerScreeningForm,
  );

  return (
    <CareSummaryTable
      {...screenings}
      editPrivilege={cancerPreventionEditPrivilege}
      emptyStateText={t('cervicalScreenings_lower', 'cervical cancer screenings')}
      formUuid={formsList.cervicalCancerScreeningForm}
      patientUuid={patientUuid}
      recordName={t('screening', 'Screening')}
      rows={useScreeningRows()}
      title={t('cervicalScreeningTitle', 'Cervical cancer screening')}
    />
  );
};

export const BreastScreenings: React.FC<ScreeningsProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { encounterTypes, formsList } = useConfig<ConfigObject>();
  const screenings = useFormControls(
    patientUuid,
    encounterTypes.breastCancerScreening,
    formsList.breastCancerScreeningForm,
  );

  return (
    <CareSummaryTable
      {...screenings}
      editPrivilege={cancerPreventionEditPrivilege}
      emptyStateText={t('breastScreenings_lower', 'breast cancer screenings')}
      formUuid={formsList.breastCancerScreeningForm}
      patientUuid={patientUuid}
      recordName={t('screening', 'Screening')}
      rows={useScreeningRows()}
      title={t('breastScreeningTitle', 'Breast cancer screening')}
    />
  );
};
