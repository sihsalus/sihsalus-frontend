import { PageHeader, PageHeaderContent, PaymentsDeskPictogram } from '@openmrs/esm-framework';
import React from 'react';

interface BillingHeaderProps {
  title: string;
}

const BillingHeader: React.FC<BillingHeaderProps> = ({ title }) => (
  <PageHeader data-testid="billing-header">
    <PageHeaderContent title={title} illustration={<PaymentsDeskPictogram />} />
  </PageHeader>
);

export default BillingHeader;
