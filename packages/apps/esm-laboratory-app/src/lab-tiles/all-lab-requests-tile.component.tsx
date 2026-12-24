import { useTranslation } from 'react-i18next';
import LabSummaryTile from '../components/summary-tile/lab-summary-tile.component';
import { useLabOrdersCount } from '../laboratory.resource';

const AllLabRequestsTile = () => {
  const { t } = useTranslation();
  const count = useLabOrdersCount({ newOrdersOnly: true });

  return (
    <LabSummaryTile label={t('orders', 'Orders')} value={count} headerLabel={t('testsOrdered', 'Tests ordered')} />
  );
};

export default AllLabRequestsTile;
