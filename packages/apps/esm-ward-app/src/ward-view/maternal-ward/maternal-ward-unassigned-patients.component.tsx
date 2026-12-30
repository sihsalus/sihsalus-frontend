import { useAppContext } from '@openmrs/esm-framework';
import { type WardViewContext } from '../../types';
import { getAdmittedPatient } from '../ward-view.resource';
import MaternalWardPatientCard from './maternal-ward-patient-card.component';

/** Renders a list of patients in the ward that are admitted but not assigned a bed */
function MaternalWardUnassignedPatients() {
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};

  return (
    <>
      {wardPatientGroupDetails?.wardUnassignedPatientsList.map((inpatientAdmission) => (
        <li key={inpatientAdmission.patient.uuid}>
          <MaternalWardPatientCard
            childrenOfWardPatientInSameBed={[]}
            wardPatient={getAdmittedPatient(inpatientAdmission)}
          />
        </li>
      ))}
    </>
  );
}

export default MaternalWardUnassignedPatients;
