import { formatDate, parseDate } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { ObservationInterpretation } from '../common';

import styles from './vitals-header-item.scss';

interface VitalsHeaderItemProps {
  interpretation?: ObservationInterpretation;
  /** Set when the value comes from an earlier record than the one that dates the header. */
  recordedAt?: string;
  unitName: string;
  unitSymbol: React.ReactNode;
  value: string | number;
}

const VitalsHeaderItem: React.FC<VitalsHeaderItemProps> = ({
  interpretation,
  recordedAt,
  value,
  unitName,
  unitSymbol,
}) => {
  const { t } = useTranslation();
  const flaggedCritical = interpretation && interpretation.includes('critically');
  const flaggedAbnormal = interpretation && interpretation !== 'normal';

  const generatedId = useId();

  const labelId = `omrs-patient-chart-label-${unitName}-${generatedId}`;
  const valueId = `omrs-patient-chart-value-${unitName}-${generatedId}`;
  const unitId = `omrs-patient-chart-unit-${unitName}-${generatedId}`;

  const hasValue = value !== '' && value != null;
  const displayValue = hasValue ? value : t('notAvailable', 'Not available');

  return (
    <section className={styles.container}>
      <div
        className={classNames({
          [styles['critical-value']]: flaggedCritical,
          [styles['abnormal-value']]: flaggedAbnormal,
        })}
      >
        <div className={styles['label-container']}>
          <span id={labelId} className={styles.label}>
            {unitName}
          </span>
          {flaggedAbnormal ? (
            <span className={styles[interpretation.replace('_', '-')]} title={t('abnormalValue', 'Abnormal value')} />
          ) : null}
        </div>
        <div className={styles['value-container']}>
          <div className={styles['pad-right']}>
            <span id={valueId} className={styles.value}>
              {displayValue}
            </span>
            <span id={unitId} className={styles.units}>
              {hasValue ? ` ${unitSymbol}` : ''}
            </span>
          </div>
        </div>
        {recordedAt ? (
          <time className={styles['recorded-at']} dateTime={recordedAt}>
            {formatDate(parseDate(recordedAt), { time: true })}
          </time>
        ) : null}
      </div>
    </section>
  );
};

export default VitalsHeaderItem;
