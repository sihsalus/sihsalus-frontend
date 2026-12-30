import {
  fetchVisitInsurance,
  getSisFinancingState,
  InlineNotice,
  normalizeFinanciadorConceptUuid,
  SIS_CONCEPT_UUID,
} from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';

/** Whoever charges a service has to know that the public insurance may already pay for it. */
export const SisNotice: React.FC<{ visitUuid: string }> = ({ visitUuid }) => {
  const { t } = useTranslation();
  const { data: insurance } = useSWR(['visit-insurance', visitUuid], () => fetchVisitInsurance(visitUuid));

  if (!insurance || normalizeFinanciadorConceptUuid(insurance.financiadorUuid) !== SIS_CONCEPT_UUID) {
    return null;
  }

  return getSisFinancingState(insurance) === 'active' ? (
    <InlineNotice
      subtitle={t('coveredBySisHelp', 'Charge only what the insurance does not cover.')}
      title={t('coveredBySis', 'The SIS covers this visit')}
    />
  ) : (
    <InlineNotice
      subtitle={t('sisNotVerifiedHelp', 'Confirm the coverage in Admission before charging.')}
      title={t('sisNotVerified', 'The SIS pays for this visit, but its validity has not been verified')}
    />
  );
};
