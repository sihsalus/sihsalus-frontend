import { Purchase, Receipt, Store } from '@carbon/react/icons';
import { defineConfigSchema, getAsyncLifecycle, getSyncLifecycle } from '@openmrs/esm-framework';
import { createDashboardLink } from '@openmrs/esm-patient-common-lib';
import BillHistory from './bill-history/bill-history.component';
import EditBillLineItemModal from './bill-item-actions/edit-bill-item.modal';
import { createBillableServicesLeftPanelLink } from './billable-services/billable-services-left-panel-link.component';
import appMenu from './billable-services/billable-services-menu-item/item.component';
import BillableServicesCardLink from './billable-services-admin-card-link.component';
import { configSchema } from './config-schema';
import { dashboardMeta } from './dashboard.meta';
import VisitAttributeTags from './invoice/payments/visit-tags/visit-attribute.component';
import { createLeftPanelLink } from './left-panel-link.component';
import RequirePaymentModal from './modal/require-payment.modal';
import RootComponent from './root.component';

const moduleName = '@sihsalus/esm-billing-app';

const options = {
  featureName: 'billing',
  moduleName,
};

export const importTranslation = require.context('../translations', false, /.json$/, 'lazy');

export const billingDashboardLink = getSyncLifecycle(
  // t('billing', 'Billing')
  createLeftPanelLink({
    name: 'billing',
    title: 'billing',
  }),
  options,
);

export function startupApp() {
  defineConfigSchema(moduleName, configSchema);
}

// t('billingHistory', 'Billing History')
export const billingSummaryDashboardLink = getSyncLifecycle(
  createDashboardLink({ ...dashboardMeta, moduleName }),
  options,
);

// t('billableServices', 'Billable services')
export const billableServicesAppMenuItem = getSyncLifecycle(appMenu, options);

export const billableServicesCardLink = getSyncLifecycle(BillableServicesCardLink, options);

export const billableServicesHome = getAsyncLifecycle(
  () => import('./billable-services/billable-services-home.component'),
  options,
);

export const billingPatientSummary = getSyncLifecycle(BillHistory, options);

export const requirePaymentModal = getSyncLifecycle(RequirePaymentModal, options);

export const editBillLineItemModal = getSyncLifecycle(EditBillLineItemModal, options);

export const root = getSyncLifecycle(RootComponent, options);

export const visitAttributeTags = getSyncLifecycle(VisitAttributeTags, options);

export const billingFormWorkspace = getAsyncLifecycle(() => import('./billing-form/billing-form.workspace'), options);

export const billableServiceFormWorkspace = getAsyncLifecycle(
  () => import('./billable-services/billable-service-form/billable-service-form.workspace'),
  options,
);

export const cashPointFormWorkspace = getAsyncLifecycle(
  () => import('./billable-services/cash-point/cash-point-form.workspace'),
  options,
);

export const paymentMethodFormWorkspace = getAsyncLifecycle(
  () => import('./billable-services/payment-method/payment-method-form.workspace'),
  options,
);

export const removalModal = getAsyncLifecycle(() => import('./removal.modal'), options);

// t('services', 'Services')
export const billableServicesLeftPanelLink = getSyncLifecycle(
  createBillableServicesLeftPanelLink({ icon: Receipt, path: '', title: 'services' }),
  options,
);

// t('cashPoints', 'Cash points')
export const cashPointsLeftPanelLink = getSyncLifecycle(
  createBillableServicesLeftPanelLink({ icon: Store, path: 'cash-point-config', title: 'cashPoints' }),
  options,
);

// t('paymentMethods', 'Payment methods')
export const paymentMethodsLeftPanelLink = getSyncLifecycle(
  createBillableServicesLeftPanelLink({ icon: Purchase, path: 'payment-modes-config', title: 'paymentMethods' }),
  options,
);

export const deleteLineItemConfirmationModal = getAsyncLifecycle(
  () => import('./modal/delete-line-item-confirmation.modal'),
  options,
);
