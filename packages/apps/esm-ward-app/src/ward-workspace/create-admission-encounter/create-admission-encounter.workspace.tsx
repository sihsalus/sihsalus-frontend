import { Button } from '@carbon/react';
import { useFeatureFlag, useVisit, Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { FormLoader, InlineNotice } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { asWritten } from '../../constant';
import { useAssignedBedByPatient } from '../../hooks/useAssignedBedByPatient';
import { useInpatientAdmissionByPatients } from '../../hooks/useInpatientAdmissionByPatients';
import { useInpatientRequestByPatients } from '../../hooks/useInpatientRequestByPatients';
import useRestPatient from '../../hooks/useRestPatient';
import { useStartVisitWindowProps } from '../../hooks/useStartVisitWindowProps';
import useWardLocation from '../../hooks/useWardLocation';
import type { Bed, WardPatient } from '../../types';
import { AdmissionPanel } from '../admission-panel/admission-panel.component';
import { NoActiveVisit, WardPanel } from '../ward-panel/ward-panel.component';

export interface CreateAdmissionEncounterWorkspaceProps {
  selectedPatientUuid: string;
}

/**
 * Admits a patient who has no request for the ward: somebody chosen in the search, or whoever has a bed of the ward
 * without being admitted to it.
 */
const CreateAdmissionEncounterWorkspace: React.FC<
  Workspace2DefinitionProps<CreateAdmissionEncounterWorkspaceProps, {}, {}>
> = ({ closeWorkspace, launchChildWorkspace, workspaceProps: { selectedPatientUuid } }) => {
  const { t } = useTranslation();
  const isBedManagementModuleInstalled = useFeatureFlag('bedmanagement-module');
  const ward = useWardLocation();
  const patient = useRestPatient(selectedPatientUuid);
  const visit = useVisit(selectedPatientUuid);
  const bed = useAssignedBedByPatient(isBedManagementModuleInstalled ? selectedPatientUuid : null);
  const admissions = useInpatientAdmissionByPatients([selectedPatientUuid]);
  const requests = useInpatientRequestByPatients([selectedPatientUuid]);
  const { startVisitWorkspaceName, startVisitWorkspaceProps } = useStartVisitWindowProps();
  const title = t('admitPatient', 'Admit patient');
  const loadFailure = ward.errorFetchingLocation ?? patient.error ?? visit.error ?? bed.error ?? admissions.error;
  // Their request is only worth a mention: they can be admitted without knowing of it.
  const isLoading =
    !ward.location ||
    patient.isLoading ||
    visit.isLoading ||
    bed.isLoading ||
    admissions.isLoading ||
    requests.isLoading;

  if (loadFailure || isLoading) {
    return (
      <Workspace2 title={title}>
        <FormLoader error={loadFailure} isLoading>
          {null}
        </FormLoader>
      </Workspace2>
    );
  }

  const [inpatientAdmission = null] = admissions.data;
  const [inpatientRequest = null] = requests.inpatientRequests ?? [];
  const currentWard = inpatientAdmission?.currentInpatientLocation;
  const requestedWard = inpatientRequest?.dispositionLocation;
  const isOnThisWard = currentWard?.uuid === ward.location.uuid;
  const bedOnThisWard = bed.data?.data.results.find(
    ({ physicalLocation }) => physicalLocation?.uuid === ward.location.uuid,
  );
  const wardPatient: WardPatient = {
    bed: bedOnThisWard ? ({ ...bedOnThisWard, id: bedOnThisWard.bedId } as unknown as Bed) : null,
    inpatientAdmission,
    inpatientRequest,
    patient: patient.patient,
    visit: visit.activeVisit,
  };

  if (!visit.activeVisit) {
    return (
      <WardPanel title={title} wardPatient={wardPatient}>
        <NoActiveVisit subtitle={t('patientHasNoActiveVisitHelp', 'Start a visit to admit them.')}>
          <Button
            onClick={() =>
              void launchChildWorkspace(startVisitWorkspaceName, {
                ...startVisitWorkspaceProps,
                onVisitStarted: () => visit.mutate(),
                openedFrom: 'patient-search-results',
                patientUuid: selectedPatientUuid,
                showPatientHeader: true,
              })
            }
          >
            {t('startVisit', 'Start visit')}
          </Button>
        </NoActiveVisit>
      </WardPanel>
    );
  }

  return (
    <AdmissionPanel closeWorkspace={closeWorkspace} isBlocked={isOnThisWard} wardPatient={wardPatient}>
      {isOnThisWard ? (
        <InlineNotice
          subtitle={t('patientAlreadyAdmittedHelp', 'Open their card to change their bed.')}
          title={t('patientAlreadyAdmittedToCurrentLocation', 'Patient already admitted to current location')}
        />
      ) : null}
      {currentWard && !isOnThisWard ? (
        <InlineNotice
          kind="info"
          title={t('patientCurrentlyAdmittedToWardLocation', 'Patient currently admitted to {{wardLocation}}', {
            wardLocation: currentWard.display,
            ...asWritten,
          })}
        />
      ) : null}
      {requestedWard && !isOnThisWard && requestedWard.uuid !== ward.location.uuid ? (
        <InlineNotice
          kind="info"
          subtitle={t('pendingRequestHelp', 'Once they are admitted here it is no longer pending.')}
          title={t(
            'patientHasPendingAdmissionRequest',
            'Patient already has a pending admission request to location {{location}}',
            { location: requestedWard.display, ...asWritten },
          )}
        />
      ) : null}
    </AdmissionPanel>
  );
};

export default CreateAdmissionEncounterWorkspace;
