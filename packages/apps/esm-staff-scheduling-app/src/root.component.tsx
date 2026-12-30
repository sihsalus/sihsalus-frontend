import { AppointmentsPictogram, PageHeader, PageHeaderContent, useLeftNav } from '@openmrs/esm-framework';
import { AppErrorBoundary, modulePrivileges, RequireModulePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import RoomsPage from './rooms-page/rooms-page.component';
import styles from './root.scss';
import RosterPage from './roster-page/roster-page.component';
import SlotsPage from './slots-page/slots-page.component';

const StaffScheduling: React.FC = () => {
  const { t } = useTranslation();
  const basePath = `${globalThis.spaBase}/staff-scheduling`;

  useLeftNav({ name: 'staff-scheduling-left-panel-slot', basePath });

  return (
    <AppErrorBoundary appName="esm-staff-scheduling-app">
      <BrowserRouter basename={basePath}>
        <main className={styles.container}>
          <PageHeader>
            <PageHeaderContent
              illustration={<AppointmentsPictogram />}
              title={t('staffScheduling', 'Programación de turnos y recursos')}
            />
          </PageHeader>
          <Routes>
            <Route path="/" element={<RosterPage />} />
            <Route path="/slots" element={<SlotsPage />} />
            <Route path="/rooms" element={<RoomsPage />} />
          </Routes>
        </main>
      </BrowserRouter>
    </AppErrorBoundary>
  );
};

const Root: React.FC = () => (
  <RequireModulePrivilege privilege={modulePrivileges.staffScheduling}>
    <StaffScheduling />
  </RequireModulePrivilege>
);

export default Root;
