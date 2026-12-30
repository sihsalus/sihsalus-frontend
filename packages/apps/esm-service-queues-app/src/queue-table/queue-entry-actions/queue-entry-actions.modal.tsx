import {
  Button,
  Checkbox,
  ContentSwitcher,
  InlineNotification,
  ModalBody,
  ModalFooter,
  ModalHeader,
  RadioButton,
  RadioButtonGroup,
  Select,
  SelectItem,
  Stack,
  Switch,
  TextArea,
  TimePicker,
  TimePickerSelect,
} from '@carbon/react';
import { type FetchResponse, OpenmrsDatePicker, showSnackbar } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { queueEntryCommentMaxLength, time12HourFormatRegexPattern } from '../../constants';
import { type amPm, convertTime12to24 } from '../../helpers/time-helpers';
import { useMutateQueueEntries } from '../../hooks/useQueueEntries';
import { useQueues } from '../../hooks/useQueues';
import { type QueueEntry } from '../../types';
import { getUserFacingQueueErrorMessage } from '../../modals/queue-entry-error.utils';

import styles from './queue-entry-actions.scss';

interface QueueEntryActionModalProps {
  queueEntry: QueueEntry;
  closeModal: () => void;
  modalParams: ModalParams;
}

interface FormState {
  selectedQueue: string;
  selectedPriority: string;
  selectedStatus: string;
  prioritycomment: string;
  modifyDefaultTransitionDateTime: boolean;
  transitionDate: Date | null; // null while the date picker is empty
  transitionTime: string;
  transitionTimeFormat: amPm;
}

interface ModalParams {
  modalTitle: string;
  modalInstruction: string;
  submitButtonText: string;
  submitSuccessTitle: string;
  submitSuccessText: string;
  submitFailureTitle: string;
  submitAction: (queueEntry: QueueEntry, formState: FormState) => Promise<FetchResponse<any>>;
  disableSubmit: (queueEntry, formState) => boolean;
  isTransition: boolean; // is transition or edit?
}

