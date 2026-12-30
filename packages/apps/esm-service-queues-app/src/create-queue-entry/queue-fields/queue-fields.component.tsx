import {
  InlineNotification,
  RadioButton,
  RadioButtonGroup,
  RadioButtonSkeleton,
  Select,
  SelectItem,
  SelectSkeleton,
  TextInput,
} from '@carbon/react';
import {
  getUserFacingErrorMessage as frameworkGetUserFacingErrorMessage,
  ResponsiveWrapper,
  showSnackbar,
  userHasAccess,
  useConfig,
  useSession,
  type Visit,
} from '@openmrs/esm-framework';
import { fetchVisitInsurance, getSisFinancingState, isTriageFinancingEligible } from '@openmrs/esm-patient-common-lib';
import { getCompatibleUserFacingErrorMessage } from '@openmrs/esm-utils';
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type ConfigObject } from '../../config-schema';
import { admissionPrivilege, serviceQueuesEditPrivilege, vitalsEditPrivilege } from '../../constants';
import { useMutateQueueEntries } from '../../hooks/useQueueEntries';
import { useQueues } from '../../hooks/useQueues';
import { AddPatientToQueueContext } from '../create-queue-entry.workspace';
import { useQueueLocations } from '../hooks/useQueueLocations';

import {
  ACTIVE_QUEUE_ENTRY_CONFLICT,
  ACTIVE_VISIT_QUEUE_CONFLICT,
  MULTIPLE_ACTIVE_VISIT_QUEUE_ENTRIES,
  postQueueEntry,
  postQueueEntryWithoutVisit,
  QUEUE_ENTRY_CREATION_UNVERIFIED,
  QUEUE_TICKET_GENERATION_FAILED,
} from './queue-fields.resource';
import styles from './queue-fields.scss';

export const TRIAGE_SIS_FINANCING_REQUIRED = 'TRIAGE_SIS_FINANCING_REQUIRED';

// Same visual convention as patient registration and the appointments form.
function RequiredFieldLabel({ label }: { label: string }) {
  return <span className={styles.requiredLabel}>{label}</span>;
}

export interface QueueFieldsProps {
  currentServiceQueueUuid?: string;
  currentQueueLocationUuid?: string;
  patientGender?: string;
  requestedUpssName?: string;
  requestedServiceName?: string;
  patientUuid?: string;
  visitRequired?: boolean;
  requireActiveSisFinancing?: boolean;
  onQueueEntryAdded?: () => void | Promise<void>;
  setCallbacks(callbacks: QueueFieldsCallbacks): void;
}

export interface QueueFieldsCallbacks {
  onBeforeVisitSave: () => boolean;
  onVisitCreatedOrUpdated: (visit?: Visit) => Promise<unknown>;
}

/**
 * This component contains form fields for starting a patient's queue entry.
 */
