import { getAsyncLifecycle, getSyncLifecycle } from '@openmrs/esm-framework';

import { bedManagementSidebarIcons, createLeftPanelLink } from './left-panel-link.component';

const moduleName = '@sihsalus/esm-bed-management-app';

const options = {
  featureName: 'bed-management',
  moduleName,
};

export const importTranslation = require.context('../translations', false, /.json$/, 'lazy');

export const root = getAsyncLifecycle(() => import('./root.component'), options);

export const adminCardLink = getAsyncLifecycle(() => import('./admin-card-link.component'), options);

export const bedManagementAppMenuItem = getAsyncLifecycle(
  () => import('./bed-management-app-menu-item.component'),
  options,
);

// t('summary', 'Summary')
export const summaryLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-management',
    title: 'summary',
    icon: bedManagementSidebarIcons.summary,
  }),
  options,
);

// t('beds', 'Beds')
export const adminLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-administration',
    title: 'beds',
    icon: bedManagementSidebarIcons.beds,
  }),
  options,
);

// t('bedTypes', 'Bed types')
export const bedTypeLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-types',
    title: 'bedTypes',
    icon: bedManagementSidebarIcons.bedTypes,
  }),
  options,
);

// t('bedTags', 'Bed tags')
export const bedTagLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-tags',
    title: 'bedTags',
    icon: bedManagementSidebarIcons.bedTags,
  }),
  options,
);

export const bedFormWorkspace = getAsyncLifecycle(() => import('./bed-administration/bed-form.workspace'), options);

export const bedTypeFormWorkspace = getAsyncLifecycle(() => import('./bed-type/bed-type-form.workspace'), options);

export const bedTagFormWorkspace = getAsyncLifecycle(() => import('./bed-tag/bed-tag-form.workspace'), options);

export const removalModal = getAsyncLifecycle(() => import('./removal/removal.modal'), options);
