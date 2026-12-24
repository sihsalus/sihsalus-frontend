/**
 * The emergency service as a page of its own, at `/emergency`. The home page shows the same dashboard,
 * but there it already has the place for the forms.
 */

import { WorkspaceContainer } from '@openmrs/esm-framework';
import { AppErrorBoundary, RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { emergencyPrivilege } from './constants';
import EmergencyDashboard from './emergency-dashboard/emergency-dashboard.component';

const Root: React.FC = () => {
  const basename = globalThis.getOpenmrsSpaBase() + 'emergency';

  return (
    <AppErrorBoundary appName="esm-emergency-app">
      <BrowserRouter basename={basename}>
        <main>
          <Routes>
            <Route
              path="/"
              element={
                // `routes.json` does not restrict pages, only extensions, modals and workspaces.
                <RequirePrivilege privilege={emergencyPrivilege}>
                  <EmergencyDashboard />
                  <WorkspaceContainer contextKey="emergency" overlay />
                </RequirePrivilege>
              }
            />
          </Routes>
        </main>
      </BrowserRouter>
    </AppErrorBoundary>
  );
};

export default Root;
