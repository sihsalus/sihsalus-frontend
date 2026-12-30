import { getCoreTranslation } from '@openmrs/esm-framework';
import { getPreferredIdentifier, type MinimalIdentifier } from '@openmrs/esm-utils';
import React from 'react';
import { formatShortAge } from '../utils/patient-age';
import styles from './patient-summary.scss';

interface PatientSummaryProps {
  patient: {
    display: string;
    identifiers?: Array<MinimalIdentifier>;
    person?: { birthdate?: string | null; display?: string; gender?: string };
  };
}

/** The age and the sex, without what is unknown. */
export function getAgeAndSex({ person }: PatientSummaryProps['patient']): Array<string> {
  const { birthdate, gender } = person ?? {};
  const sex = gender === 'M' || gender === 'F' ? getCoreTranslation(gender === 'M' ? 'male' : 'female') : '';
  return [formatShortAge(birthdate), sex].filter(Boolean);
}

/** Who the patient is, in two lines: to check the identity before changing anything. */
export const PatientSummary: React.FC<PatientSummaryProps> = ({ patient }) => {
  const identifier = getPreferredIdentifier(patient.identifiers);
  const details = [
    ...getAgeAndSex(patient),
    identifier && `${identifier.identifierType?.display ?? ''} ${identifier.identifier}`.trim(),
  ];

  return (
    <div>
      <p className={styles.name}>{patient.person?.display || patient.display}</p>
      <p className={styles.details}>{details.filter(Boolean).join(' · ')}</p>
    </div>
  );
};
