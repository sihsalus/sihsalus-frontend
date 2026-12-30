import { useAppContext } from '@openmrs/esm-framework';
import { type WardViewContext } from '../../types';
import MaternalAdmissionRequestCard from '../../ward-workspace/admission-request-card/maternal-admission-request-card.component';
import { getRequestedPatient } from '../ward-view.resource';

function MaternalWardPendingPatients() {
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const { inpatientAdmissionsByPatientUuid, inpatientRequests } = wardPatientGroupDetails ?? {};
  const requestedPatients = inpatientRequests?.map((request) =>
    getRequestedPatient(request, inpatientAdmissionsByPatientUuid.get(request.patient.uuid)),
  );

  return (
    <>
      {requestedPatients?.map((wardPatient) => (
        <MaternalAdmissionRequestCard
          key={wardPatient.patient.uuid}
          requestedPatients={requestedPatients}
          wardPatient={wardPatient}
        />
      ))}
    </>
  );
}

export default MaternalWardPendingPatients;
