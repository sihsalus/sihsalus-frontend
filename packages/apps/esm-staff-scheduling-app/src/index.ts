import { Building, Calendar, EventSchedule } from '@carbon/react/icons';
import { getAsyncLifecycle, getSyncLifecycle } from '@openmrs/esm-framework';
import { moduleName } from './constants';
import { createLeftPanelLink } from './left-panel-link.component';
import StaffSchedulingAppMenuItem from './staff-scheduling-app-menu-item.component';

const options = {
  featureName: 'staff-scheduling',
  moduleName,
};

export const importTranslation = require.context('../translations', false, /.json$/, 'lazy');

export const staffSchedulingAppMenuItem = getSyncLifecycle(StaffSchedulingAppMenuItem, options);

export const staffSchedulingPage = getAsyncLifecycle(() => import('./root.component'), options);

// t('monthRoster', 'Rol del mes')
export const rosterLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({ icon: Calendar, path: '', title: 'monthRoster' }),
  options,
);

// t('slots', 'Cupos')
export const slotsLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({ icon: EventSchedule, path: 'slots', title: 'slots' }),
  options,
);

// t('rooms', 'Ambientes')
export const roomsLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({ icon: Building, path: 'rooms', title: 'rooms' }),
  options,
);

export const personShiftsWorkspace = getAsyncLifecycle(
  () => import('./person-shifts/person-shifts.workspace'),
  options,
);

export const shiftFormWorkspace = getAsyncLifecycle(() => import('./shift-form/shift-form.workspace'), options);

export const roomFormWorkspace = getAsyncLifecycle(() => import('./rooms-page/room-form.workspace'), options);

export const publishRosterModal = getAsyncLifecycle(() => import('./roster-page/publish-roster.modal'), options);

export const removalModal = getAsyncLifecycle(() => import('./removal.modal'), options);
