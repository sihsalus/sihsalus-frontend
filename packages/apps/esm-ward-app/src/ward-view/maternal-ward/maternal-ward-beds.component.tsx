import { useAppContext } from '@openmrs/esm-framework';
import React from 'react';
import WardBed from '../../beds/ward-bed.component';
import { type MotherChildRelationships, type WardPatient, type WardViewContext } from '../../types';
import { bedLayoutToBed, getPatientsInBed } from '../ward-view.resource';
import MaternalWardPatientCard from './maternal-ward-patient-card.component';

const MaternalWardBeds: React.FC<MotherChildRelationships> = (motherChildRelationships) => {
  const { motherByChildUuid, isLoading: isLoadingMotherChildRelationships } = motherChildRelationships ?? {};
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};

  const wardBeds = wardPatientGroupDetails?.bedLayouts.map((bedLayout) => {
    const patientsInCurrentBed = (bedLayout.patients ?? []).filter(Boolean);
    const bed = bedLayoutToBed(bedLayout);
    const childrenInSameBedByMotherUuid = new Map<string, WardPatient[]>();

    const wardPatients = getPatientsInBed(bedLayout, wardPatientGroupDetails).filter((wardPatient) => {
      // filter out any child patient whose mother is also assigned to the same bed
      // and put the child in childrenInSameBedByMotherUuid
      const patientUuid = wardPatient.patient.uuid;
      const { patient: mother } = motherByChildUuid?.get(patientUuid) ?? {};
      const motherInSameBed = patientsInCurrentBed.some((p) => p.uuid === mother?.uuid);
      if (motherInSameBed) {
        if (!childrenInSameBedByMotherUuid.has(mother.uuid)) {
          childrenInSameBedByMotherUuid.set(mother.uuid, []);
        }
        childrenInSameBedByMotherUuid.get(mother.uuid).push(wardPatient);
      }
      return !motherInSameBed;
    });

    const patientCards = wardPatients.map((wardPatient) => (
      <MaternalWardPatientCard
        key={wardPatient.patient.uuid}
        wardPatient={wardPatient}
        childrenOfWardPatientInSameBed={childrenInSameBedByMotherUuid.get(wardPatient.patient.uuid)}
      />
    ));

    return (
      <WardBed
        key={bed.uuid}
        bed={bed}
        patientCards={patientCards}
        isLoadingDivider={isLoadingMotherChildRelationships}
      />
    );
  });

  return <>{wardBeds}</>;
};

export default MaternalWardBeds;
