import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, Tag } from '@carbon/react';
import { useConfig, usePatient } from '@openmrs/esm-framework';
import { CardHeader } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ImmunizationConfigObject } from '../config-schema';
import { useImmunizationsConceptSet } from '../hooks/useImmunizationsConceptSet';
import type { ImmunizationGrouped } from '../types';
import type { ImmunizationSequenceDefinition } from '../types/fhir-immunization-domain';
import { buildScheduledDoses, type ScheduledDoseStatus } from './scheduled-doses';
import styles from './immunizations-detailed-summary.scss';

/** The schedule is shown for young children only. */
const MAX_AGE_IN_DAYS = 6 * 365.25;

interface ScheduledDosesProps {
  patientUuid: string;
  definitions: Array<ImmunizationSequenceDefinition>;
  immunizations: Array<ImmunizationGrouped>;
}

const ScheduledDoses: React.FC<ScheduledDosesProps> = ({ patientUuid, definitions, immunizations }) => {
  const { t } = useTranslation();
  const config = useConfig<ImmunizationConfigObject>();
  const { patient } = usePatient(patientUuid);
  const { immunizationsConceptSet } = useImmunizationsConceptSet(config);

  if (!patient?.birthDate) {
    return null;
  }
  const ageInDays = Math.floor((Date.now() - new Date(patient.birthDate).getTime()) / 86_400_000);
  if (ageInDays > MAX_AGE_IN_DAYS) {
    return null;
  }

  const names = new Map(immunizationsConceptSet?.answers?.map(({ uuid, display }) => [uuid, display]) ?? []);
  const doses = buildScheduledDoses(definitions, names, immunizations, ageInDays);
  if (!doses.length) {
    return null;
  }

  const statusTags: Record<ScheduledDoseStatus, { type: 'green' | 'red' | 'gray'; label: string }> = {
    recorded: { type: 'green', label: t('doseRecorded', 'Recorded') },
    notRecorded: { type: 'red', label: t('doseNotRecorded', 'Not recorded') },
    upcoming: { type: 'gray', label: t('doseUpcoming', 'Upcoming') },
  };
  const title = t('scheduleByAge', 'Schedule by age');

  return (
    <div className={styles.widgetCard}>
      <CardHeader title={title}>
        <span />
      </CardHeader>
      <TableContainer>
        <Table aria-label={title} size="sm" useZebraStyles>
          <TableHead>
            <TableRow>
              <TableHeader>{t('recommendedAge', 'Recommended age')}</TableHeader>
              <TableHeader>{t('vaccine', 'Vaccine')}</TableHeader>
              <TableHeader>{t('dose', 'Dose')}</TableHeader>
              <TableHeader>{t('status', 'Status')}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {doses.map((dose) => (
              <TableRow key={dose.key}>
                <TableCell>
                  {dose.ageInMonths
                    ? t('ageInMonthsValue', '{{months}} months', { months: dose.ageInMonths })
                    : dose.ageInDays < 2
                      ? t('atBirth', 'At birth')
                      : t('ageInDaysValue', '{{days}} days', { days: Math.round(dose.ageInDays) })}
                </TableCell>
                <TableCell>{dose.vaccineName}</TableCell>
                <TableCell>{t(dose.doseLabel, dose.doseLabel)}</TableCell>
                <TableCell>
                  <Tag type={statusTags[dose.status].type}>{statusTags[dose.status].label}</Tag>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
};

export default ScheduledDoses;
