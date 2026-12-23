import { useTranslation } from 'react-i18next';
import LabSummaryTile from '../components/summary-tile/lab-summary-tile.component';
import { useLabOrdersCount } from '../laboratory.resource';

const PendingReviewLabRequestsTile = () => {
  const { t } = useTranslation();
  const count = useLabOrdersCount({
    status: 'DRAFT',
    excludeCanceled: false,
  });

  return (
    <LabSummaryTile
      label={t('pendingReview', 'Pending Review')}
      value={count}
      headerLabel={t('awaitingApproval', 'Awaiting Approval')}
    />
  );
};

export default PendingReviewLabRequestsTile;
