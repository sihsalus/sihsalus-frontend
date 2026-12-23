import { MetricTile } from '@openmrs/esm-patient-common-lib';
import { useTranslation } from 'react-i18next';

import { useQueueEntriesMetrics } from '../hooks/useQueueEntries';

const PatientsInQueueTile = () => {
  const { t } = useTranslation();
  const { count, error, isLoading } = useQueueEntriesMetrics({ isEnded: false });
  const spaBase = (globalThis.spaBase ?? globalThis.getOpenmrsSpaBase()).replace(/\/$/, '');

  return (
    <MetricTile
      href={`${spaBase}/home/service-queues`}
      label={t('patientsInQueue', 'Pacientes en cola')}
      value={isLoading || error ? undefined : count}
    />
  );
};

export default PatientsInQueueTile;
