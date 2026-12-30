import { useConfig, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { TextAreaField } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type WardConfigObject } from '../../config-schema';
import { asWritten } from '../../constant';
import { useWardAction } from '../../hooks/useWardAction';
import type { WardPatient } from '../../types';
import { WardForm, WardPanel } from '../ward-panel/ward-panel.component';

interface CancelAdmissionRequestProps {
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'];
  relatedTransferPatients?: Array<WardPatient>;
  wardPatient: WardPatient;
}

/** Withdraws the request of a place for a patient on a ward, saying why. */
const CancelAdmissionRequest: React.FC<CancelAdmissionRequestProps> = ({
  closeWorkspace,
  relatedTransferPatients = [],
  wardPatient,
}) => {
  const { t } = useTranslation();
  const { noteConceptUuid } = useConfig<WardConfigObject>();
  const action = useWardAction(
    closeWorkspace,
    ({ admissionDecisionConcept, cancelADTRequestEncounterType, denyAdmissionConcept }) =>
      admissionDecisionConcept && cancelADTRequestEncounterType && denyAdmissionConcept,
  );
  const { control, formState, handleSubmit } = useForm({ defaultValues: { reason: '' } });

  const save = handleSubmit(({ reason }) =>
    action.perform({
      describe: (patientName) => ({
        done: t('admissionRequestCancelledForPatient', 'Request for {{patientName}} cancelled', {
          patientName,
          ...asWritten,
        }),
        failed: t('errorCancellingAdmissionRequest', 'The request for {{patientName}} could not be cancelled', {
          patientName,
          ...asWritten,
        }),
      }),
      patients: [wardPatient, ...relatedTransferPatients],
      run: async ({ patient, visit }) => {
        const { admissionDecisionConcept, cancelADTRequestEncounterType, denyAdmissionConcept } =
          action.emrConfiguration;

        await action.createEncounter(patient, cancelADTRequestEncounterType, visit.uuid, [
          { concept: noteConceptUuid, value: reason.trim() },
          { concept: admissionDecisionConcept.uuid, value: denyAdmissionConcept.uuid },
        ]);
        return undefined;
      },
    }),
  );

  return (
    <WardPanel
      hasUnsavedChanges={formState.isDirty}
      relatedPatients={relatedTransferPatients}
      title={t('cancelRequest', 'Cancel request')}
      wardPatient={wardPatient}
    >
      <WardForm
        action={action}
        onCancel={() => void closeWorkspace()}
        onSubmit={save}
        saveName={t('cancelRequest', 'Cancel request')}
      >
        <TextAreaField
          control={control}
          label={t('cancellationReason', 'Reason')}
          maxCount={1000}
          name="reason"
          rules={{
            validate: (reason) => (reason.trim() ? true : t('cancellationReasonRequired', 'Write why it is cancelled')),
          }}
        />
      </WardForm>
    </WardPanel>
  );
};

export default CancelAdmissionRequest;
