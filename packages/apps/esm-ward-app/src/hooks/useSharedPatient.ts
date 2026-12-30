import { launchWorkspace2, usePatient, useVisit } from '@openmrs/esm-framework';
import { getPatientChartStore } from '@openmrs/esm-patient-common-lib';
import { useEffect } from 'react';
import type { WardPatient, WardPatientGroupProps } from '../types';

export function getWardPatientGroupProps(
  wardPatient: WardPatient,
  relatedTransferPatients?: Array<WardPatient>,
): WardPatientGroupProps {
  return {
    mutateVisitContext: null,
    patient: null,
    patientUuid: wardPatient.patient.uuid,
    relatedTransferPatients,
    visitContext: wardPatient.visit ?? null,
    wardPatient,
  };
}

export const openWardPatient = (wardPatient: WardPatient, relatedTransferPatients?: Array<WardPatient>) =>
  launchWorkspace2('ward-patient-workspace', {}, {}, getWardPatientGroupProps(wardPatient, relatedTransferPatients));

/**
 * The orders, the forms and the vital signs ask the store of the patient's chart whose they are. While the panels of a
 * patient of the ward are open, they are of that patient.
 */
export function useSharedPatient(patientUuid: string) {
  const { patient } = usePatient(patientUuid);
  const { activeVisit, mutate } = useVisit(patientUuid);

  useEffect(() => {
    const store = getPatientChartStore();
    store.setState({ mutateVisitContext: mutate, patient, patientUuid, visitContext: activeVisit });

    return () => {
      // The chart may have been opened in the meantime, with a patient of its own.
      if (store.getState().mutateVisitContext === mutate) {
        store.setState({ mutateVisitContext: null, patient: null, patientUuid: null, visitContext: null });
      }
    };
  }, [activeVisit, mutate, patient, patientUuid]);
}
