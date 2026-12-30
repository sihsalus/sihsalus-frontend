import { useAppContext } from '@openmrs/esm-framework';
import { type WardViewContext } from '../../types';
import AdmissionRequestCard from '../../ward-workspace/admission-request-card/admission-request-card.component';
import { getRequestedPatient } from '../ward-view.resource';

function DefaultWardPendingPatients() {
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const { inpatientAdmissionsByPatientUuid, inpatientRequests } = wardPatientGroupDetails ?? {};

  return (
    <>
      {inpatientRequests?.map((request) => (
        <AdmissionRequestCard
          key={request.patient.uuid}
          wardPatient={getRequestedPatient(request, inpatientAdmissionsByPatientUuid.get(request.patient.uuid))}
        />
      ))}
    </>
  );
}

export default DefaultWardPendingPatients;
