import { MetricTile } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useActiveVisits from './active-visits.resource';

const ActiveVisitsTile: React.FC = () => {
  const { t } = useTranslation();
  const { count, error, isLoading } = useActiveVisits();

  return <MetricTile label={t('activeVisits', 'Active Visits')} value={isLoading || error ? undefined : count} />;
};

export default ActiveVisitsTile;
