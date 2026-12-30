import { Checkbox } from '@carbon/react';
import { useAppContext } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MaternalWardViewContext, PatientAndAdmission, WardPatient } from '../../types';
import CodedObsTagsRow from '../../ward-patient-card/card-rows/coded-obs-tags-row.component';
import MotherOrChild from '../../ward-patient-card/row-elements/ward-mother-or-child.component';
import AdmissionRequestCard from './admission-request-card.component';

interface MaternalAdmissionRequestCardProps {
  /** Everybody who is waiting for a place on the ward. */
  requestedPatients: Array<WardPatient>;
  wardPatient: WardPatient;
}

/** The request of a mother or of a child, which can be attended together with those of their family. */
const MaternalAdmissionRequestCard: React.FC<MaternalAdmissionRequestCardProps> = ({
  requestedPatients,
  wardPatient,
}) => {
  const { t } = useTranslation();
  const { motherChildRelationships } = useAppContext<MaternalWardViewContext>('maternal-ward-view-context') ?? {};
  const [chosenUuids, setChosenUuids] = useState<Array<string>>([]);
  const mother = motherChildRelationships?.motherByChildUuid.get(wardPatient.patient.uuid);
  const children = motherChildRelationships?.childrenByMotherUuid.get(wardPatient.patient.uuid) ?? [];
  const findRequest = (uuid: string) => requestedPatients.find(({ patient }) => patient.uuid === uuid);

  const renderRelative = ({ currentAdmission, patient }: PatientAndAdmission, isMother: boolean) => {
    const relativeRequest = findRequest(patient.uuid);

    return (
      <MotherOrChild
        isOtherPatientTheMother={isMother}
        key={patient.uuid}
        otherPatient={patient}
        otherPatientAdmission={currentAdmission}
      >
        {relativeRequest ? (
          <Checkbox
            checked={chosenUuids.includes(patient.uuid)}
            id={`${wardPatient.patient.uuid}-${patient.uuid}`}
            labelText={
              relativeRequest.inpatientRequest.dispositionType === 'ADMIT'
                ? t('alsoAdmitOrCancel', 'Also admit / cancel:')
                : t('alsoTransferOrCancel', 'Also transfer / cancel:')
            }
            onChange={(_event, { checked }) =>
              setChosenUuids((uuids) =>
                checked ? [...uuids, patient.uuid] : uuids.filter((uuid) => uuid !== patient.uuid),
              )
            }
          />
        ) : null}
      </MotherOrChild>
    );
  };

  return (
    <AdmissionRequestCard
      relatedTransferPatients={requestedPatients.filter(({ patient }) => chosenUuids.includes(patient.uuid))}
      wardPatient={wardPatient}
    >
      <CodedObsTagsRow id="pregnancy-complications" patient={wardPatient.patient} visit={wardPatient.visit} />
      {mother ? renderRelative(mother, true) : null}
      {children.map((child) => renderRelative(child, false))}
    </AdmissionRequestCard>
  );
};

export default MaternalAdmissionRequestCard;
