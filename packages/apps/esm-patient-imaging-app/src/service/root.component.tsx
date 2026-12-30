import { AppErrorBoundary, RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { imagingServicePrivilege } from '../imaging/constants';
import ImagingService from './imaging-service.component';

const Root: React.FC = () => (
  <AppErrorBoundary appName="esm-patient-imaging-app">
    <RequirePrivilege privilege={imagingServicePrivilege}>
      <ImagingService />
    </RequirePrivilege>
  </AppErrorBoundary>
);

export default Root;
