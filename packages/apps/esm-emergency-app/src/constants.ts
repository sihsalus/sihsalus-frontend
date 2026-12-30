/**
 * Non-configurable constants for the Emergency module.
 *
 * All configurable values (UUIDs, priorities, encounter types, etc.) live in
 * config-schema.ts and are accessed via the useConfig() hook.
 *
 * This file only contains truly static values that must NOT change per deployment.
 */

/** OpenMRS module identifier — must match the `name` field in package.json */
export const moduleName = '@sihsalus/esm-emergency-app';
export const emergencyPrivilege = 'app:home.emergencia';
export const emergencyEditPrivilege = 'app:home.emergencia.editar';
/** The one of the shared vitals form. */
export const vitalsEditPrivilege = 'app:hoja.clinica.signosVitales.editar';
/** The one the server asks for to make the label of a patient. */
export const patientIdentityPrintPrivilege = 'App: Can generate a Patient Identity Sticker';

/** Short name used as default featureName in getAsyncLifecycle options */
export const emergency = 'emergency';

/** OpenMRS REST API date format (ISO 8601 with timezone offset) */
export const omrsDateFormat = 'YYYY-MM-DDTHH:mm:ss.SSSZZ';

/** Modal identifiers — used in showModal() and index.ts registration */
export const MODALS = {
  SERVE_PATIENT: 'emergency-serve-patient-modal',
  ASSIGN_PRIORITY: 'emergency-assign-priority-modal',
  CLOSE_OTHER_VISIT: 'emergency-close-other-visit-modal',
  REMOVE_QUEUE_ENTRIES: 'emergency-remove-queue-entries-modal',
  /** The shared one of esm-patient-label-printing-app. */
  PRINT_PATIENT_IDENTITY: 'print-patient-identity-modal',
} as const;

/** Workspace identifiers — the names of routes.json, for launchWorkspace() and launchWorkspace2() */
export const WORKSPACES = {
  EMERGENCY_WORKFLOW: 'emergency-workflow-workspace',
  /** Triage vitals are captured with the shared vitals workspace (esm-patient-vitals-app, workspaces2) */
  TRIAGE_VITALS_FORM: 'patient-vitals-biometrics-form-workspace',
  ATTENTION_FORM: 'attention-form-workspace',
  /** The same shared vitals form, on top of the attention form: what is being written stays there. */
  ATTENTION_VITALS_FORM: 'emergency-attention-vitals-workspace',
} as const;
