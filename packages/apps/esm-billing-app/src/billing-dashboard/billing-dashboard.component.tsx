import React from 'react';
import { useTranslation } from 'react-i18next';
import { type BillFilter } from '../billing.resource';
import BillingHeader from '../billing-header/billing-header.component';
import BillsTable from '../bills-table/bills-table.component';

interface BillingDashboardProps {
  filter: BillFilter;
  onFilterChange: (filter: BillFilter) => void;
}

export const BillingDashboard: React.FC<BillingDashboardProps> = (props) => {
  const { t } = useTranslation();

  return (
    <>
      <BillingHeader title={t('billing', 'Billing')} />
      <BillsTable {...props} />
    </>
  );
};
