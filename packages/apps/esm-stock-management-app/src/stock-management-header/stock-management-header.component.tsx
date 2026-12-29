import { PageHeader, PageHeaderContent, StockManagementPictogram } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

export const StockManagementHeader: React.FC = () => {
  const { t } = useTranslation();

  return (
    <PageHeader data-testid="stock-management-header">
      <PageHeaderContent illustration={<StockManagementPictogram />} title={t('stockManagement', 'Stock management')} />
    </PageHeader>
  );
};
