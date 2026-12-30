import { type WardPatientCardType } from '../../types';
import WardPatientAge from '../../ward-patient-card/row-elements/ward-patient-age.component';
import WardPatientGender from '../../ward-patient-card/row-elements/ward-patient-gender.component';
import WardPatientHeading from '../../ward-patient-card/ward-patient-heading.component';

const DefaultWardPatientCardHeader: WardPatientCardType = ({ onOpen, wardPatient }) => (
  <WardPatientHeading
    details={
      <>
        <WardPatientGender patient={wardPatient.patient} />
        <WardPatientAge patient={wardPatient.patient} />
      </>
    }
    onOpen={onOpen}
    wardPatient={wardPatient}
  />
);

export default DefaultWardPatientCardHeader;
