import { useAppContext } from '@openmrs/esm-framework';
import { type WardViewContext } from '../../types';
import { getAdmittedPatient } from '../ward-view.resource';
import DefaultWardPatientCard from './default-ward-patient-card.component';

/** Renders a list of patients in the ward that are admitted but not assigned a bed */
function DefaultWardUnassignedPatients() {
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};

  return (
    <>
      {wardPatientGroupDetails?.wardUnassignedPatientsList.map((inpatientAdmission) => (
        <li key={inpatientAdmission.patient.uuid}>
          <DefaultWardPatientCard wardPatient={getAdmittedPatient(inpatientAdmission)} />
        </li>
      ))}
    </>
  );
}

export default DefaultWardUnassignedPatients;
