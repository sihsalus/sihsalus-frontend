import { useTranslation } from 'react-i18next';

import FuaSummaryTile from '../components/summary-tiles/summary-tile.component';
import { useFuaRequests } from '../hooks/useFuaRequests';

const EnviadoFuaRequestsTile = () => {
  const { t } = useTranslation();
  const { fuaOrders, isError, isLoading } = useFuaRequests({ status: 'ENVIADO' });

  return (
    <FuaSummaryTile
      label={t('sentHeader', 'Enviados a SETI-SIS')}
      isLoading={isLoading}
      value={isError ? null : fuaOrders.length}
    />
  );
};

export default EnviadoFuaRequestsTile;
