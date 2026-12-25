import {
  Button,
  ContentSwitcher,
  Switch,
  Table,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  type TagProps,
} from '@carbon/react';
import { AddIcon, isDesktop, parseDate, useConfig, useLayoutType, usePatient } from '@openmrs/esm-framework';
import { CardHeader } from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import React, { type ComponentProps, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImmunizationConfigObject } from '../config-schema';
import { useImmunizationsConceptSet } from '../hooks/useImmunizationsConceptSet';
import type { ImmunizationGrouped } from '../types';
import type { ImmunizationSequenceDefinition } from '../types/fhir-immunization-domain';
import {
  buildScheduledDoses,
  childScheduleEndInMonths,
  getDateAtAge,
  getPendingAges,
  groupByAge,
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
  const controlSize = isDesktop(useLayoutType()) ? 'sm' : 'md';
  const [showsEveryDose, setShowsEveryDose] = useState(false);

  const birthDate = patient?.birthDate;
  if (!birthDate || patient.deceasedBoolean || patient.deceasedDateTime) {
    return null;
  }
  if (!dayjs().isBefore(getDateAtAge(birthDate, childScheduleEndInMonths))) {
    return null;
  }

  const vaccineNames = new Map(immunizationsConceptSet?.answers?.map(({ uuid, display }) => [uuid, display]));
  const ages = groupByAge(buildScheduledDoses(definitions, vaccineNames, immunizations, birthDate));
  if (!ages.length) {
    return null;
  }

  const shownAges = showsEveryDose ? ages : getPendingAges(ages);
  const statusLabels: Record<ScheduledDoseStatus, string> = {
    recorded: t('doseRecorded', 'Recorded'),
    notRecorded: t('doseNotRecorded', 'Not recorded'),
    upcoming: t('doseUpcoming', 'Upcoming'),
    outOfAge: t('doseOutOfAge', 'Past age limit'),
    conditional: t('doseConditional', 'If indicated'),
  };
  const getDetail = ({ administeredOn, lastDay }: ScheduledDose) => {
    if (administeredOn) {
      return formatDay(parseDate(administeredOn));
    }
    return lastDay ? t('doseUntil', 'until {{date}}', { date: formatDay(lastDay) }) : null;
  };
  const title = t('scheduleByAge', 'Schedule by age');

  return (
    <div className={styles.widgetCard}>
      <div className={styles.header}>
        <CardHeader title={title}>{null}</CardHeader>
        <ContentSwitcher
          aria-label={title}
          className={styles.switcher}
          onChange={({ name }) => setShowsEveryDose(name === 'all')}
          selectedIndex={showsEveryDose ? 1 : 0}
          size={controlSize}
        >
          <Switch name="pending" text={t('dosesToRecord', 'To record')} />
          <Switch name="all" text={t('allScheduledDoses', 'All')} />
        </ContentSwitcher>
      </div>
      {shownAges.length ? (
        <TableContainer>
          <Table aria-label={title} size={controlSize}>
            <TableHead>
              <TableRow>
                <TableHeader>{t('vaccineAndDose', 'Vaccine and dose')}</TableHeader>
                <TableHeader>{t('status', 'Status')}</TableHeader>
              </TableRow>
            </TableHead>
            {shownAges.map((age) => (
              <tbody key={age.key}>
                <TableRow className={styles.age}>
                  <th colSpan={2} scope="rowgroup">
                    {age.ageInYears ? t('ageInYears', '{{count}} years', { count: age.ageInYears }) : age.ageLabel}{' '}
                    <span className={styles.detail}>· {formatDay(age.start)}</span>
                  </th>
                </TableRow>
                {age.doses.map((dose) => {
                  const detail = getDetail(dose);
                  return (
                    <TableRow key={dose.key}>
                      <TableCell>
                        <div className={styles.dose}>
                          <span>{dose.vaccineName}</span>
                          <span className={styles.detail}>
                            {t(dose.doseLabel, dose.doseLabel)}
                            {dose.condition ? ` · ${dose.condition}` : null}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className={styles.status}>
                          <div className={styles.tagAndDate}>
                            <span className={styles.tag}>
                              <Tag size="sm" type={tagTypes[dose.status]}>
                                {statusLabels[dose.status]}
                              </Tag>
                            </span>
                            {detail ? <span className={styles.detail}>{detail}</span> : null}
                          </div>
                          {onRecordDose && dose.isDue ? (
                            <Button
                              aria-label={t('recordScheduledDose', 'Record {{vaccine}}: {{dose}}', {
                                vaccine: dose.vaccineName,
                                dose: dose.doseLabel,
                              })}
                              className={styles.record}
                              kind="ghost"
                              onClick={() => onRecordDose(dose.vaccineUuid, dose.doseNumber)}
                              renderIcon={(props: ComponentProps<typeof AddIcon>) => <AddIcon size={16} {...props} />}
                              size={controlSize}
                            >
                              {t('recordDose', 'Record')}
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </tbody>
            ))}
          </Table>
        </TableContainer>
      ) : (
        <p className={styles.empty}>{t('noDosesToRecord', 'There are no doses to record')}</p>
      )}
    </div>
  );
};

export default ScheduledDoses;
