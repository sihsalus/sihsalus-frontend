export const moduleName = '@sihsalus/esm-ward-app';
export const wardPrivilege = 'app:home.hospitalizacion';
export const wardEditPrivilege = 'app:home.hospitalizacion.editar';
export const patientChartPrivilege = 'app:hoja.clinica';

/**
 * How a visit is started from the panels of the admissions. The visit of a minor needs to know who comes with them, and
 * the panels that ask for it can only be opened when they belong to the same window.
 */
export const startVisitWindowProps = {
  startVisitWorkspaceName: 'ward-app-start-visit-workspace',
  startVisitWorkspaceProps: {
    companionPersonRegistrationWorkspaceName: 'ward-app-visit-companion-registration-workspace',
    companionPersonSearchWorkspaceName: 'ward-app-visit-companion-search-workspace',
  },
};

/** Names of people and places are drawn as text: there is nothing to escape in them. */
export const asWritten = { interpolation: { escapeValue: false } } as const;
