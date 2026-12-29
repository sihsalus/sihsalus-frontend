import { useTranslation } from 'react-i18next';

import FuaSummaryTile from '../components/summary-tiles/summary-tile.component';
import useFuaFormats from '../hooks/useFuaFormats';

const CompletedFuaRequestsTile = () => {
  const { t } = useTranslation();
  const { fuaFormats, isError, isLoading } = useFuaFormats();

  return (
    <FuaSummaryTile
      label={t('completedHeader', 'Lista de Formatos FUA')}
      isLoading={isLoading}
      value={isError ? null : fuaFormats.length}
    />
  );
};

export default CompletedFuaRequestsTile;
