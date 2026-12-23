import { Link } from '@carbon/react';
import { Launch, WarningAltFilled } from '@carbon/react/icons';
import { age, type FetchResponse, openmrsFetch, useConfig, useDebounce, useSession } from '@openmrs/esm-framework';
import { formatPersonName } from '@openmrs/esm-utils';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';

import { type RegistrationConfig } from '../../../config-schema';
import { moduleName } from '../../../constants';
import {
  getPatientNameSearchUrl,
  isPossibleDuplicate,
  type PatientNameSearchResult,
} from '../../identity/possible-duplicates';
import { getPatientPageUrl } from '../../patient-links';
import { PatientRegistrationContext } from '../../patient-registration-context';
import { peruMedicalRecordPatientIdentifierTypeUuid } from '../../peru-registration-config';
import { isUnidentifiedPatient } from '../../validation/patient-registration-validation';
import styles from './possible-duplicates.scss';

const searchDelay = 600;
const maxVisiblePatients = 3;

/**
 * Warns, without blocking, when a similar patient is already registered. NTS 139-MINSA (5.3.1.1)
 * asks to look for the person before opening a record, and the document alone does not find those
 * who were registered without it.
 */
export const PossibleDuplicates: React.FC = () => {
  const { t } = useTranslation(moduleName);
  const config = useConfig<RegistrationConfig>();
  const session = useSession();
  const { inEditMode, isOffline, values } = useContext(PatientRegistrationContext);
  const canSearch = !inEditMode && !isOffline && !values.personUuidToPromote && !isUnidentifiedPatient(values, config);
  const searchUrl = useDebounce(canSearch ? getPatientNameSearchUrl(values) : null, searchDelay);
  const { data, error: searchFailure } = useSWR<FetchResponse<{ results?: Array<PatientNameSearchResult> }>, Error>(
    searchUrl || null,
    openmrsFetch,
  );
  const similarPatients = canSearch
    ? (data?.data?.results ?? []).filter((patient) => isPossibleDuplicate(patient, values)).slice(0, maxVisiblePatients)
    : [];

  if (canSearch && searchFailure) {
    return (
      <p className={styles.note}>
        {t('similarPatientsUnavailable', 'Could not check whether there are similar patients.')}
      </p>
    );
  }

  return (
    <div className={similarPatients.length ? styles.similarPatients : undefined}>
      <p className={styles.title} role="status">
        {similarPatients.length ? (
          <>
            <WarningAltFilled className={styles.warningIcon} size={16} aria-hidden />
            {t(
              'similarPatientsTitle',
              'Similar patients are already registered. Check that it is not the same person.',
            )}
          </>
        ) : null}
      </p>
      {similarPatients.length ? (
        <ul className={styles.patientList}>
          {similarPatients.map(({ uuid, identifiers, person }) => {
            const patientName = formatPersonName(person?.display);
            const medicalRecordNumber = identifiers?.find(
              ({ identifierType }) => identifierType?.uuid === peruMedicalRecordPatientIdentifierTypeUuid,
            )?.identifier;
            const details = [
              person?.birthdate ? age(person.birthdate) : null,
              medicalRecordNumber
                ? t('medicalRecordNumberValue', 'Record {{number}}', { number: medicalRecordNumber })
                : null,
            ].filter(Boolean);

            return (
              <li className={styles.patient} key={uuid}>
                <span>
                  <strong>{patientName}</strong> {details.join(' · ')}
                </span>
                <Link
                  className={styles.openPatient}
                  href={getPatientPageUrl(uuid, session, medicalRecordNumber)}
                  target="_blank"
                  rel="noreferrer"
                  renderIcon={Launch}
                  aria-label={t('openSimilarPatient', 'Open {{patientName}} in a new tab', { patientName })}
                >
                  {t('openPatient', 'Open patient')}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
};
