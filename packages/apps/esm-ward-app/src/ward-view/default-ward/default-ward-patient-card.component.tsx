import { type WardPatientCardType } from '../../types';
import IncorrectAdmissionWarningRow from '../../ward-patient-card/card-rows/incorrect-admission-warning-row.component';
import PendingItemsRow from '../../ward-patient-card/card-rows/pending-items-row.component';
import WardPatientCard from '../../ward-patient-card/ward-patient-card.component';
import DefaultWardPatientCardHeader from './default-ward-patient-card-header.component';

const DefaultWardPatientCard: WardPatientCardType = ({ wardPatient }) => (
  <WardPatientCard Header={DefaultWardPatientCardHeader} wardPatient={wardPatient}>
    <IncorrectAdmissionWarningRow wardPatient={wardPatient} />
    <PendingItemsRow id="pending-items" wardPatient={wardPatient} />
  </WardPatientCard>
);

export default DefaultWardPatientCard;
