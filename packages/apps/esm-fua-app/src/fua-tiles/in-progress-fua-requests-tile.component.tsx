import { useTranslation } from 'react-i18next';

import FuaSummaryTile from '../components/summary-tiles/summary-tile.component';
import { useVisits } from '../hooks/useVisit';

const InProgressFuaRequestsTile = () => {
  const { t } = useTranslation();
  const { visits, isError, isLoading } = useVisits();

  return (
    <FuaSummaryTile
      label={t('inProcessHeader', 'Visitas')}
      isLoading={isLoading}
      value={isError ? null : visits.length}
    />
  );
};

export default InProgressFuaRequestsTile;
