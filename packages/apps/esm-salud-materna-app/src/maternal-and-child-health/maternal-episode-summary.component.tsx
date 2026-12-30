import { SkeletonText } from '@carbon/react';
import { formatDate, parseDate, useConfig } from '@openmrs/esm-framework';
import { ErrorState } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../config-schema';
import { useCurrentPregnancy } from '../hooks/useCurrentPregnancy';
import { useDelivery } from '../hooks/useDelivery';
import { usePrenatalMeasurements } from '../hooks/usePrenatalMeasurements';
import { getExpectedDueDate, getGestationalAge, getRecordedDay } from '../utils/pregnancy-dates';
import { getObservationValue } from '../utils/pregnancy-episode-utils';
import styles from './maternal-program.scss';

const showDay = (day: string) => formatDate(parseDate(day), { noToday: true, time: false });

/** Dates of the current pregnancy. The only thing calculated is time, and it is said when it is. */
const MaternalEpisodeSummary: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { pregnancyEpisode: concepts } = useConfig<ConfigObject>();
  const pregnancy = useCurrentPregnancy(patientUuid);
  const delivery = useDelivery(patientUuid);
  const measurements = usePrenatalMeasurements(patientUuid);
  const error = pregnancy.error ?? delivery.error ?? measurements.error;

  if (error) return <ErrorState headerTitle={t('currentPregnancy', 'Embarazo Actual')} error={error} />;
  if (pregnancy.isLoading || delivery.isLoading || measurements.isLoading) {
    return (
      <div role="status" aria-label={t('loadingData', 'Loading records')}>
        <SkeletonText lineCount={3} paragraph />
      </div>
    );
  }

  const record = pregnancy.currentPregnancyEncounter;
  const read = (conceptUuid: string) => getObservationValue(record?.obs, conceptUuid);
  const lastMenstrualPeriod = getRecordedDay(read(concepts.lastMenstrualPeriodConceptUuid));
  const doubt = read(concepts.lastMenstrualPeriodDoubtConceptUuid) as { uuid?: string } | null | undefined;
  const isInDoubt = Boolean(doubt?.uuid) && doubt?.uuid === concepts.yesConceptUuid;
  const recordedDueDate = getRecordedDay(read(concepts.dueDateConceptUuid));
  const dueDate = recordedDueDate ?? getExpectedDueDate(lastMenstrualPeriod);
  const age = delivery.deliveryDate ? undefined : getGestationalAge(lastMenstrualPeriod, new Date());
  const latestMeasurement = measurements.data[0];
  const notRecorded = t('notRecorded', 'Not recorded');

  const facts = [
    {
      id: 'lastMenstrualPeriod',
      name: t('lastMenstrualPeriod', 'Last menstrual period'),
      value: lastMenstrualPeriod ? showDay(lastMenstrualPeriod) : notRecorded,
      note: lastMenstrualPeriod && isInDoubt ? t('dateInDoubt', 'Recorded as doubtful') : undefined,
    },
    delivery.deliveryDate
      ? {
          id: 'delivery',
          name: t('endOfPregnancy', 'End of the pregnancy'),
          value: formatDate(parseDate(delivery.deliveryDate), { noToday: true, time: false }),
        }
      : {
          id: 'gestationalAge',
          name: t('gestationalAgeToday', 'Gestational age today'),
          value: age
            ? t('gestationalAgeValue', '{{weeks}} weeks and {{count}} days', { weeks: age.weeks, count: age.days })
            : '—',
          note: age ? t('calculatedFromLastPeriod', 'Calculated from the last menstrual period') : undefined,
        },
    {
      id: 'dueDate',
      name: t('dueDate', 'Probable delivery date'),
      value: dueDate ? showDay(dueDate) : notRecorded,
      note:
        dueDate && !recordedDueDate
          ? t('calculatedFromLastPeriod', 'Calculated from the last menstrual period')
          : undefined,
    },
    {
      id: 'latestMeasurement',
      name: t('maternalLatestMeasurement', 'Latest prenatal measurement'),
      value: latestMeasurement
        ? formatDate(parseDate(latestMeasurement.date), { noToday: true, time: false })
        : notRecorded,
      note: latestMeasurement
        ? t('maternalRecordedWeek', 'Recorded gestational week: {{week}}', { week: latestMeasurement.gestationalWeek })
        : undefined,
    },
  ];

  return (
    <section aria-label={t('currentPregnancy', 'Embarazo Actual')}>
      <h5 className={styles.sectionTitle}>{t('currentPregnancy', 'Embarazo Actual')}</h5>
      {record ? (
        <dl className={styles.facts}>
          {facts.map(({ id, name, note, value }) => (
            <div className={styles.fact} key={id}>
              <dt>{name}</dt>
              <dd>
                <span className={styles.factValue}>{value}</span>
                {note ? <span className={styles.factNote}>{note}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className={styles.help}>{t('noPregnancyRecord', 'No current pregnancy recorded')}</p>
      )}
    </section>
  );
};

export default MaternalEpisodeSummary;