const QueueFields: React.FC<QueueFieldsProps> = ({
  currentServiceQueueUuid,
  currentQueueLocationUuid,
  patientGender,
  patientUuid,
  requestedUpssName,
  requestedServiceName,
  visitRequired = true,
  requireActiveSisFinancing = false,
  onQueueEntryAdded,
  setCallbacks,
}) => {
  const { t } = useTranslation();
  const { queueLocations, isLoading: isLoadingQueueLocations, error: queueLocationsError } = useQueueLocations();
  const { sessionLocation, user } = useSession();
  const sessionLocationUuid = sessionLocation?.uuid;
  const canSelectQueueLocation = userHasAccess(serviceQueuesEditPrivilege, user);
  const isAdmissionOnly = userHasAccess(admissionPrivilege, user) && !userHasAccess(vitalsEditPrivilege, user);
  const {
    visitQueueNumberAttributeUuid,
    concepts: { defaultStatusConceptUuid, defaultPriorityConceptUuid, emergencyPriorityConceptUuid },
  } = useConfig<ConfigObject>();
  const [selectedQueueLocation, setSelectedQueueLocation] = useState('');
  const { currentQueueLocationUuid: contextQueueLocationUuid, currentServiceQueueUuid: contextServiceQueueUuid } =
    useContext(AddPatientToQueueContext);
  const requiredQueueLocationUuid = currentQueueLocationUuid ?? contextQueueLocationUuid;
  const availableQueueLocations = useMemo(() => {
    const normalizedGender = patientGender?.trim().toLowerCase();
    const isMalePatient = normalizedGender === 'm' || normalizedGender === 'male' || normalizedGender === 'masculino';

    if (!isMalePatient) {
      return queueLocations;
    }

    return queueLocations.filter(
      (location) => location.id === requiredQueueLocationUuid || !/obst[eé]tric/i.test(location.name ?? ''),
    );
  }, [patientGender, queueLocations, requiredQueueLocationUuid]);
  const { queues, isLoading: isLoadingQueues, error: queuesError } = useQueues(selectedQueueLocation);
  const [selectedService, setSelectedService] = useState('');
  const selectedServiceQueueUuid = currentServiceQueueUuid ?? contextServiceQueueUuid;
  const isQueueLocationFixed = Boolean(requiredQueueLocationUuid);
  const isServiceQueueFixed = Boolean(selectedServiceQueueUuid);
  const displayedQueueLocationUuid = requiredQueueLocationUuid || selectedQueueLocation;
  const displayedServiceQueueUuid = selectedServiceQueueUuid || selectedService;
  const selectedQueueLocationName =
    queueLocations.find((location) => location.id === displayedQueueLocationUuid)?.name ?? displayedQueueLocationUuid;
  const queueMatchesLocation = useCallback(
    (queue: (typeof queues)[number], queueUuid?: string) =>
      Boolean(queueUuid) && queue.uuid === queueUuid && queue.location?.uuid === displayedQueueLocationUuid,
    [displayedQueueLocationUuid],
  );
  const selectedServiceName =
    queues.find((queue) => queueMatchesLocation(queue, displayedServiceQueueUuid))?.name ?? displayedServiceQueueUuid;
  const isRequiredQueueLocationAvailable = requiredQueueLocationUuid
    ? availableQueueLocations.some((location) => location.id === requiredQueueLocationUuid)
    : true;
  const isRequiredServiceAvailable = selectedServiceQueueUuid
    ? queues.some((queue) => queueMatchesLocation(queue, selectedServiceQueueUuid))
    : true;
  const selectedQueue = useMemo(
    () => queues.find((queue) => queueMatchesLocation(queue, selectedService)),
    [queueMatchesLocation, queues, selectedService],
  );
  const isSelectedQueueLocationAvailable = availableQueueLocations.some(
    (location) => location.id === selectedQueueLocation,
  );
  const isSelectedServiceAvailable = queues.some((queue) => queueMatchesLocation(queue, selectedService));
  const priorities = selectedQueue?.allowedPriorities ?? [];
  const statuses = selectedQueue?.allowedStatuses ?? [];
  const [priority, setPriority] = useState('');
  const selectedPriorityName = priorities.find((allowedPriority) => allowedPriority.uuid === priority)?.display ?? '';
  const [status, setStatus] = useState('');
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const { mutateQueueEntries } = useMutateQueueEntries();
  const memoMutateQueueEntries = useCallback(mutateQueueEntries, [mutateQueueEntries]);

  const sortWeight = priority === emergencyPriorityConceptUuid ? 1 : 0;
  const isValid = Boolean(
    selectedQueueLocation &&
      isSelectedQueueLocationAvailable &&
      selectedService &&
      isSelectedServiceAvailable &&
      priority &&
      status &&
      (!visitRequired || visitQueueNumberAttributeUuid) &&
      !isLoadingQueueLocations &&
      !isLoadingQueues &&
      !queueLocationsError &&
      !queuesError,
  );

  const isLoadingQueueFields = isLoadingQueueLocations || isLoadingQueues;

  const onBeforeVisitSave = useCallback(() => {
    if (isLoadingQueueFields) {
      // Nothing is wrong with the form yet, so no field can explain why it was not saved.
      showSnackbar({
        kind: 'warning',
        isLowContrast: false,
        title: t('queueFieldsLoading', 'The queue is still loading'),
        subtitle: t('queueFieldsLoadingMessage', 'Nothing was saved. Wait a few seconds and try again.'),
      });
      return false;
    }

    setShowValidationErrors(!isValid);
    return isValid;
  }, [isLoadingQueueFields, isValid, t]);

  const onSubmit = useCallback(
    async (visit?: Visit) => {
      if (!onBeforeVisitSave()) {
        throw new Error('Queue fields are incomplete.');
      }

      const resolvedPatientUuid = visit?.patient?.uuid ?? patientUuid;
      if (selectedQueueLocation && selectedService && priority && status && resolvedPatientUuid) {
        try {
          if (requireActiveSisFinancing) {
            if (!visit?.uuid) {
              throw Object.assign(new Error('A persisted visit is required to validate SIS financing.'), {
                code: TRIAGE_SIS_FINANCING_REQUIRED,
              });
            }
            const visitInsurance = await fetchVisitInsurance(visit.uuid);
            if (!isTriageFinancingEligible(getSisFinancingState(visitInsurance))) {
              throw Object.assign(new Error('The visit does not have active SIS financing.'), {
                code: TRIAGE_SIS_FINANCING_REQUIRED,
              });
            }
          }

          const createQueueEntry = visit
            ? postQueueEntry(
                visit.uuid,
                selectedService,
                resolvedPatientUuid,
                priority,
                status,
                sortWeight,
                selectedQueueLocation,
                visitQueueNumberAttributeUuid,
                visit.startDatetime,
              )
            : postQueueEntryWithoutVisit(selectedService, resolvedPatientUuid, priority, status, sortWeight);

          await createQueueEntry;
          showSnackbar({
            kind: 'success',
            isLowContrast: true,
            title: t('addedPatientToQueue', 'Added patient to queue'),
            subtitle: t('queueEntryAddedSuccessfully', 'Queue entry added successfully'),
          });
          memoMutateQueueEntries();
          return await onQueueEntryAdded?.();
        } catch (error) {
          showSnackbar({
            title: t('queueEntryError', 'No se pudo agregar el paciente a la cola'),
            kind: 'error',
            isLowContrast: false,
            subtitle: getCompatibleUserFacingErrorMessage(
              error,
              t('queueEntryActionErrorMessage', 'No se pudo completar la acción de cola. Intente nuevamente.'),
              {
                codeMessages: {
                  [ACTIVE_QUEUE_ENTRY_CONFLICT]: t(
                    'activeQueueEntryForAnotherVisit',
                    'El paciente ya tiene una entrada activa en esta cola asociada a otra consulta.',
                  ),
                  [ACTIVE_VISIT_QUEUE_CONFLICT]: t(
                    'activeVisitInAnotherQueue',
                    'La consulta ya tiene una entrada activa en otra cola. Transicione o finalice esa entrada antes de seleccionar otra cola.',
                  ),
                  [MULTIPLE_ACTIVE_VISIT_QUEUE_ENTRIES]: t(
                    'multipleActiveQueueEntriesForVisit',
                    'La consulta tiene más de una entrada activa en cola. Regularice las entradas antes de continuar.',
                  ),
                  [QUEUE_ENTRY_CREATION_UNVERIFIED]: t(
                    'queueEntryCreationUnverified',
                    'No se pudo verificar la entrada activa en la cola seleccionada. Actualice la cola antes de reintentar.',
                  ),
                  [QUEUE_TICKET_GENERATION_FAILED]: t(
                    'queueTicketGenerationFailed',
                    'No se pudo generar el número de turno. Verifique la configuración antes de reintentar.',
                  ),
                  [TRIAGE_SIS_FINANCING_REQUIRED]: t(
                    'triageSisFinancingRequired',
                    'No se puede continuar con el triaje porque esta atención no tiene financiador definido o no tiene SIS vigente (ejemplo: SIS). Derive al paciente a Caja para regularizar el pago o la cobertura.',
                  ),
                },
                logContext: 'Add patient to queue',
              },
              frameworkGetUserFacingErrorMessage,
            ),
          });
          throw error;
        }
      } else {
        return;
      }
    },
    [
      selectedQueueLocation,
      selectedService,
      priority,
      status,
      patientUuid,
      sortWeight,
      visitQueueNumberAttributeUuid,
      memoMutateQueueEntries,
      onQueueEntryAdded,
      onBeforeVisitSave,
      requireActiveSisFinancing,
      t,
    ],
  );

  useEffect(() => {
    setCallbacks({ onBeforeVisitSave, onVisitCreatedOrUpdated: onSubmit });
  }, [onBeforeVisitSave, onSubmit, setCallbacks]);

  useEffect(() => {
    if (isValid) {
      setShowValidationErrors(false);
    }
  }, [isValid]);

  useEffect(() => {
    if (selectedServiceQueueUuid) {
      setSelectedService(selectedServiceQueueUuid);
    }
  }, [selectedServiceQueueUuid]);

  useEffect(() => {
    if (selectedServiceQueueUuid || isLoadingQueues || queuesError || !selectedService) {
      return;
    }

    if (!queues.some((queue) => queueMatchesLocation(queue, selectedService))) {
      setSelectedService('');
    }
  }, [isLoadingQueues, queueMatchesLocation, queues, queuesError, selectedService, selectedServiceQueueUuid]);

  useEffect(() => {
    if (requiredQueueLocationUuid) {
      setSelectedQueueLocation(requiredQueueLocationUuid);
      return;
    }

    if (!canSelectQueueLocation) {
      setSelectedQueueLocation('');
      return;
    }

    if (selectedQueueLocation) {
      return;
    }

    const defaultLocation =
      availableQueueLocations.find((location) => location.id === sessionLocationUuid) ?? availableQueueLocations[0];
    setSelectedQueueLocation(defaultLocation?.id ?? '');
  }, [
    availableQueueLocations,
    canSelectQueueLocation,
    requiredQueueLocationUuid,
    selectedQueueLocation,
    sessionLocationUuid,
  ]);

  useEffect(() => {
    const nextPriority = priorities.some((allowedPriority) => allowedPriority.uuid === defaultPriorityConceptUuid)
      ? defaultPriorityConceptUuid
      : (priorities[0]?.uuid ?? '');

    setPriority((currentPriority) =>
      priorities.some((allowedPriority) => allowedPriority.uuid === currentPriority) ? currentPriority : nextPriority,
    );
  }, [defaultPriorityConceptUuid, priorities]);

  useEffect(() => {
    const nextStatus = statuses.some((allowedStatus) => allowedStatus.uuid === defaultStatusConceptUuid)
      ? defaultStatusConceptUuid
      : (statuses[0]?.uuid ?? '');

    setStatus((currentStatus) =>
      statuses.some((allowedStatus) => allowedStatus.uuid === currentStatus) ? currentStatus : nextStatus,
    );
  }, [defaultStatusConceptUuid, statuses]);

  return (
    <div>
      {visitRequired && !visitQueueNumberAttributeUuid && (
        <InlineNotification
          className={styles.inlineNotification}
          hideCloseButton
          kind="error"
          lowContrast
          title={t('queueTicketConfigurationMissing', 'No se configuró el atributo para generar el número de turno.')}
        />
      )}
      <section className={styles.section}>
        <div className={styles.sectionTitle}>
          {requestedUpssName ? t('upss', 'UPSS') : t('queueLocation', 'Queue UPSS')}
        </div>
        <ResponsiveWrapper>
          {isLoadingQueueLocations ? (
            <SelectSkeleton />
          ) : queueLocationsError ? (
            <InlineNotification
              className={styles.inlineNotification}
              hideCloseButton
              kind="error"
              lowContrast
              subtitle={t(
                'queueLocationsLoadErrorMessage',
                'Check your connection and try loading the queue UPSS again.',
              )}
              title={t('queueLocationsLoadErrorTitle', 'Queue UPSS could not be loaded')}
            />
          ) : !availableQueueLocations.length ? (
            <InlineNotification
              className={styles.inlineNotification}
              hideCloseButton
              kind="error"
              lowContrast
              subtitle={t('configureQueueLocations', 'Configure at least one queue UPSS to continue.')}
              title={t('noQueueLocationsConfigured', 'No queue UPSS are configured')}
            />
          ) : !isQueueLocationFixed && !canSelectQueueLocation ? (
            <InlineNotification
              className={styles.inlineNotification}
              hideCloseButton
              kind="warning"
              lowContrast
              subtitle={t(
                'queueLocationContextRequiredMessage',
                'Open this action from an appointment or queue, or ask a queue manager to select the destination.',
              )}
              title={t('queueLocationContextRequired', 'A queue UPSS is required for this workflow')}
            />
          ) : !isRequiredQueueLocationAvailable ? (
            <InlineNotification
              className={styles.inlineNotification}
              hideCloseButton
              kind="warning"
              lowContrast
              title={t('selectedQueueLocationUnavailable', 'This queue UPSS is not available')}
            />
          ) : requestedUpssName ? (
            <TextInput
              hideLabel
              id="upss"
              labelText={t('upss', 'UPSS')}
              name="upss"
              readOnly
              value={requestedUpssName}
            />
          ) : isQueueLocationFixed ? (
            <TextInput
              hideLabel
              id="queueLocation"
              labelText={t('queueLocation', 'Queue UPSS')}
              name="queueLocation"
              readOnly
              value={selectedQueueLocationName}
            />
          ) : (
            <Select
              aria-required="true"
              labelText={<RequiredFieldLabel label={t('selectQueueLocation', 'Select a queue UPSS')} />}
              id="queueLocation"
              name="queueLocation"
              invalid={showValidationErrors && !selectedQueueLocation}
              invalidText={t('required', 'Required')}
              required
              value={selectedQueueLocation}
              onChange={(event) => setSelectedQueueLocation(event.target.value)}
            >
              {!selectedQueueLocation ? (
                <SelectItem text={t('selectQueueLocation', 'Select a queue UPSS')} value="" />
              ) : null}
              {availableQueueLocations?.length > 0 &&
                availableQueueLocations.map((location) => (
                  <SelectItem key={location.id} text={location.name} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
            </Select>
          )}
        </ResponsiveWrapper>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionTitle}>{t('service', 'Service')}</div>
        {requestedServiceName ? (
          <InlineNotification
            className={styles.inlineNotification}
            hideCloseButton
            kind="info"
            lowContrast
            title={t('appointmentService', 'Servicio de la cita: {{serviceName}}', {
              serviceName: requestedServiceName,
            })}
          />
        ) : null}
        {isLoadingQueues ? (
          <SelectSkeleton />
        ) : queuesError ? (
          <InlineNotification
            className={styles.inlineNotification}
            hideCloseButton
            kind="error"
            lowContrast
            subtitle={t('queuesLoadErrorMessage', 'Check your connection and try loading the queue services again.')}
            title={t('queuesLoadErrorTitle', 'Queue services could not be loaded')}
          />
        ) : !queues?.length ? (
          <InlineNotification
            className={styles.inlineNotification}
            hideCloseButton
            kind={'error'}
            lowContrast
            subtitle={t('configureServices', 'Please configure services to continue.')}
            title={t('noServicesConfigured', 'No services configured')}
          />
        ) : !isRequiredServiceAvailable ? (
          <InlineNotification
            className={styles.inlineNotification}
            hideCloseButton
            kind="warning"
            lowContrast
            title={t('selectedServiceUnavailable', 'The selected service is not available at this UPSS')}
          />
        ) : isServiceQueueFixed ? (
          <TextInput
            hideLabel
            id="service"
            labelText={t('service', 'Service')}
            name="service"
            readOnly
            value={selectedServiceName}
          />
        ) : (
          <Select
            aria-required="true"
            labelText={<RequiredFieldLabel label={t('selectService', 'Select a service')} />}
            id="service"
            name="service"
            invalid={showValidationErrors && !selectedService}
            invalidText={t('required', 'Required')}
            required
            value={selectedService}
            onChange={(event) => setSelectedService(event.target.value)}
          >
            {!selectedService ? <SelectItem text={t('selectQueueService', 'Select a queue service')} value="" /> : null}
            {queues?.length > 0 &&
              queues.map((service) => (
                <SelectItem key={service.uuid} text={service.name} value={service.uuid}>
                  {service.name}
                </SelectItem>
              ))}
          </Select>
        )}
      </section>

      {/* Status section of the form would go here; historical version of this code can be found at
          https://github.com/openmrs/openmrs-esm-patient-management/blame/6c31e5ff2579fc89c2fd0d12c13510a1f2e913e0/packages/esm-service-queues-app/src/patient-search/visit-form-queue-fields/visit-form-queue-fields.component.tsx#L115 */}

      {selectedQueue ? (
        <section className={styles.section}>
          <div className={styles.sectionTitle}>
            {isAdmissionOnly ? (
              t('initialPriority', 'Initial priority')
            ) : (
              <RequiredFieldLabel label={t('priority', 'Priority')} />
            )}
          </div>
          {isLoadingQueues ? (
            <RadioButtonGroup id="priority-skeleton" name="priority-skeleton">
              <RadioButtonSkeleton />
              <RadioButtonSkeleton />
              <RadioButtonSkeleton />
            </RadioButtonGroup>
          ) : !priorities?.length ? (
            <InlineNotification
              className={styles.inlineNotification}
              kind={'error'}
              lowContrast
              title={t('noPrioritiesForServiceTitle', 'No priorities available')}
            >
              {t(
                'noPrioritiesForService',
                'The selected service does not have any allowed priorities. This is an error in configuration. Please contact your system administrator.',
              )}
            </InlineNotification>
          ) : isAdmissionOnly ? (
            <TextInput
              helperText={t(
                'priorityAssignedAutomatically',
                'It is assigned automatically when arrival is registered. Triage can update it after assessing the patient.',
              )}
              id="priority"
              labelText={t('automaticallyAssignedPriority', 'Automatically assigned priority')}
              name="priority"
              readOnly
              value={selectedPriorityName}
            />
          ) : priorities.length ? (
            <RadioButtonGroup
              aria-label={t('priority', 'Priority')}
              aria-required="true"
              className={styles.radioButtonWrapper}
              id="priority"
              invalid={showValidationErrors && !priority}
              invalidText={t('required', 'Required')}
              name="priority"
              valueSelected={priority}
              onChange={(uuid) => setPriority(String(uuid))}
            >
              {priorities.map(({ uuid, display }) => (
                <RadioButton key={uuid} labelText={display} value={uuid} />
              ))}
            </RadioButtonGroup>
          ) : null}
        </section>
      ) : null}

      {selectedQueue && !isLoadingQueues && !statuses.length ? (
        <section className={styles.section}>
          <div className={styles.sectionTitle}>{t('status', 'Status')}</div>
          <InlineNotification
            className={styles.inlineNotification}
            kind={'error'}
            lowContrast
            title={t('noStatusesForServiceTitle', 'No statuses available')}
          >
            {t(
              'noStatusesForService',
              'The selected service does not have any allowed statuses. This is an error in configuration. Please contact your system administrator.',
            )}
          </InlineNotification>
        </section>
      ) : null}
    </div>
  );
};

export default QueueFields;
