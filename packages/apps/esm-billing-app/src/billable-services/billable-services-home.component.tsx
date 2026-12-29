import { useLeftNav } from '@openmrs/esm-framework';
import { AppErrorBoundary, modulePrivileges, RequireModulePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import BillingHeader from '../billing-header/billing-header.component';
import BillableServices from './billable-services.component';
import styles from './billable-services.scss';
import CashPoints from './cash-point/cash-points.component';
import PaymentMethods from './payment-method/payment-methods.component';

const BillableServicesContent: React.FC = () => {
  const { t } = useTranslation();
  const basePath = `${globalThis.spaBase}/billable-services`;

  useLeftNav({ name: 'billable-services-left-panel-slot', basePath });

  return (
    <AppErrorBoundary appName="esm-billing-app">
      <BrowserRouter basename={basePath}>
        <main className={styles.container}>
          <BillingHeader title={t('billableServices', 'Billable services')} />
          <Routes>
            <Route path="/" element={<BillableServices />} />
            <Route path="/cash-point-config" element={<CashPoints />} />
            <Route path="/payment-modes-config" element={<PaymentMethods />} />
          </Routes>
        </main>
      </BrowserRouter>
    </AppErrorBoundary>
  );
};

const BillableServiceHome: React.FC = () => (
  <RequireModulePrivilege privilege={modulePrivileges.billableServices}>
    <BillableServicesContent />
  </RequireModulePrivilege>
);

export default BillableServiceHome;
