import { type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import React, { type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { asWritten } from '../../constant';
import { useIsAdmitted } from '../../hooks/useIsAdmitted';
import { useWardAction } from '../../hooks/useWardAction';
import useWardLocation from '../../hooks/useWardLocation';
import type { WardPatient } from '../../types';
import { assignPatientToBed, freeBedOf } from '../../ward.resource';
import { BedField, noBed, useWardBeds } from '../bed-field.component';
import { WardForm, WardPanel } from '../ward-panel/ward-panel.component';

interface AdmissionPanelProps {
  /** What has to be known about the patient before admitting them. */
  children?: ReactNode;
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'];
  isBlocked?: boolean;
  /** Those who are admitted together with the patient, in the same bed. */
  relatedPatients?: Array<WardPatient>;
  wardPatient: WardPatient;
}

/** Registers that a patient is on the ward from now on, whether they are new in the hospital or come from another ward. */
export const AdmissionPanel: React.FC<AdmissionPanelProps> = ({
  children,
  closeWorkspace,
  isBlocked,
  relatedPatients = [],
  wardPatient,
}) => {
  const { t } = useTranslation();
  const { location } = useWardLocation();
  const { findBed, hasBeds } = useWardBeds();
  const isAdmitted = useIsAdmitted();
  const action = useWardAction(
    closeWorkspace,
    ({ admissionEncounterType, transferWithinHospitalEncounterType }) =>
      admissionEncounterType && transferWithinHospitalEncounterType,
  );
  const { control, formState, handleSubmit } = useForm({
    defaultValues: { bed: wardPatient.bed ? String(wardPatient.bed.id) : '' },
  });

  const save = handleSubmit(({ bed }) => {
    const chosenBed = findBed(bed);

    return action.perform({
      describe: (patientName) => ({
        done: t('patientAdmittedToLocation', '{{patientName}} is now on {{location}}', {
          location: location?.display,
          patientName,
          ...asWritten,
        }),
        failed: t('errorAdmittingPatient', 'Failed to admit {{patientName}}', { patientName, ...asWritten }),
      }),
      patients: [wardPatient, ...relatedPatients],
      run: async (person) => {
        const { admissionEncounterType, transferWithinHospitalEncounterType } = action.emrConfiguration;
        const { data: encounter } = await action.createEncounter(
          person.patient,
          isAdmitted(person) ? transferWithinHospitalEncounterType : admissionEncounterType,
          person.visit.uuid,
        );

        try {
          if (chosenBed && chosenBed.bedId !== person.bed?.id) {
            await assignPatientToBed(chosenBed.bedId, person.patient.uuid, encounter.uuid);
          } else if (hasBeds && !chosenBed && (bed === noBed || !person.bed)) {
            // Their bed on the ward that they leave, or the one that they no longer have on this one.
            await freeBedOf(person.patient.uuid);
          }
        } catch {
          return {
            reason: t('bedNotUpdatedHelp', 'Choose the bed again from the card of the patient.'),
            title: t('bedNotUpdated', 'The patient is on the ward, but their bed could not be saved'),
          };
        }
      },
    });
  });

  return (
    <WardPanel
      hasUnsavedChanges={formState.isDirty}
      relatedPatients={relatedPatients}
      title={t('admitPatient', 'Admit patient')}
      wardPatient={wardPatient}
    >
      <WardForm
        action={action}
        isBlocked={isBlocked}
        onCancel={() => void closeWorkspace()}
        onSubmit={save}
        saveName={
          isAdmitted(wardPatient)
            ? t('transferToThisWard', 'Transfer to this ward')
            : t('admitToThisWard', 'Admit to this ward')
        }
      >
        {children}
        {isBlocked ? null : <BedField control={control} currentBed={wardPatient.bed} name="bed" />}
      </WardForm>
    </WardPanel>
  );
};
