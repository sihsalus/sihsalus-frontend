import { SkeletonText } from '@carbon/react';
import { useAppContext, useFeatureFlag } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { WardMetricType, type WardViewContext } from '../types';
import { getWardMetricNameTranslation, getWardMetrics } from '../ward-view/ward-view.resource';
import styles from './ward-metrics.scss';

interface WardMetricsProps {
  metrics?: WardMetricType[];
}

const bedMetrics = [WardMetricType.FREE_BEDS, WardMetricType.TOTAL_BEDS];
// They are only counted where there is somebody to count.
const optionalMetrics = [WardMetricType.FEMALES_OF_REPRODUCTIVE_AGE, WardMetricType.NEWBORNS];

const WardMetrics: React.FC<WardMetricsProps> = ({
  metrics = [WardMetricType.PATIENTS, WardMetricType.FREE_BEDS, WardMetricType.TOTAL_BEDS, WardMetricType.PENDING_OUT],
}) => {
  const { t } = useTranslation();
  const isBedManagementModuleInstalled = useFeatureFlag('bedmanagement-module');
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};

  if (!wardPatientGroupDetails) {
    return null;
  }

  const { areBedsKnown, arePatientsKnown, isLoading } = wardPatientGroupDetails;
  const values = getWardMetrics(wardPatientGroupDetails);
  const metricsInSight = metrics.filter((metric) =>
    bedMetrics.includes(metric) ? isBedManagementModuleInstalled : values[metric] || !optionalMetrics.includes(metric),
  );

  return (
    <dl className={styles.metrics}>
      {metricsInSight.map((metric) => {
        const isKnown = bedMetrics.includes(metric) ? areBedsKnown : arePatientsKnown;

        return (
          <div className={styles.metric} key={metric}>
            <dt>{getWardMetricNameTranslation(metric, t)}</dt>
            <dd>{isLoading ? <SkeletonText width="2rem" /> : isKnown ? values[metric] : '–'}</dd>
          </div>
        );
      })}
    </dl>
  );
};

export default WardMetrics;
