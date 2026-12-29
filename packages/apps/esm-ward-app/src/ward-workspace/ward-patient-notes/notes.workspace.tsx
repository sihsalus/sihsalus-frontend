import { useConfig } from '@openmrs/esm-framework';
import { FormLoader, TextAreaField } from '@openmrs/esm-patient-common-lib';
import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type WardConfigObject } from '../../config-schema';
import { useCanEditWards } from '../../hooks/useCanEditWards';
import { useKnownVisit } from '../../hooks/useKnownVisit';
import { useWardAction } from '../../hooks/useWardAction';
import { type WardPatientWorkspaceDefinition } from '../../types';
import { NoActiveVisit, WardForm, WardPanel } from '../ward-panel/ward-panel.component';
import PatientNotesHistory from './history/notes-container.component';
import { maxNoteLength, usePatientNotes } from './notes.resource';

/** Writes a note about a patient of the ward, above those that are already in their visit. */
const WardPatientNotesWorkspace: React.FC<WardPatientWorkspaceDefinition> = ({ closeWorkspace, groupProps }) => {
  const { t } = useTranslation();
  const canEdit = useCanEditWards();
  const { error, isLoading, wardPatient } = useKnownVisit(groupProps.wardPatient);
  const { additionalInpatientNotesConceptUuids, noteConceptUuid } = useConfig<WardConfigObject>();
  const conceptUuids = useMemo(
    () => [noteConceptUuid, ...additionalInpatientNotesConceptUuids],
    [additionalInpatientNotesConceptUuids, noteConceptUuid],
  );
  const { errorFetchingPatientNotes, isLoadingPatientNotes, mutatePatientNotes, patientNotes } = usePatientNotes(
    wardPatient.patient.uuid,
    wardPatient.visit?.uuid,
    conceptUuids,
  );
  const action = useWardAction(closeWorkspace, ({ inpatientNoteEncounterType }) => inpatientNoteEncounterType);
  const [isEditing, setIsEditing] = useState(false);
  const { control, formState, handleSubmit } = useForm({ defaultValues: { note: '' } });

  const save = handleSubmit(({ note }) =>
    action.perform({
      describe: () => ({
        done: t('visitNoteSaved', 'Patient note saved'),
        failed: t('patientNoteSaveError', 'Error saving patient note'),
      }),
      leavesPatientOpen: true,
      patients: [wardPatient],
      run: async ({ patient, visit }) => {
        await action.createEncounter(patient, action.emrConfiguration.inpatientNoteEncounterType, visit.uuid, [
          { concept: noteConceptUuid, value: note.trim() },
        ]);
        void mutatePatientNotes();
        return undefined;
      },
    }),
  );

  return (
    <WardPanel
      hasUnsavedChanges={formState.isDirty || isEditing}
      title={t('inpatientNotesWorkspaceTitle', 'In-patient notes')}
      wardPatient={wardPatient}
    >
      <FormLoader error={error} isLoading={isLoading}>
        {wardPatient.visit ? (
          <>
            {canEdit ? (
              <div>
                <WardForm
                  action={action}
                  onCancel={() => void closeWorkspace()}
                  onSubmit={save}
                  saveName={t('saveNote', 'Save note')}
                >
                  <TextAreaField
                    control={control}
                    label={t('note', 'Note')}
                    maxCount={maxNoteLength}
                    name="note"
                    rows={6}
                    rules={{
                      validate: (note) =>
                        note.trim() ? true : t('clinicalNoteErrorMessage', 'Clinical note is required'),
                    }}
                  />
                </WardForm>
              </div>
            ) : null}
            <PatientNotesHistory
              editableEncounterTypeUuid={canEdit ? action.emrConfiguration?.inpatientNoteEncounterType?.uuid : null}
              errorFetchingPatientNotes={errorFetchingPatientNotes}
              isLoading={isLoadingPatientNotes}
              mutatePatientNotes={mutatePatientNotes}
              onEditingChange={setIsEditing}
              patientNotes={patientNotes}
            />
          </>
        ) : (
          <NoActiveVisit />
        )}
      </FormLoader>
    </WardPanel>
  );
};

export default WardPatientNotesWorkspace;
