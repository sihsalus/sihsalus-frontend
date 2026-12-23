import { DataTableSkeleton } from '@carbon/react';
import { CardHeader, ErrorState } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { useCREDSchedule } from '../../../hooks/useCREDSchedule';
import cardStyles from '../../../ui/summary-card.scss';
import { translateCredControlLabel } from '../../../utils/cred-label-translations';
import type { CREDPhase } from '../../../utils/cred-schedule-rules';

import styles from './cred-matrix.scss';
import CredTile from './cred-tile';

interface CredControlsMatrixProps {
  patientUuid: string;
}

/** The 27 controls of NTS 238, one row for each stage of the norm. */
const CredControlsMatrix: React.FC<CredControlsMatrixProps> = ({ patientUuid }) => {
  const { controls, completedCount, totalCount, overdueControls, isLoading, error } = useCREDSchedule(patientUuid);
  const { t } = useTranslation('@sihsalus/esm-cred-app');

  const headerTitle = t('credControlsCalendar', 'Calendario de controles');
  const stages: Array<{ phase: CREDPhase; label: string }> = [
    { phase: 'neonatal', label: t('credStageNewborn', 'Recién nacido') },
    { phase: 'infant', label: t('credStageInfant', '29 días a 11 meses') },
    { phase: 'toddler', label: t('credStageOneYear', '1 año') },
    { phase: 'preschool', label: t('credStageTwoToFourYears', '2 a 4 años') },
    { phase: 'school', label: t('credStageFiveToElevenYears', '5 a 11 años') },
  ];

  if (error) return <ErrorState error={error} headerTitle={headerTitle} />;

  if (isLoading)
    return (
      <DataTableSkeleton
        size="sm"
        rowCount={5}
        columnCount={2}
        showHeader={false}
        showToolbar={false}
        role="progressbar"
        aria-label={t('loadingData', 'Loading data...')}
      />
    );

  return (
    <section className={cardStyles.widgetCard}>
      <CardHeader title={headerTitle}>
        <p className={styles.progress}>
          <span>
            {t('completedOf', '{{completed}} de {{total}} realizados', {
              completed: completedCount,
              total: totalCount,
            })}
          </span>
          {overdueControls.length > 0 && (
            <span>{t('missedCount', '{{count}} no realizados', { count: overdueControls.length })}</span>
          )}
        </p>
      </CardHeader>
      <div className={styles.stages}>
        {stages.map(({ phase, label }) => (
          <div className={styles.stage} key={phase}>
            <h5 className={styles.stageName}>{label}</h5>
            {/* biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics once the markers are removed. */}
            <ol className={styles.controls} role="list">
              {controls
                .filter((control) => control.phase === phase)
                .map((control) => (
                  <CredTile
                    key={control.controlNumber}
                    label={translateCredControlLabel(t, control.label)}
                    date={control.encounterDate ?? control.appointmentDate ?? control.targetDate}
                    status={control.status}
                  />
                ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
};

export default CredControlsMatrix;
