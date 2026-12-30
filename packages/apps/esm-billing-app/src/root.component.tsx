import { AppErrorBoundary } from '@sihsalus/esm-rbac';
import React, { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import BillPage from './bill-page/bill-page.component';
import { BillingDashboard } from './billing-dashboard/billing-dashboard.component';
import { firstFilter } from './bills-table/bills-table.component';
import styles from './root.scss';

const RootComponent: React.FC = () => {
  const baseName = globalThis.getOpenmrsSpaBase() + 'home/billing';
  // The search may have the name of a patient, so it is kept here for whoever comes back from a bill, not in the address.
  const [filter, setFilter] = useState(firstFilter);

  return (
    <AppErrorBoundary appName="esm-billing-app">
      <BrowserRouter basename={baseName}>
        <div className={styles.page}>
          <Routes>
            <Route path="/" element={<BillingDashboard filter={filter} onFilterChange={setFilter} />} />
            <Route path="/patient/:patientUuid/:billUuid" element={<BillPage />} />
          </Routes>
        </div>
      </BrowserRouter>
    </AppErrorBoundary>
  );
};

export default RootComponent;
