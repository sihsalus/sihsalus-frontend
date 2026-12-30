import { type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { asWritten } from '../../constant';
import { useWardAction } from '../../hooks/useWardAction';
import type { WardPatient } from '../../types';
import { assignPatientToBed, deleteEncounter, freeBedOf } from '../../ward.resource';
import { BedField, noBed, useWardBeds } from '../bed-field.component';
import { RelatedPatientsField, WardForm } from '../ward-panel/ward-panel.component';

interface PatientBedSwapFormProps {
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'];
  onDirtyChange: (isDirty: boolean) => void;
  relatedPatients?: Array<WardPatient>;
  wardPatient: WardPatient;
}

/** Changes the bed of a patient within the ward, or leaves them without one. */
const PatientBedSwapForm: React.FC<PatientBedSwapFormProps> = ({
  closeWorkspace,
  onDirtyChange,
  relatedPatients = [],
  wardPatient,
}) => {
  const { t } = useTranslation();
  const { areBedsKnown, beds, findBed } = useWardBeds();
  const action = useWardAction(closeWorkspace, ({ bedAssignmentEncounterType }) => bedAssignmentEncounterType);
  const currentBed = wardPatient.bed ? String(wardPatient.bed.id) : noBed;
  const { control, formState, handleSubmit } = useForm({
    defaultValues: { bed: currentBed, relatedPatients: [] as Array<string> },
  });
  useEffect(() => onDirtyChange(formState.isDirty), [formState.isDirty, onDirtyChange]);

  const save = handleSubmit(({ bed, relatedPatients: companions }) => {
    const chosenBed = findBed(bed);

    return action.perform({
      describe: (patientName) => ({
        done: chosenBed
          ? t('patientAssignedNewBedDetail', '{{patientName}} is now in bed {{bedNumber}}', {
              bedNumber: chosenBed.bedNumber,
              patientName,
              ...asWritten,
            })
          : t('patientUnassignedFromBedDetail', '{{patientName}} no longer has a bed', { patientName, ...asWritten }),
        failed: t('errorChangingPatientBedAssignmentForPatient', 'The bed of {{patientName}} could not be changed', {
          patientName,
          ...asWritten,
        }),
      }),
      patients: [wardPatient, ...relatedPatients.filter(({ patient }) => companions.includes(patient.uuid))],
      run: async ({ patient, visit }) => {
        if (!chosenBed) {
          await freeBedOf(patient.uuid);
          return undefined;
        }

        const { data: encounter } = await action.createEncounter(
          patient,
          action.emrConfiguration.bedAssignmentEncounterType,
          visit.uuid,
        );
        try {
          await assignPatientToBed(chosenBed.bedId, patient.uuid, encounter.uuid);
        } catch (refusal) {
          // Without its bed the record would tell of a change that never was.
          await deleteEncounter(encounter.uuid).catch(() => undefined);
          throw refusal;
        }
        return undefined;
      },
    });
  });

  return (
    <WardForm
      action={action}
      isBlocked={!beds.length}
      onCancel={() => void closeWorkspace()}
      onSubmit={save}
      saveName={t('saveBed', 'Save bed')}
    >
      {areBedsKnown && !beds.length ? (
        <InlineNotice
          subtitle={t('noBedsConfiguredHelp', 'Beds are added in Bed management.')}
          title={t('noBedsConfigured', 'No beds configured for this location')}
        />
      ) : (
        <BedField
          control={control}
          currentBed={wardPatient.bed}
          name="bed"
          validate={(bed) => {
            if (bed === currentBed) {
              return wardPatient.bed ? t('chooseAnotherBed', 'Choose another bed') : t('chooseBed', 'Choose a bed');
            }
            return bed === noBed || wardPatient.visit
              ? undefined
              : t('patienthasNoActiveVisit', 'Patient has no active visit');
          }}
        />
      )}
      <RelatedPatientsField
        control={control}
        label={t('alsoSwap', 'Also change the bed of')}
        name="relatedPatients"
        relatedPatients={relatedPatients}
      />
    </WardForm>
  );
};

export default PatientBedSwapForm;
