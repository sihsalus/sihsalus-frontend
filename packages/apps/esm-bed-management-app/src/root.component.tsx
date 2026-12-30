import { useLeftNav } from '@openmrs/esm-framework';
import { AppErrorBoundary, modulePrivileges, RequireModulePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';

import BedAdministrationTable from './bed-administration/bed-administration-table.component';
import BedTagAdministrationTable from './bed-tag/bed-tag-administration-table.component';
import BedTypeAdministrationTable from './bed-type/bed-type-administration-table.component';
import Header from './header/header.component';
import styles from './root.scss';
import Summary from './summary/summary.component';

function getSpaBasePath(): string {
  const value = (globalThis as { spaBase?: unknown }).spaBase;
  return typeof value === 'string' ? value : '';
}

function getOpenmrsSpaBase(): string {
  const value = (globalThis as { getOpenmrsSpaBase?: () => unknown }).getOpenmrsSpaBase?.();
  return typeof value === 'string' ? value : '';
}

/** The beds of a ward used to have an address of their own. */
const WardRedirect: React.FC = () => {
  const { location = '' } = useParams();
  return <Navigate replace to={`/bed-administration?ward=${encodeURIComponent(location)}`} />;
};

const BedManagementContent: React.FC = () => {
  const spaBasePath = getSpaBasePath();
  const bedManagementBasename = `${getOpenmrsSpaBase()}bed-management`;

  useLeftNav({
    name: 'bed-management-left-panel-slot',
    basePath: spaBasePath,
    mode: 'normal',
  });

  return (
    <AppErrorBoundary appName="esm-bed-management-app">
      <BrowserRouter basename={bedManagementBasename}>
        <main className={styles.container}>
          <Header />
          <Routes>
            <Route path="/" element={<Summary />} />
            <Route path="/location/:location" element={<WardRedirect />} />
            <Route path="/bed-administration" element={<BedAdministrationTable />} />
            <Route path="/bed-tags" element={<BedTagAdministrationTable />} />
            <Route path="/bed-types" element={<BedTypeAdministrationTable />} />
          </Routes>
        </main>
      </BrowserRouter>
    </AppErrorBoundary>
  );
};

const Root: React.FC = () => (
  <RequireModulePrivilege privilege={modulePrivileges.bedManagement}>
    <BedManagementContent />
  </RequireModulePrivilege>
);

export default Root;
