import { type Location, useAppContext, useConfig, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { FormLoader, InlineNotice, TextAreaField } from '@openmrs/esm-patient-common-lib';
import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type WardConfigObject } from '../../config-schema';
import { asWritten } from '../../constant';
import useEmrConfiguration, { type EmrApiConfigurationResponse } from '../../hooks/useEmrConfiguration';
import { useFreeBeds } from '../../hooks/useFreeBeds';
import { useIsAdmitted } from '../../hooks/useIsAdmitted';
import { useWardAction } from '../../hooks/useWardAction';
import useWardLocation from '../../hooks/useWardLocation';
import useWardLocations from '../../hooks/useWardLocations';
import type { WardPatient, WardViewContext } from '../../types';
import { getDispositionObs } from '../../ward.resource';
import { OptionField } from '../option-field.component';
import { NoActiveVisit, RelatedPatientsField, WardForm } from '../ward-panel/ward-panel.component';

interface PatientAdmitOrTransferFormProps {
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'];
  /** Whether those who are with the patient go too, unless somebody says otherwise. */
  isForEverybody?: boolean;
  onDirtyChange: (isDirty: boolean) => void;
  relatedPatients?: Array<WardPatient>;
  wardPatient: WardPatient;
}

interface RequestFieldsProps extends PatientAdmitOrTransferFormProps {
  emrConfiguration: EmrApiConfigurationResponse;
  wards: Array<Location>;
}

const RequestFields: React.FC<RequestFieldsProps> = ({
  closeWorkspace,
  emrConfiguration: { dispositionDescriptor, dispositions, transferRequestEncounterType },
  isForEverybody = false,
  onDirtyChange,
  relatedPatients = [],
  wardPatient,
  wards,
}) => {
  const { t } = useTranslation();
  const { noteConceptUuid } = useConfig<WardConfigObject>();
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const { location: thisWard } = useWardLocation();
  const freeBeds = useFreeBeds();
  const isAdmitted = useIsAdmitted();
  const { control, formState, handleSubmit } = useForm({
    defaultValues: {
      disposition: '',
      location: '',
      note: '',
      relatedPatients: isForEverybody ? relatedPatients.map(({ patient }) => patient.uuid) : [],
    },
  });
  useEffect(() => onDirtyChange(formState.isDirty), [formState.isDirty, onDirtyChange]);

  const getWardConcept = (person: WardPatient) =>
    isAdmitted(person)
      ? dispositionDescriptor?.internalTransferLocationConcept
      : dispositionDescriptor?.admissionLocationConcept;
  const getDispositions = (person: WardPatient) =>
    (dispositions ?? []).filter(({ type }) => type === (isAdmitted(person) ? 'TRANSFER' : 'ADMIT'));
  const kinds = getDispositions(wardPatient);
  const action = useWardAction(
    closeWorkspace,
    () => transferRequestEncounterType && getWardConcept(wardPatient) && kinds.length > 0,
  );

  const { currentInpatientLocation: currentWard } =
    wardPatient.inpatientAdmission ??
    wardPatientGroupDetails?.inpatientAdmissionsByPatientUuid.get(wardPatient.patient.uuid) ??
    {};
  const otherWards = wards.filter(({ uuid }) => uuid !== currentWard?.uuid && uuid !== thisWard?.uuid);
  const requestedWard = wardPatient.inpatientRequest?.dispositionLocation;

  const describeWard = ({ display, uuid }: Location) =>
    freeBeds.has(uuid)
      ? `${display} · ${t('freeBedsCount', '{{count}} free bed', { count: freeBeds.get(uuid) })}`
      : display;

  const save = handleSubmit(({ disposition, location, note, relatedPatients: companions }) =>
    action.perform({
      describe: (patientName) => ({
        done: t('requestSent', 'Request for {{patientName}} sent to {{location}}', {
          location: otherWards.find(({ uuid }) => uuid === location)?.display,
          patientName,
          ...asWritten,
        }),
        failed: t('requestNotSent', 'The request for {{patientName}} could not be sent', { patientName, ...asWritten }),
      }),
      patients: [wardPatient, ...relatedPatients.filter(({ patient }) => companions.includes(patient.uuid))],
      run: async (person) => {
        const options = getDispositions(person);

        await action.createEncounter(
          person.patient,
          transferRequestEncounterType,
          person.visit.uuid,
          getDispositionObs(dispositionDescriptor, options.find(({ uuid }) => uuid === disposition) ?? options[0], [
            { concept: getWardConcept(person).uuid, value: location },
            ...(note.trim() ? [{ concept: noteConceptUuid, value: note.trim() }] : []),
          ]),
        );
        return undefined;
      },
    }),
  );

  return (
    <WardForm
      action={action}
      isBlocked={!otherWards.length}
      onCancel={() => void closeWorkspace()}
      onSubmit={save}
      saveName={t('sendRequest', 'Send request')}
    >
      {requestedWard ? (
        <InlineNotice
          kind="info"
          title={t('requestReplacesPending', 'It replaces the pending request for {{location}}', {
            location: requestedWard.display ?? requestedWard.name,
            ...asWritten,
          })}
        />
      ) : null}
      {otherWards.length ? (
        <OptionField
          control={control}
          label={t('requestedWard', 'Requested ward')}
          name="location"
          options={otherWards.map((ward) => ({ label: describeWard(ward), value: ward.uuid }))}
          rules={{ required: t('wardRequired', 'Choose a ward') }}
        />
      ) : (
        <InlineNotice title={t('noOtherWards', 'There is no other ward')} />
      )}
      {kinds.length > 1 ? (
        <OptionField
          control={control}
          label={t('requestType', 'Type of request')}
          name="disposition"
          options={kinds.map(({ name, uuid }) => ({ label: name, value: uuid }))}
          rules={{ required: t('requestTypeRequired', 'Choose the type of request') }}
        />
      ) : null}
      <RelatedPatientsField
        control={control}
        label={t('alsoTransfer', 'Also transfer')}
        name="relatedPatients"
        relatedPatients={relatedPatients}
      />
      <TextAreaField
        control={control}
        label={t('noteForTheWard', 'Note for the ward (optional)')}
        maxCount={1000}
        name="note"
      />
    </WardForm>
  );
};

/**
 * Asks another ward for a place for a patient, which then admits them or not: it is a transfer for whoever is already
 * hospitalized, and an admission for everybody else.
 */
const PatientAdmitOrTransferForm: React.FC<PatientAdmitOrTransferFormProps> = (props) => {
  const { data: wards, error } = useWardLocations();
  const { emrConfiguration, errorFetchingEmrConfiguration } = useEmrConfiguration();

  return (
    <FormLoader error={error ?? errorFetchingEmrConfiguration} isLoading={!wards || !emrConfiguration}>
      {props.wardPatient.visit ? (
        <RequestFields {...props} emrConfiguration={emrConfiguration} wards={wards} />
      ) : (
        <NoActiveVisit />
      )}
    </FormLoader>
  );
};

export default PatientAdmitOrTransferForm;
