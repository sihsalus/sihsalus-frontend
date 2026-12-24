import { MetricTile } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useTotalVisits from './total-visits.resource';

const TotalVisitsTile: React.FC = () => {
  const { t } = useTranslation();
  const { count, error, isLoading } = useTotalVisits();

  return <MetricTile label={t('totalVisits', 'Total Visits Today')} value={isLoading || error ? undefined : count} />;
};

export default TotalVisitsTile;
