import { launchWorkspace2 } from '@openmrs/esm-framework';
import { ListPage, RowNote, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useCashPoints } from '../billable-service.resource';
import { AddButton, EditableName } from '../edit-access.component';
import { type CashPointFormProps } from './cash-point-form.workspace';

const openCashPointForm = (props: CashPointFormProps) => launchWorkspace2('cash-point-form', props);

const CashPoints: React.FC = () => {
  const { t } = useTranslation();
  const { data: cashPoints, error, isLoading, refresh } = useCashPoints();
  const pages = useLocalPages(cashPoints, '');

  return (
    <ListPage
      {...pages}
      actions={<AddButton onClick={() => openCashPointForm({})}>{t('addCashPoint', 'Add cash point')}</AddButton>}
      columns={[
        {
          header: t('cashPoint', 'Cash point'),
          key: 'cashPoint',
          render: ({ description, name, uuid }) => (
            <>
              <EditableName onClick={() => openCashPointForm({ cashPointUuid: uuid })}>{name}</EditableName>
              {description ? <RowNote>{description}</RowNote> : null}
            </>
          ),
        },
        { header: t('location', 'Location'), key: 'location', render: ({ location }) => location?.display },
      ]}
      description={t('cashPointsDescription', 'Where patients pay. Each bill belongs to one of them.')}
      emptyText={t('noCashPoints', 'No cash points have been added yet.')}
      error={error}
      isLoading={isLoading}
      onRefresh={refresh}
      title={t('cashPoints', 'Cash points')}
    />
  );
};

export default CashPoints;
