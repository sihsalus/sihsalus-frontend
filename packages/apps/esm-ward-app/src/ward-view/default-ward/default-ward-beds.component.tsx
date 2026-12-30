import { useAppContext } from '@openmrs/esm-framework';
import WardBed from '../../beds/ward-bed.component';
import { type WardViewContext } from '../../types';
import { bedLayoutToBed, getPatientsInBed } from '../ward-view.resource';
import DefaultWardPatientCard from './default-ward-patient-card.component';

function DefaultWardBeds() {
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};

  return (
    <>
      {wardPatientGroupDetails?.bedLayouts.map((bedLayout) => (
        <WardBed
          bed={bedLayoutToBed(bedLayout)}
          key={bedLayout.bedUuid}
          patientCards={getPatientsInBed(bedLayout, wardPatientGroupDetails).map((wardPatient) => (
            <DefaultWardPatientCard key={wardPatient.patient.uuid} wardPatient={wardPatient} />
          ))}
        />
      ))}
    </>
  );
}

export default DefaultWardBeds;