// Modal for performing a queue entry action that requires additional form fields / inputs from user
// Used by EditQueueEntryModal and TransitionQueueEntryModal
export const QueueEntryActionModal: React.FC<QueueEntryActionModalProps> = ({
  queueEntry,
  closeModal,
  modalParams,
}) => {
  const { t } = useTranslation();
  const { mutateQueueEntries } = useMutateQueueEntries();
  const {
    modalTitle,
    modalInstruction,
    submitButtonText,
    submitSuccessTitle,
    submitSuccessText,
    submitFailureTitle,
    submitAction,
    disableSubmit,
    isTransition,
  } = modalParams;

  const initialTransitionDate = isTransition ? new Date() : new Date(queueEntry.startedAt);
  const [formState, setFormState] = useState<FormState>({
    selectedQueue: queueEntry.queue.uuid,
    selectedPriority: queueEntry.priority.uuid,
    selectedStatus: queueEntry.status.uuid,
    prioritycomment: queueEntry.priorityComment ?? '',
    modifyDefaultTransitionDateTime: false,
    transitionDate: initialTransitionDate,
    transitionTime: dayjs(initialTransitionDate).format('hh:mm'),
    transitionTimeFormat: dayjs(initialTransitionDate).hour() < 12 ? 'AM' : 'PM',
  });
  const { queues } = useQueues();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isCommentTooLong = formState.prioritycomment.length > queueEntryCommentMaxLength;

  const selectedQueue = queues.find((q) => q.uuid === formState.selectedQueue);

  const statuses = selectedQueue?.allowedStatuses;
  const hasNoStatusesConfigured = selectedQueue && statuses.length === 0;
  const priorities = selectedQueue?.allowedPriorities;
  const hasNoPrioritiesConfigured = selectedQueue && priorities.length === 0;

  const setSelectedQueueUuid = (selectedQueueUuid: string) => {
    const newSelectedQueue = queues.find((q) => q.uuid === selectedQueueUuid);
    const { allowedStatuses, allowedPriorities } = newSelectedQueue;
    const newQueueHasCurrentStatus = allowedStatuses.find((s) => s.uuid === formState.selectedStatus);
    const newQueueHasCurrentPriority = allowedPriorities.find((s) => s.uuid === formState.selectedPriority);
    setFormState({
      ...formState,
      selectedQueue: selectedQueueUuid,
      selectedStatus: newQueueHasCurrentStatus ? formState.selectedStatus : allowedStatuses[0]?.uuid,
      selectedPriority: newQueueHasCurrentPriority ? formState.selectedPriority : allowedPriorities[0]?.uuid,
    });
  };

  const setSelectedPriorityUuid = (selectedPriorityUuid: string) => {
    setFormState({ ...formState, selectedPriority: selectedPriorityUuid });
  };

  const setSelectedStatusUuid = (selectedStatusUuid: string) => {
    setFormState({ ...formState, selectedStatus: selectedStatusUuid });
  };

  const setPriorityComment = (prioritycomment: string) => {
    setFormState({ ...formState, prioritycomment });
  };

  const setTransitionDate = (transitionDate: Date | null) => {
    setFormState({ ...formState, transitionDate });
  };

  const setTransitionTime = (transitionTime: string) => {
    setFormState({ ...formState, transitionTime });
  };

  const setTransitionTimeFormat = (transitionTimeFormat: amPm) => {
    setFormState({ ...formState, transitionTimeFormat });
  };

  const setModifyDefaultTransitionDateTime = (modifyDefaultTransitionDateTime) => {
    setFormState({ ...formState, modifyDefaultTransitionDateTime });
  };

  const submitForm = (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    submitAction(queueEntry, formState)
      .then(({ status }) => {
        if (status === 200) {
          showSnackbar({
            isLowContrast: true,
            title: submitSuccessTitle,
            kind: 'success',
            subtitle: submitSuccessText,
          });
          mutateQueueEntries();
          closeModal();
        } else {
          throw new Error(t('unexpectedServerResponse', 'Unexpected Server Response'));
        }
      })
      .catch((error) => {
        showSnackbar({
          title: submitFailureTitle,
          kind: 'error',
          subtitle: getUserFacingQueueErrorMessage(
            error,
            t('queueEntryActionErrorMessage', 'The queue action could not be completed. Please try again.'),
            'Submit legacy queue entry action',
            t('invalidSubmission', 'La solicitud no es válida.'),
          ),
        });
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  };

  const isTransitionDateMissing = formState.modifyDefaultTransitionDateTime && !formState.transitionDate;

  // non-null if the selected date+time is invalid
  const timeInvalidMessage = useMemo(() => {
    if (!formState.transitionDate) {
      return null; // reported by the date picker; new Date(null) would be 1970
    }
    const now = new Date();
    const startAtDate = new Date(formState.transitionDate);
    const [hour, minute] = convertTime12to24(formState.transitionTime, formState.transitionTimeFormat);
    startAtDate.setHours(hour, minute, 0, 0);

    const previousQueueEntryStartTimeStr = queueEntry.previousQueueEntry?.startedAt;
    const previousQueueEntryStartTime = previousQueueEntryStartTimeStr
      ? new Date(previousQueueEntryStartTimeStr)
      : null;

    if (startAtDate > now) {
      return t('timeCannotBeInFuture', 'Time cannot be in the future');
    }
    if (startAtDate <= previousQueueEntryStartTime) {
      return t(
        'timeCannotBePriorToPreviousQueueEntry',
        'Time cannot be before start of previous queue entry: {{time}}',
        {
          time: previousQueueEntryStartTime.toLocaleString(),
          interpolation: { escapeValue: false },
        },
      );
    }
    return null;
  }, [
    formState.transitionDate,
    formState.transitionTime,
    formState.transitionTimeFormat,
    queueEntry.previousQueueEntry?.startedAt,
    t,
  ]);

  const selectedPriorityIndex = priorities?.findIndex((p) => p.uuid === formState.selectedPriority);

  return (
    <>
      <ModalHeader className={styles.modalHeader} closeModal={closeModal} title={modalTitle} />
      <ModalBody>
        <div className={styles.queueEntryActionModalBody}>
          <Stack gap={4}>
            <h5>{queueEntry.display}</h5>
            <p>{modalInstruction}</p>
            <section className={styles.section}>
              <div className={styles.sectionTitle}>{t('serviceQueue', 'Service queue')}</div>
              <Select
                labelText={t('selectQueue', 'Select a queue')}
                id="queue"
                invalidText={t('required', 'Required')}
                value={formState.selectedQueue}
                onChange={(event) => setSelectedQueueUuid(event.target.value)}
              >
                {queues?.map(({ uuid, display, location }) => (
                  <SelectItem
                    key={uuid}
                    text={
                      uuid === queueEntry.queue.uuid
                        ? t('currentValueFormatted', '{{value}} (Current)', {
                            value: `${display} - ${location?.display}`,
                            interpolation: { escapeValue: false },
                          })
                        : `${display} - ${location?.display}`
                    }
                    value={uuid}
                  />
                ))}
              </Select>
            </section>

            <section>
              <div className={styles.sectionTitle}>{t('queueStatus', 'Queue status')}</div>
              {hasNoStatusesConfigured ? (
                <InlineNotification
                  kind={'error'}
                  lowContrast
                  subtitle={t('configureStatus', 'Please configure status to continue.')}
                  title={t('noStatusConfigured', 'No status configured')}
                />
              ) : (
                <RadioButtonGroup
                  name="status"
                  valueSelected={formState.selectedStatus}
                  onChange={(uuid) => {
                    setSelectedStatusUuid(String(uuid));
                  }}
                >
                  {statuses?.map(({ uuid, display }) => (
                    <RadioButton
                      key={uuid}
                      name={display}
                      labelText={
                        uuid === queueEntry.status.uuid
                          ? t('currentValueFormatted', '{{value}} (Current)', {
                              value: display,
                              interpolation: { escapeValue: false },
                            })
                          : display
                      }
                      value={uuid}
                    />
                  ))}
                </RadioButtonGroup>
              )}
            </section>

            <section className={styles.section}>
              <div className={styles.sectionTitle}>{t('queuePriority', 'Queue priority')}</div>
              {hasNoPrioritiesConfigured ? (
                <InlineNotification
                  className={styles.inlineNotification}
                  kind={'error'}
                  lowContrast
                  subtitle={t('configurePriorities', 'Please configure priorities to continue.')}
                  title={t('noPrioritiesConfigured', 'No priorities configured')}
                />
              ) : (
                <ContentSwitcher
                  size="sm"
                  selectedIndex={selectedPriorityIndex}
                  onChange={(event) => {
                    setSelectedPriorityUuid(String(event.name));
                  }}
                >
                  {priorities?.map(({ uuid, display }) => (
                    <Switch
                      role="radio"
                      aria-checked={uuid === formState.selectedPriority}
                      name={uuid}
                      text={
                        uuid === queueEntry.priority.uuid
                          ? t('currentValueFormatted', '{{value}} (Current)', {
                              value: display,
                              interpolation: { escapeValue: false },
                            })
                          : display
                      }
                      key={uuid}
                      value={uuid}
                    />
                  ))}
                </ContentSwitcher>
              )}
            </section>

            <section className={styles.section}>
              <div className={styles.sectionTitle}>{t('priorityComment', 'Priority comment')}</div>
              <TextArea
                labelText=""
                value={formState.prioritycomment}
                onChange={(e) => setPriorityComment(e.target.value)}
                placeholder={t('enterCommentHere', 'Enter comment here')}
                maxLength={queueEntryCommentMaxLength}
                invalid={isCommentTooLong}
                invalidText={t('queueEntryCommentTooLong', 'El comentario no puede superar los {{count}} caracteres.', {
                  count: queueEntryCommentMaxLength,
                })}
                helperText={t('queueEntryCommentLimit', 'Máximo {{count}} caracteres.', {
                  count: queueEntryCommentMaxLength,
                })}
              />
            </section>

            {!isTransition && (
              <section className={styles.section}>
                <div className={styles.sectionTitle}>{t('queueEntryStartTime', 'Queue entry start time')}</div>
                <Checkbox
                  labelText={t('modifyDefaultValue', 'Modify default value')}
                  id={'modifyTransitionTime'}
                  checked={formState.modifyDefaultTransitionDateTime}
                  onChange={(_, { checked }) => {
                    setModifyDefaultTransitionDateTime(checked);
                  }}
                />
                <div className={styles.dateTimeFields}>
                  <OpenmrsDatePicker
                    value={formState.transitionDate}
                    maxDate={new Date()}
                    onChange={setTransitionDate}
                    id="datePickerInput"
                    data-testid="datePickerInput"
                    labelText={t('date', 'Date')}
                    isDisabled={!formState.modifyDefaultTransitionDateTime}
                    invalid={isTransitionDateMissing}
                    invalidText={isTransitionDateMissing ? t('required', 'Required') : undefined}
                  />

                  <TimePicker
                    id="transitionTime"
                    labelText={t('time', 'Time')}
                    onChange={(event) => setTransitionTime(event.target.value)}
                    pattern={time12HourFormatRegexPattern}
                    value={formState.transitionTime}
                    invalid={timeInvalidMessage != null}
                    invalidText={timeInvalidMessage}
                    disabled={!formState.modifyDefaultTransitionDateTime}
                  >
                    <TimePickerSelect
                      id="visitStartTimeSelect"
                      onChange={(event) => setTransitionTimeFormat(event.target.value as amPm)}
                      value={formState.transitionTimeFormat}
                      aria-label={t('time', 'Time')}
                    >
                      <SelectItem value="AM" text="AM" />
                      <SelectItem value="PM" text="PM" />
                    </TimePickerSelect>
                  </TimePicker>
                </div>
              </section>
            )}
          </Stack>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          disabled={isSubmitting || isCommentTooLong || isTransitionDateMissing || disableSubmit(queueEntry, formState)}
          onClick={submitForm}
        >
          {submitButtonText}
        </Button>
      </ModalFooter>
    </>
  );
};

export default QueueEntryActionModal;
