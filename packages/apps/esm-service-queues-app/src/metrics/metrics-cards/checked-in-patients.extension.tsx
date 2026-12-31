import { InlineNotification } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { useActiveVisits } from '../metrics.resource';
import { MetricsCard, MetricsCardBody, MetricsCardHeader, MetricsCardItem } from './metrics-card.component';

export default function CheckedInPatientsExtension() {
  const { t } = useTranslation();
  const { isLoading, error, activeVisitsCount } = useActiveVisits();

  return (
    <MetricsCard>
      <MetricsCardHeader title={t('checkedInPatientsToday', 'Checked in patients today')} />
      <MetricsCardBody>
        <MetricsCardItem
          label={t('patients', 'Patients')}
          value={isLoading || error ? '--' : (activeVisitsCount ?? '--')}
        />
      </MetricsCardBody>
      {error && (
        <InlineNotification
          kind="error"
          hideCloseButton
          title={t('queueMetricsUnavailable', 'Queue metrics could not be loaded')}
        />
      )}
    </MetricsCard>
  );
}
