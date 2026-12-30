import { useTranslation } from 'react-i18next';

import FuaSummaryTile from '../components/summary-tiles/summary-tile.component';
import { useFuaRequests } from '../hooks/useFuaRequests';

const AllFuaRequestsTile = () => {
  const { t } = useTranslation();

  const { fuaOrders, isError, isLoading } = useFuaRequests({ status: null, excludeCanceled: true });

  return (
    <FuaSummaryTile
      label={t('fuasRequested', 'FUAs Solicitados')}
      isLoading={isLoading}
      value={isError ? null : fuaOrders.length}
    />
  );
};

export default AllFuaRequestsTile;
