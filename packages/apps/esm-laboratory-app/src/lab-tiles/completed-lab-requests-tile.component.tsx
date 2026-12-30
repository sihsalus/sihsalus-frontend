import { useTranslation } from 'react-i18next';
import LabSummaryTile from '../components/summary-tile/lab-summary-tile.component';
import { useLabOrdersCount } from '../laboratory.resource';

const CompletedLabRequestsTile = () => {
  const { t } = useTranslation();
  const count = useLabOrdersCount({ status: 'COMPLETED', excludeCanceled: false });

  return <LabSummaryTile label={t('completed', 'Completed')} value={count} headerLabel={t('results', 'Results')} />;
};

export default CompletedLabRequestsTile;
