import { useConfig } from '@openmrs/esm-framework';
import { type WardConfigObject } from '../config-schema';
import useWardLocation from './useWardLocation';

/**
 * How a visit is started from the panels of the admissions: as a hospitalization, in the service that the ward belongs
 * to. The visit of a minor also needs to know who comes with them, and the panels that ask for it can only be opened
 * when they belong to the same window.
 */
export function useStartVisitWindowProps() {
  const { hospitalizationVisitTypeUuid } = useConfig<WardConfigObject>();
  const { location } = useWardLocation();
  const service = location?.parentLocation;

  return {
    startVisitWorkspaceName: 'ward-app-start-visit-workspace',
    startVisitWorkspaceProps: {
      companionPersonRegistrationWorkspaceName: 'ward-app-visit-companion-registration-workspace',
      companionPersonSearchWorkspaceName: 'ward-app-visit-companion-search-workspace',
      requiredVisitLocation: service ? { display: service.display, uuid: service.uuid } : undefined,
      requiredVisitTypeUuid: hospitalizationVisitTypeUuid,
    },
  };
}
