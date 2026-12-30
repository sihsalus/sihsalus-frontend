import { age, ExtensionSlot, formatPartialDate, getPatientName } from '@openmrs/esm-framework';
import { formatPersonName, getPatientCardIdentifiers } from '@openmrs/esm-utils';
import React, { useMemo } from 'react';
import styles from './patient-banner.scss';

interface SihsalusPatientInfoProps {
  /** Goes at the end of the last line. */
  children?: React.ReactNode;
  patient: fhir.Patient;
  renderedFrom?: string;
}

const dniIdentifierTypeUuid = '550e8400-e29b-41d4-a716-446655440001';
const dniValuePattern = /^\d{8}$/;
function isDniIdentifier(identifier: fhir.Identifier) {
  const type = identifier.type;
  const typeText = type?.text?.trim().toLowerCase();
  const coding = type?.coding?.[0];
  const codingCode = coding?.code?.trim().toLowerCase();
  const codingDisplay = coding?.display?.trim().toLowerCase();

  return (
    typeText === 'dni' ||
    codingDisplay === 'dni' ||
    codingCode === 'dni' ||
    coding?.code === dniIdentifierTypeUuid ||
    Boolean(identifier.value && dniValuePattern.test(identifier.value))
  );
}

function getGenderDisplay(gender?: string) {
  switch (gender?.toLowerCase()) {
    case 'male':
      return { icon: '\u2642', label: 'Masculino' };
    case 'female':
      return { icon: '\u2640', label: 'Femenino' };
    case 'other':
      return { icon: '', label: 'Otro' };
    case 'unknown':
      return { icon: '', label: 'Desconocido' };
    default:
      return gender ? { icon: '', label: gender } : null;
  }
}

function Identifier({ identifier, highlighted }: { identifier: fhir.Identifier; highlighted: boolean }) {
  const label = identifier.type?.text;

  return (
    <span className={highlighted ? styles.highlightedIdentifier : styles.plainIdentifier}>
      {label ? <span>{label}:&nbsp;</span> : null}
      <span className={styles.identifierValue}>{identifier.value}</span>
    </span>
  );
}

function PatientIdentifiers({ identifiers }: { identifiers: fhir.Identifier[] }) {
  const sortedIdentifiers = [...identifiers].sort((a, b) => Number(isDniIdentifier(b)) - Number(isDniIdentifier(a)));
  const hasDniIdentifier = sortedIdentifiers.some(isDniIdentifier);

  return (
    <>
      {sortedIdentifiers.map((identifier, index) => {
        const highlighted = hasDniIdentifier ? isDniIdentifier(identifier) : index === 0;

        return (
          <React.Fragment key={`${identifier.type?.text}-${identifier.value}`}>
            <Identifier identifier={identifier} highlighted={highlighted} />
            {index < sortedIdentifiers.length - 1 ? (
              <span className={styles.patientInfoSeparator}>&middot;</span>
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
}

export function SihsalusPatientInfo({ children, patient, renderedFrom }: SihsalusPatientInfoProps) {
  const gender = getGenderDisplay(patient.gender);
  const identifiers = getPatientCardIdentifiers(patient);
  const extensionState = useMemo(() => ({ patientUuid: patient.id, patient, renderedFrom }), [patient, renderedFrom]);

  return (
    <div className={styles.patientInfo}>
      <div className={styles.patientNameRow}>
        <span className={styles.patientName}>{formatPersonName(getPatientName(patient))}</span>
        {gender ? (
          <span className={styles.patientGender}>
            {gender.icon ? <span aria-hidden="true">{gender.icon}</span> : null}
            <span>{gender.label}</span>
          </span>
        ) : null}
        <ExtensionSlot className={styles.patientTagsSlot} name="patient-banner-tags-slot" state={extensionState} />
      </div>
      <div className={styles.patientDemographics}>
        {patient.birthDate ? (
          <>
            <span>{age(patient.birthDate)}</span>
            <span className={styles.patientInfoSeparator}>&middot;</span>
            <span>{formatPartialDate(patient.birthDate, { time: false })}</span>
            {identifiers.length > 0 ? <span className={styles.patientInfoSeparator}>&middot;</span> : null}
          </>
        ) : null}
        <PatientIdentifiers identifiers={identifiers} />
        <ExtensionSlot className={styles.patientBottomSlot} name="patient-banner-bottom-slot" state={extensionState} />
        {children}
      </div>
    </div>
  );
}
