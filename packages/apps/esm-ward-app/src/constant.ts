export const moduleName = '@sihsalus/esm-ward-app';
export const wardPrivilege = 'app:home.hospitalizacion';
export const wardEditPrivilege = 'app:home.hospitalizacion.editar';
export const patientChartPrivilege = 'app:hoja.clinica';

/** Names of people and places are drawn as text: there is nothing to escape in them. */
export const asWritten = { interpolation: { escapeValue: false } } as const;
