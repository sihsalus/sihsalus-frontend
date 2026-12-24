/**
 * @module index
 *
 * Entrypoint for the Emergency microfrontend (@sihsalus/esm-emergency-app).
 *
 * This module operates in two modes simultaneously:
 * - **Standalone**: the full emergency dashboard, in the home page (`/home/emergency`) and at `/emergency`.
 * - **Integrated**: Extensions inject into `@openmrs/esm-service-queues-app` slots when
 *   the emergency location is selected. These use `useIsEmergencyLocation()` for
 *   conditional rendering.
 *
 * Exports registered via `getAsyncLifecycle()`:
 * - Pages: root
 * - Workspaces: emergencyWorkflow, attentionForm (triage vitals use the shared vitals workspace)
 * - Extensions: dashboard; header, alerts, summary and queue table (integrated)
 * - Modals: serve, assign the priority, close another visit and remove patients from the queue
 */
import { defineConfigSchema, getAsyncLifecycle, getSyncLifecycle } from '@openmrs/esm-framework';
import { configSchema } from './config-schema';
import { createDashboardLink } from './createDashboardLink.component';
import { dashboardMeta } from './dashboard.meta';

const moduleName = '@sihsalus/esm-emergency-app';

const options = {
  featureName: 'emergency',
  moduleName,
};

/**
 * This tells the app shell how to obtain translation files: that they
 * are JSON files in the directory `../translations` (which you should
 * see in the directory structure).
 */
export const importTranslation = require.context('../translations', false, /.json$/, 'lazy');

/**
 * This function performs any setup that should happen at microfrontend
 * load-time (such as defining the config schema) and then returns an
 * object which describes how the React application(s) should be
 * rendered.
 */
export function startupApp() {
  defineConfigSchema(moduleName, configSchema);
}

/**
 * Emergency Root Component
 * Renders the emergency dashboard (internal use only, not registered as extension)
 * Kept for potential internal use or future integration
 */
export const root = getAsyncLifecycle(() => import('./root.component'), options);

export const emergencyDashboard = getAsyncLifecycle(
  () => import('./emergency-dashboard/emergency-dashboard.component'),
  options,
);

export const emergencyDashboardLink = getSyncLifecycle(createDashboardLink(dashboardMeta), {
  featureName: 'emergency-dashboard-link',
  moduleName,
});

/**
 * Emergency Workflow Workspace
 * Integrated workspace for the complete emergency workflow
 */
export const emergencyWorkflowWorkspace = getAsyncLifecycle(
  () => import('./emergency-workflow/emergency-workflow-workspace'),
  options,
);

/**
 * Service Queues Integration Extensions
 *
 * These extensions inject emergency-specific components into service-queues-app
 * when emergency location is selected. They are registered in service-queues slots.
 */
export const emergencyHeaderExtension = getAsyncLifecycle(
  () => import('./extensions/service-queues-integration/emergency-header.extension'),
  {
    featureName: 'emergency-header-extension',
    moduleName,
  },
);

export const emergencyAlertsExtension = getAsyncLifecycle(
  () => import('./extensions/service-queues-integration/emergency-alerts.extension'),
  {
    featureName: 'emergency-alerts-extension',
    moduleName,
  },
);

export const emergencySummaryExtension = getAsyncLifecycle(
  () => import('./extensions/service-queues-integration/emergency-summary.extension'),
  {
    featureName: 'emergency-summary-extension',
    moduleName,
  },
);

export const emergencyQueueTableExtension = getAsyncLifecycle(
  () => import('./extensions/service-queues-integration/emergency-queue-table.extension'),
  {
    featureName: 'emergency-queue-table-extension',
    moduleName,
  },
);

/**
 * Modals
 */
export const servePatientModal = getAsyncLifecycle(() => import('./modals/serve-patient.modal'), options);

export const assignPriorityModal = getAsyncLifecycle(() => import('./modals/assign-priority.modal'), options);

export const closeOtherVisitModal = getAsyncLifecycle(() => import('./modals/close-other-visit.modal'), options);

export const removeQueueEntriesModal = getAsyncLifecycle(() => import('./modals/remove-queue-entries.modal'), options);

/**
 * What a professional writes about a patient of the service: the first note, the evolutions and the exit
 */
export const attentionFormWorkspace = getAsyncLifecycle(() => import('./attention/attention-form.workspace'), options);
