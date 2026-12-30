import { useTranslation } from 'react-i18next';
import LabSummaryTile from '../components/summary-tile/lab-summary-tile.component';
import { useLabOrdersCount } from '../laboratory.resource';

const InProgressLabRequestsTile = () => {
  const { t } = useTranslation();
  const count = useLabOrdersCount({ status: 'IN_PROGRESS' });

  return (
    <LabSummaryTile label={t('inProgress', 'In progress')} value={count} headerLabel={t('worklist', 'Worklist')} />
  );
};

export default InProgressLabRequestsTile;
