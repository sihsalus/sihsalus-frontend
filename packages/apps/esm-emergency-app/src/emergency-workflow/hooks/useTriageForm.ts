import { launchWorkspace2, useConfig } from '@openmrs/esm-framework';
import { useCallback } from 'react';
import { type Config } from '../../config-schema';
import { MODALS, WORKSPACES } from '../../constants';
import { type EmergencyQueueEntry, useMutateEmergencyQueueEntries } from '../../resources/emergency.resource';
import { showQueueEntryModal } from '../../utils/queue-entry-modal';

/** Opens the vital signs form for triage. Once they are saved, it asks for the priority. */
export function useTriageForm(queueEntry: EmergencyQueueEntry) {
  const { emergencyLocationUuid, emergencyVisitTypeUuid, triageEncounter } = useConfig<Config>();
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();

  return useCallback(
    () =>
      launchWorkspace2(
        WORKSPACES.TRIAGE_VITALS_FORM,
        {
          encounterTypeUuid: triageEncounter.encounterTypeUuid,
          expectedVisitTypeUuid: emergencyVisitTypeUuid,
          locationUuid: emergencyLocationUuid,
          onVitalsSaved: () => {
            void mutateEmergencyQueueEntries();
            showQueueEntryModal(MODALS.ASSIGN_PRIORITY, queueEntry);
          },
          profile: 'emergency-triage',
        },
        null,
        { patientUuid: queueEntry.patient.uuid },
      ),
    [
      emergencyLocationUuid,
      emergencyVisitTypeUuid,
      mutateEmergencyQueueEntries,
      queueEntry,
      triageEncounter.encounterTypeUuid,
    ],
  );
}
