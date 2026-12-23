import { useTranslation } from 'react-i18next';

import type { DemographicField } from './demographics';
import type { DyakuProblem } from './dyaku-patients.resource';

export function useDemographicLabels(): Record<DemographicField, string> {
  const { t } = useTranslation();
  return {
    familyName: t('familyName', 'First surname'),
    familyName2: t('familyName2', 'Second surname'),
    givenNames: t('givenNames', 'Given names'),
    gender: t('sex', 'Sex'),
    birthdate: t('birthDate', 'Date of birth'),
    phone: t('phone', 'Phone'),
    email: t('email', 'Email'),
  };
}

/** Fixed texts: the detail of a failure never reaches the screen. */
export function useProblemTexts(): Record<DyakuProblem, string> {
  const { t } = useTranslation();
  return {
    syncIdentityAmbiguous: t('syncIdentityAmbiguous', 'The number is in more than one chart, or in a voided one.'),
    syncIdentityInvalid: t('syncIdentityInvalid', 'The MINSA record is inactive or has more than one DNI.'),
    syncImportFailed: t('syncImportFailed', 'Review the chart before trying again.'),
    syncInProgress: t('syncInProgress', 'This patient is already being saved.'),
    syncLocalLookupFailed: t('syncLocalLookupFailed', 'Check the connection and your permissions.'),
    syncLocalRecordChanged: t('syncLocalRecordChanged', 'The chart changed while you reviewed it. Compare again.'),
    syncMetadataInvalid: t(
      'syncMetadataInvalid',
      'The document types or the location are not configured. Tell support.',
    ),
    syncPatientDataInvalid: t('syncPatientDataInvalid', 'MINSA lacks the names, sex or date of birth.'),
    syncRemoteResponseInvalid: t('syncRemoteResponseInvalid', 'The MINSA answer is not valid. Tell support.'),
    syncWriteUnconfirmed: t(
      'syncWriteUnconfirmed',
      'The server did not confirm the change. Review the data before trying again.',
    ),
  };
}
