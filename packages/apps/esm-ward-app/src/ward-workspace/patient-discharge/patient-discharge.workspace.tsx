import { ExtensionSlot, useConfig, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { FormLoader, InlineNotice, TextAreaField } from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type WardConfigObject } from '../../config-schema';
import { asWritten } from '../../constant';
import useEmrConfiguration, { type EmrApiConfigurationResponse } from '../../hooks/useEmrConfiguration';
import { useKnownVisit } from '../../hooks/useKnownVisit';
import { useWardAction } from '../../hooks/useWardAction';
import type { WardPatient, WardPatientWorkspaceDefinition } from '../../types';
import { freeBedOf, getDispositionObs } from '../../ward.resource';
import { OptionField } from '../option-field.component';
import { NoActiveVisit, WardForm, WardPanel } from '../ward-panel/ward-panel.component';

interface DischargeFormProps {
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'];
  emrConfiguration: EmrApiConfigurationResponse;
  onDirtyChange: (isDirty: boolean) => void;
  wardPatient: WardPatient;
}

const DischargeForm: React.FC<DischargeFormProps> = ({
  closeWorkspace,
  emrConfiguration: { dispositionDescriptor, dispositions, exitFromInpatientEncounterType },
  onDirtyChange,
  wardPatient,
}) => {
  const { t } = useTranslation();
  const { noteConceptUuid } = useConfig<WardConfigObject>();
  const action = useWardAction(closeWorkspace, () => exitFromInpatientEncounterType);
  // Without the concepts that hold them, the exit is recorded without its reason.
  const reasons = dispositionDescriptor ? (dispositions ?? []).filter(({ type }) => type === 'DISCHARGE') : [];
  const requestedReason = reasons.find(
    ({ conceptCode }) => conceptCode === wardPatient.inpatientRequest?.disposition?.uuid,
  );
  const { control, formState, handleSubmit } = useForm({
    defaultValues: { note: '', reason: (requestedReason ?? (reasons.length === 1 ? reasons[0] : null))?.uuid ?? '' },
  });
  useEffect(() => onDirtyChange(formState.isDirty), [formState.isDirty, onDirtyChange]);

  const save = handleSubmit(({ note, reason }) => {
    const disposition = reasons.find(({ uuid }) => uuid === reason);
    const noteObs = note.trim() ? [{ concept: noteConceptUuid, value: note.trim() }] : [];

    return action.perform({
      describe: (patientName) => ({
        done: t('dischargeRecorded', 'Discharge of {{patientName}} recorded', { patientName, ...asWritten }),
        failed: t('dischargeNotRecorded', 'The discharge of {{patientName}} could not be recorded', {
          patientName,
          ...asWritten,
        }),
      }),
      patients: [wardPatient],
      run: async ({ patient, visit }) => {
        await action.createEncounter(
          patient,
          exitFromInpatientEncounterType,
          visit.uuid,
          disposition ? getDispositionObs(dispositionDescriptor, disposition, noteObs) : noteObs,
        );

        try {
          await freeBedOf(patient.uuid);
        } catch {
          return {
            reason: t('bedNotFreedHelp', 'Open their card again and choose that they have no bed.'),
            title: t('bedNotFreed', 'The discharge is recorded, but their bed could not be freed'),
          };
        }
        return undefined;
      },
    });
  });

  return (
    <WardForm
      action={action}
      onCancel={() => void closeWorkspace()}
      onSubmit={save}
      saveName={t('recordDischarge', 'Record discharge')}
    >
      {reasons.length > 1 ? (
        <OptionField
          control={control}
          helperText={t('dischargeOfDeceased', 'If they died, record it also in their chart.')}
          label={t('dischargeReason', 'Reason for leaving')}
          name="reason"
          options={reasons.map(({ name, uuid }) => ({ label: name, value: uuid }))}
          rules={{ required: t('dischargeReasonRequired', 'Choose why they leave') }}
        />
      ) : null}
      <TextAreaField control={control} label={t('optionalNote', 'Note (optional)')} maxCount={1000} name="note" />
      <InlineNotice
        kind="info"
        subtitle={t('dischargeReportHelp', 'It is filled in from Clinical forms.')}
        title={t('dischargeReport', 'Give them their discharge report')}
      />
    </WardForm>
  );
};

/**
 * Records that a patient leaves the hospital, and why. Their visit stays open for what is left to write in it. The
 * reasons come from the server; those of NTS 139-MINSA are discharge, voluntary leave, death, transfer to another
 * facility and escape.
 */
export default function PatientDischargeWorkspace({ closeWorkspace, groupProps }: WardPatientWorkspaceDefinition) {
  const { t } = useTranslation();
  const [isDirty, setIsDirty] = useState(false);
  const { error, isLoading, wardPatient } = useKnownVisit(groupProps.wardPatient);
  const { emrConfiguration, errorFetchingEmrConfiguration } = useEmrConfiguration();

  return (
    <WardPanel hasUnsavedChanges={isDirty} title={t('discharge', 'Discharge')} wardPatient={wardPatient}>
      <ExtensionSlot name="ward-patient-discharge-slot" />
      <FormLoader error={error ?? errorFetchingEmrConfiguration} isLoading={isLoading || !emrConfiguration}>
        {wardPatient.visit ? (
          <DischargeForm
            closeWorkspace={closeWorkspace}
            emrConfiguration={emrConfiguration}
            onDirtyChange={setIsDirty}
            wardPatient={wardPatient}
          />
        ) : (
          <NoActiveVisit />
        )}
      </FormLoader>
    </WardPanel>
  );
}
