import { useTranslation } from 'react-i18next';

import FuaSummaryTile from '../components/summary-tiles/summary-tile.component';
import { useFuaEstados, useFuaRequests } from '../hooks/useFuaRequests';
import { findActiveEstado, setiSentStatus } from '../utils/fua-status';

const EnviadoFuaRequestsTile = () => {
  const { t } = useTranslation();
  const { fuaOrders, isError, isLoading, hasLoadedRequests } = useFuaRequests({ status: 'ENVIADO' });
  const catalogue = useFuaEstados();
  const canCount =
    hasLoadedRequests && !isError && !catalogue.isError && findActiveEstado(catalogue.estados, setiSentStatus);

  return (
    <FuaSummaryTile
      label={t('sentHeader', 'Enviados a SETI-SIS')}
      isLoading={isLoading || catalogue.isLoading}
      value={canCount ? fuaOrders.length : null}
    />
  );
};

export default EnviadoFuaRequestsTile;
