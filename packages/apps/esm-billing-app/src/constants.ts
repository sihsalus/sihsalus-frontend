import { restBaseUrl } from '@openmrs/esm-framework';

export const apiBasePath = `${restBaseUrl}/billing/`;
export const billingPrivilege = 'app:home.facturacion';
export const billingEditPrivilege = 'app:home.facturacion.editar';
/** What the server asks for to remove a whole bill. Its module never creates this privilege. */
export const billRemovalPrivilege = 'Delete Cashier Bills';
/** Whoever fills the chart of a patient may also make their bills. */
export const chartBillingEditPrivilege = 'app:hoja.clinica.facturacion.editar';
