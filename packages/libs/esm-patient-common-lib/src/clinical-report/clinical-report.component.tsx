import { age, formatDate, getCoreTranslation, parseDate } from '@openmrs/esm-framework';
import React, { forwardRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProviderSignatureDetails } from '../providers/provider-signature';
import styles from './clinical-report.scss';

export interface ClinicalReportPatient {
  display?: string;
  identifiers?: Array<{
    identifier?: string;
    preferred?: boolean;
    voided?: boolean;
    identifierType?: { uuid?: string; display?: string };
  }>;
  person?: { display?: string; birthdate?: string | null; gender?: string | null };
}

export interface ClinicalReportProps {
  title: string;
  facilityName?: string;
  patient: ClinicalReportPatient;
  /** Identifier type of the medical record number. */
  medicalRecordTypeUuid: string;
  issuedOn?: string | null;
  professional?: ProviderSignatureDetails;
  children: ReactNode;
}

const genders = { M: 'male', F: 'female', O: 'other', U: 'unknown' } as const;

/**
 * Printable sheet with the data that the Peruvian health record standard (NTS 139, 13.2 and 14.2)
 * asks of every report: who the patient is, when it was issued and who signs it.
 */
export const ClinicalReport = forwardRef<HTMLDivElement, ClinicalReportProps>(
  ({ title, facilityName, patient, medicalRecordTypeUuid, issuedOn, professional, children }, ref) => {
    const { t } = useTranslation();
    const { person } = patient;
    const identifiers = (patient.identifiers ?? []).filter(({ voided }) => !voided);
    const medicalRecord = identifiers.find(({ identifierType }) => identifierType?.uuid === medicalRecordTypeUuid);
    const documents = identifiers.filter((identifier) => identifier !== medicalRecord);
    const identityDocument = documents.find(({ preferred }) => preferred) ?? documents[0];
    const gender = genders[person?.gender as keyof typeof genders];

    return (
      <div className={styles.report} ref={ref}>
        <header>
          {facilityName ? <p>{facilityName}</p> : null}
          <h2>{title}</h2>
        </header>
        <ReportDetails
          items={[
            { term: t('patient', 'Patient'), value: person?.display ?? patient.display },
            { term: t('medicalRecordNumber', 'Medical record no.'), value: medicalRecord?.identifier },
            ...(identityDocument
              ? [{ term: identityDocument.identifierType?.display ?? '', value: identityDocument.identifier }]
              : []),
            { term: t('age', 'Age'), value: person?.birthdate ? age(person.birthdate) : null },
            { term: t('sex', 'Sex'), value: gender ? getCoreTranslation(gender) : person?.gender },
            { term: t('issuedOn', 'Issued on'), value: formatReportDate(issuedOn) },
          ]}
        />
        {children}
        <footer>
          {professional?.professionalRegistration ? (
            <>
              <strong>{professional.name}</strong>
              <span>
                {t('professionalRegistration', 'Registration no.')} {professional.professionalRegistration}
              </span>
              <span>{t('signatureAndSeal', 'Signature and seal')}</span>
            </>
          ) : (
            <span>{t('signatureSealAndRegistration', 'Name, signature, seal and registration no.')}</span>
          )}
        </footer>
      </div>
    );
  },
);

interface ReportDetailsProps {
  items: Array<{ term: string; value: ReactNode }>;
}

/** Short data of a report, side by side. A missing one shows a dash. */
export const ReportDetails: React.FC<ReportDetailsProps> = ({ items }) => (
  <dl className={styles.details}>
    {items.map(({ term, value }) => (
      <div key={term}>
        <dt>{term}</dt>
        <dd>{value || '—'}</dd>
      </div>
    ))}
  </dl>
);

/** Date and time of a report. Paper has no "today". */
export function formatReportDate(date?: string | null): string {
  return date ? formatDate(parseDate(date), { time: true, noToday: true }) : '';
}
