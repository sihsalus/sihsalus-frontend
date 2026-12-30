import { type WardPatientCardType } from '../../types';
import WardPatientAge from '../../ward-patient-card/row-elements/ward-patient-age.component';
import WardPatientAddress from '../../ward-patient-card/row-elements/ward-patient-header-address.component';
import WardPatientObs from '../../ward-patient-card/row-elements/ward-patient-obs.component';
import WardPatientHeading from '../../ward-patient-card/ward-patient-heading.component';

const MaternalWardPatientCardHeader: WardPatientCardType = ({ onOpen, wardPatient }) => {
  const { patient, visit } = wardPatient;

  return (
    <WardPatientHeading
      details={
        <>
          <WardPatientAge patient={patient} />
          <WardPatientAddress id={'patient-address'} patient={patient} />
        </>
      }
      onOpen={onOpen}
      wardPatient={wardPatient}
    >
      <WardPatientObs id={'admission-reason'} patient={patient} visit={visit} />
    </WardPatientHeading>
  );
};

export default MaternalWardPatientCardHeader;
