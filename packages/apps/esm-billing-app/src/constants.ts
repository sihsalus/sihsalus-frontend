import { restBaseUrl } from '@openmrs/esm-framework';

export const apiBasePath = `${restBaseUrl}/billing/`;
export const billingPrivilege = 'app:home.facturacion';
export const billingEditPrivilege = 'app:home.facturacion.editar';
/** Whoever fills the chart of a patient may also make their bills. */
export const chartBillingEditPrivilege = 'app:hoja.clinica.facturacion.editar';
