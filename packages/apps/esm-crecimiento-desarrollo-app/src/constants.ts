export const appName = 'esm-crecimiento-desarrollo-app';

// Privilege names are defined by sihsalus-content; renaming one here hides the screens from every
// role until that repository defines and assigns the new name.
export const growthDevelopmentPrivilege = 'app:hoja.clinica.cred.cursoVida';
export const growthDevelopmentEditPrivilege = 'app:hoja.clinica.cred.cursoVida.editar';
export const growthDevelopmentWritePrivileges = [growthDevelopmentPrivilege, growthDevelopmentEditPrivilege];

export const neonatalCarePrivilege = 'app:hoja.clinica.cred.neonatal';
export const neonatalCareEditPrivilege = 'app:hoja.clinica.cred.neonatal.editar';
export const neonatalCareWritePrivileges = [neonatalCarePrivilege, neonatalCareEditPrivilege];

export const immunizationPrivilege = 'app:hoja.clinica.inmunizaciones';
export const immunizationEditPrivilege = 'app:hoja.clinica.inmunizaciones.editar';
export const immunizationWritePrivileges = [immunizationPrivilege, immunizationEditPrivilege];

export const neonatalFluidBalanceSlot = 'neonatal-fluid-balance-slot';
