import { AppErrorBoundary, modulePrivileges, RequireModulePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';

import DyakuPatientSearch from './dyaku-patients/dyaku-patient-search.component';

const RootComponent: React.FC = () => (
  <AppErrorBoundary appName="esm-dyaku-app">
    <RequireModulePrivilege privilege={modulePrivileges.systemAdministration}>
      <DyakuPatientSearch />
    </RequireModulePrivilege>
  </AppErrorBoundary>
);

export default RootComponent;
