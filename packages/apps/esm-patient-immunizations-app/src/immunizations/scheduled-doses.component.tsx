import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  type TagProps,
} from '@carbon/react';
import { AddIcon, parseDate, useConfig, useLayoutType, usePatient } from '@openmrs/esm-framework';
import { CardHeader } from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import React, { type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImmunizationConfigObject } from '../config-schema';
import { useImmunizationsConceptSet } from '../hooks/useImmunizationsConceptSet';
import type { ImmunizationGrouped } from '../types';
import type { ImmunizationSequenceDefinition } from '../types/fhir-immunization-domain';
import {
  buildScheduledDoses,
  childScheduleEndInMonths,
  getDateAtAge,
  type ScheduledDose,
  type ScheduledDoseStatus,
} from './scheduled-doses';
import styles from './scheduled-doses.scss';
import { formatDay } from './utils';

interface ScheduledDosesProps {
  patientUuid: string;
  definitions: Array<ImmunizationSequenceDefinition>;
  immunizations: Array<ImmunizationGrouped>;
  /** Opens the form for a dose. Absent when the user cannot record vaccines. */
  onRecordDose?: (vaccineUuid: string, doseNumber: number) => void;
}

const tagTypes: Record<ScheduledDoseStatus, TagProps<'div'>['type']> = {
  recorded: 'green',
  notRecorded: 'red',
  upcoming: 'blue',
  outOfAge: 'gray',
  conditional: 'cool-gray',
};

const ScheduledDoses: React.FC<ScheduledDosesProps> = ({ patientUuid, definitions, immunizations, onRecordDose }) => {
  const { t } = useTranslation();
  const config = useConfig<ImmunizationConfigObject>();
  const { patient } = usePatient(patientUuid);
  const { immunizationsConceptSet } = useImmunizationsConceptSet(config);
  const isTablet = useLayoutType() === 'tablet';

  const birthDate = patient?.birthDate;
  if (!birthDate || patient.deceasedBoolean || patient.deceasedDateTime) {
    return null;
  }
  if (!dayjs().isBefore(getDateAtAge(birthDate, childScheduleEndInMonths))) {
    return null;
  }

  const vaccineNames = new Map(immunizationsConceptSet?.answers?.map(({ uuid, display }) => [uuid, display]));
  const doses = buildScheduledDoses(definitions, vaccineNames, immunizations, birthDate);
  if (!doses.length) {
    return null;
  }

  const statusLabels: Record<ScheduledDoseStatus, string> = {
    recorded: t('doseRecorded', 'Recorded'),
    notRecorded: t('doseNotRecorded', 'Not recorded'),
    upcoming: t('doseUpcoming', 'Upcoming'),
    outOfAge: t('doseOutOfAge', 'Past age limit'),
    conditional: t('doseConditional', 'If indicated'),
  };
  const getDetail = ({ administeredOn, condition, lastDay, start, status }: ScheduledDose) => {
    if (administeredOn) {
      return formatDay(parseDate(administeredOn));
    }
    if (status === 'upcoming') {
      return formatDay(start);
    }
    return lastDay ? t('doseUntil', 'until {{date}}', { date: formatDay(lastDay) }) : condition;
  };
  const title = t('scheduleByAge', 'Schedule by age');

  return (
    <div className={styles.widgetCard}>
      <CardHeader title={title}>
        <span />
      </CardHeader>
      <TableContainer>
        <Table aria-label={title} size={isTablet ? 'md' : 'sm'} useZebraStyles>
          <TableHead>
            <TableRow>
              <TableHeader>{t('recommendedAge', 'Recommended age')}</TableHeader>
              <TableHeader>{t('vaccine', 'Vaccine')}</TableHeader>
              <TableHeader>{t('dose', 'Dose')}</TableHeader>
              <TableHeader>{t('status', 'Status')}</TableHeader>
              {onRecordDose ? <TableHeader aria-label={t('actions', 'Actions')} /> : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {doses.map((dose) => (
              <TableRow key={dose.key}>
                <TableCell>
                  {dose.ageInYears
                    ? t('ageInYears', '{{count}} years', { count: dose.ageInYears })
                    : (dose.ageLabel ?? formatDay(dose.start))}
                </TableCell>
                <TableCell>{dose.vaccineName}</TableCell>
                <TableCell>{t(dose.doseLabel, dose.doseLabel)}</TableCell>
                <TableCell>
                  <Tag size="sm" type={tagTypes[dose.status]}>
                    {statusLabels[dose.status]}
                  </Tag>
                  <span className={styles.detail}>{getDetail(dose)}</span>
                </TableCell>
                {onRecordDose ? (
                  <TableCell className={styles.action}>
                    {dose.status === 'notRecorded' || dose.status === 'conditional' ? (
                      <Button
                        hasIconOnly
                        iconDescription={t('recordScheduledDose', 'Record {{vaccine}}: {{dose}}', {
                          vaccine: dose.vaccineName,
                          dose: dose.doseLabel,
                        })}
                        kind="ghost"
                        onClick={() => onRecordDose(dose.vaccineUuid, dose.doseNumber)}
                        renderIcon={(props: ComponentProps<typeof AddIcon>) => <AddIcon size={16} {...props} />}
                        size="sm"
                        tooltipPosition="left"
                      />
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
};

export default ScheduledDoses;
