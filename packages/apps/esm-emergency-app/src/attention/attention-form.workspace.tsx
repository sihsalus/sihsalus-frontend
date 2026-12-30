/**
 * What a professional writes about a patient of the emergency service: the first note, with what NTS 139-MINSA
 * (Anexo 7) asks for, one for each evolution and, in any of them, the exit. The patient stays in the list until
 * the exit is recorded.
 */

import { Button, ButtonSet, Form, InlineLoading, InlineNotification, Link } from '@carbon/react';
import { Add, Launch } from '@carbon/react/icons';
import {
  attach,
  ExtensionSlot,
  getUserFacingErrorMessage,
  navigate,
  showSnackbar,
  useConfig,
  userHasAccess,
  useSession,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { DECEASED_PATIENT_OPERATION_BLOCKED } from '@openmrs/esm-patient-common-lib';
import React, { useMemo, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { PatientSummary } from '../components/patient-summary.component';
import { PriorityTag } from '../components/priority-tag.component';
import type { Config } from '../config-schema';
import { vitalsEditPrivilege, WORKSPACES } from '../constants';
import { usePriorityDisplay } from '../hooks/usePriorityDisplay';
import { type EmergencyQueueEntry, useMutateEmergencyQueueEntries } from '../resources/emergency.resource';
import { getVisitReason } from '../utils/priority-comment';
import { hasAttentionRecord } from '../utils/visit-records';
import {
  recordExit,
  saveAttentionNote,
  UnconfirmedNoteError,
  useAttentionNotes,
  VisitEndedError,
} from './attention.resource';
import type { AttentionFormValues } from './attention-form.types';
import styles from './attention-form.workspace.scss';
import {
  type AttentionNote,
  conditionByDestination,
  type Destination,
  destinationTexts,
  type NewNoteEncounter,
  type NoteContent,
  type NoteDiagnosis,
  noteTexts,
  toNoteEncounter,
} from './attention-note';
import DiagnosesField from './diagnoses-field.component';
import ExitFields, { hasInstructions } from './exit-fields.component';
import NoteTextField from './note-text-field.component';
import PreviousNotes from './previous-notes.component';
import { useNoteLabels } from './useNoteLabels';
import { useNoteSections } from './useNoteSections';

const vitalsSlot = 'emergency-attention-vitals-slot';
attach(vitalsSlot, 'patient-vitals-info');

type AttentionFormWorkspaceProps = Workspace2DefinitionProps<{ queueEntry: EmergencyQueueEntry }>;

const AttentionFormWorkspace: React.FC<AttentionFormWorkspaceProps> = ({
  closeWorkspace,
  launchChildWorkspace,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const { queueEntry } = workspaceProps;
  const { data: notes, error, mutate } = useAttentionNotes(queueEntry.patient.uuid, queueEntry.visit?.uuid);

  if (notes || error) {
    return (
      <AttentionForm
        closeWorkspace={closeWorkspace}
        key={queueEntry.visit.uuid}
        launchChildWorkspace={launchChildWorkspace}
        notes={notes}
        onReadNotes={() => void mutate()}
        queueEntry={queueEntry}
      />
    );
  }

  return (
    <Workspace2 title={t('emergencyAttention', 'Atención de emergencia')}>
      <div className={styles.container}>
        {queueEntry.visit ? (
          <InlineLoading description={t('loading', 'Cargando...')} />
        ) : (
          <InlineNotification
            hideCloseButton
            kind="error"
            lowContrast
            title={t('noVisitFound', 'No se encontró una consulta activa para este paciente')}
          />
        )}
      </div>
    </Workspace2>
  );
};

interface AttentionFormProps extends Pick<AttentionFormWorkspaceProps, 'closeWorkspace' | 'launchChildWorkspace'> {
  /** The notes of the visit, the last one first, unless they could not be read. */
  notes?: Array<AttentionNote>;
  onReadNotes: () => void;
  queueEntry: EmergencyQueueEntry;
}

/** What the professional has decided to save. It does not change between one try and the next one. */
interface Attempt {
  destination: Destination | '';
  note: NewNoteEncounter;
  /** Whether the server may have the note, or has it and only the exit is missing. */
  status: 'new' | 'unconfirmed' | 'saved';
}

function haveSameDiagnoses(left: Array<NoteDiagnosis>, right: Array<NoteDiagnosis>) {
  return (
    left.length === right.length &&
    left.every(({ conceptUuid, type }, index) => {
      const other = right[index];
      return conceptUuid === other.conceptUuid && type === other.type;
    })
  );
}

const AttentionForm: React.FC<AttentionFormProps> = ({
  closeWorkspace,
  launchChildWorkspace,
  notes,
  onReadNotes,
  queueEntry,
}) => {
  const { t } = useTranslation();
  const labels = useNoteLabels();
  const config = useConfig<Config>();
  const session = useSession();
  const getPriorityDisplay = usePriorityDisplay();
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();
  const { patient, visit } = queueEntry;
  const provider = session?.currentProvider;
  const canCodeDiagnoses = userHasAccess('Edit Diagnoses', session?.user);
  const chartUrl = `${globalThis.getOpenmrsSpaBase()}patient/${patient.uuid}/chart/Patient%20Summary`;

  // If the notes are read later, the form does not change under whoever is already writing.
  const [isFirstNote] = useState(() => (notes ? notes.length === 0 : !hasAttentionRecord(queueEntry, config)));
  const [lastDiagnoses] = useState(() => ({
    coded: notes?.find(({ diagnoses }) => diagnoses.length > 0)?.diagnoses ?? [],
    text: notes?.find(({ texts }) => texts.diagnoses)?.texts.diagnoses ?? '',
  }));

  const form = useForm<AttentionFormValues>({
    defaultValues: {
      condition: '',
      destination: '',
      diagnoses: canCodeDiagnoses ? lastDiagnoses.coded : [],
      isLeaving: false,
      texts: {
        ...(Object.fromEntries(noteTexts.map((name) => [name, ''])) as AttentionFormValues['texts']),
        diagnoses: canCodeDiagnoses ? '' : lastDiagnoses.text,
        visitReason: isFirstNote ? getVisitReason(queueEntry.priorityComment) : '',
      },
    },
  });
  const { formState, handleSubmit, watch } = form;
  const isLeaving = watch('isLeaving');

  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const isLocked = isSaving || Boolean(attempt);

  const hadDiagnoses = canCodeDiagnoses ? lastDiagnoses.coded.length > 0 : Boolean(lastDiagnoses.text);
  const isDiagnosisRequired = isFirstNote || isLeaving || hadDiagnoses;
  const { afterDiagnoses, beforeDiagnoses } = useNoteSections(isFirstNote);

  const birthDate = patient.person?.birthdate;
  const vitalsState = useMemo(
    () => ({ hideLinks: true, patient: { id: patient.uuid, birthDate }, patientUuid: patient.uuid }),
    [birthDate, patient.uuid],
  );
  const openVitalsForm = () =>
    void launchChildWorkspace(WORKSPACES.ATTENTION_VITALS_FORM, {
      locationUuid: config.emergencyLocationUuid,
      patientUuid: patient.uuid,
      showFields: ['glasgowComaScale'],
    });

  const getContent = ({ condition, diagnoses, texts }: AttentionFormValues, destination: Destination | '') => {
    const content: NoteContent = {
      // The final diagnoses are those of the last note that has them, so they are not written again if they are the same.
      diagnoses: haveSameDiagnoses(diagnoses, lastDiagnoses.coded) ? [] : diagnoses,
      texts: {
        ...texts,
        destination: destination && destinationTexts[destination],
        diagnoses: texts.diagnoses === lastDiagnoses.text ? '' : texts.diagnoses,
        dischargeInstructions: hasInstructions(destination) ? texts.dischargeInstructions : '',
        referralFacility: destination === 'referral' ? texts.referralFacility : '',
      },
    };
    const exitCondition = destination === 'discharge' ? condition : destination && conditionByDestination[destination];
    if (exitCondition) content.condition = exitCondition;
    return content;
  };

  const createAttempt = (values: AttentionFormValues): Attempt => {
    const destination = values.isLeaving ? values.destination : '';
    const context = { patientUuid: patient.uuid, providerUuid: provider.uuid, visitUuid: visit.uuid };
    return {
      destination,
      note: toNoteEncounter(uuidv4(), getContent(values, destination), context, config),
      status: 'new',
    };
  };

  const showSaved = (destination: Attempt['destination']) => {
    const name = patient.person?.display || patient.display;
    showSnackbar({
      kind: 'success',
      subtitle: destination ? `${name} · ${labels.destinations[destination]}` : name,
      title: destination ? t('exitRecorded', 'Salida registrada') : t('noteSaved', 'Nota guardada'),
      ...(destination === 'death' && {
        actionButtonLabel: t('recordDeath', 'Registrar fallecimiento'),
        onActionButtonClick: () => navigate({ to: chartUrl }),
      }),
    });
  };

  const getNotice = (cause: unknown, status: Attempt['status']) => {
    const getMessage = () => {
      if (status === 'saved') {
        return t('exitNotRecorded', 'La nota se guardó, pero el paciente sigue en la lista. Reintente la salida.');
      }
      if (status === 'unconfirmed') {
        return t(
          'noteNotConfirmed',
          'Se perdió la conexión y no se sabe si la nota se guardó. Reintente: no se guardará dos veces.',
        );
      }
      if (cause instanceof VisitEndedError) {
        return t(
          'visitAlreadyEnded',
          'Otra persona ya dio salida a este paciente y la nota no se guardó. Copie su texto antes de cerrar.',
        );
      }
      return t('noteNotSaved', 'La nota no se guardó. Su texto sigue aquí: intente otra vez.');
    };
    return getUserFacingErrorMessage(cause, getMessage(), {
      codeMessages: {
        [DECEASED_PATIENT_OPERATION_BLOCKED]: t(
          'deceasedPatientNote',
          'El paciente figura como fallecido y la nota no se guardó. Copie su texto antes de cerrar.',
        ),
      },
      logContext: 'Save emergency note',
    });
  };

  const save = async (current: Attempt) => {
    const { destination, note } = current;
    let { status } = current;
    setNotice('');
    setIsSaving(true);
    try {
      if (status !== 'saved') {
        await saveAttentionNote(note, status === 'unconfirmed');
        status = 'saved';
      }
      if (destination) await recordExit(visit, config);
      void closeWorkspace({ closeWindow: true, discardUnsavedChanges: true });
      showSaved(destination);
    } catch (cause) {
      if (status !== 'saved') status = cause instanceof UnconfirmedNoteError ? 'unconfirmed' : 'new';
      setNotice(getNotice(cause, status));
      setAttempt(status === 'new' ? null : { ...current, status });
      setIsSaving(false);
    }
    // Also after a failure: it may come from something that somebody else has changed.
    void mutateEmergencyQueueEntries();
  };

  const submit = (values: AttentionFormValues) => {
    const next = createAttempt(values);
    if (next.note.obs.length > 0) return save(next);
    form.setError(
      'texts.subjective',
      { message: t('writeEvolution', 'Escriba al menos un dato de la evolución.') },
      { shouldFocus: true },
    );
  };

  const getSaveLabel = () => {
    if (attempt) return attempt.status === 'saved' ? t('retryExit', 'Reintentar salida') : t('retry', 'Reintentar');
    return isLeaving ? t('saveNoteAndExit', 'Guardar y dar salida') : t('saveNote', 'Guardar nota');
  };

  const renderSections = (sections: typeof beforeDiagnoses) =>
    sections.map(({ fields, title }) => (
      <fieldset className={styles.section} key={title}>
        <legend className={styles.sectionTitle}>{title}</legend>
        <div className={styles.fields}>
          {fields.map((field) => (
            <NoteTextField key={field.name} readOnly={isLocked} {...field} />
          ))}
        </div>
      </fieldset>
    ));

  return (
    <Workspace2
      hasUnsavedChanges={formState.isDirty}
      title={isFirstNote ? t('emergencyAttention', 'Atención de emergencia') : t('evolutionNote', 'Nota de evolución')}
    >
      <FormProvider {...form}>
        <Form
          className={styles.form}
          noValidate
          onSubmit={
            attempt
              ? (event) => {
                  event.preventDefault();
                  void save(attempt);
                }
              : handleSubmit(submit)
          }
        >
          <div className={styles.container}>
            <div>
              <div className={styles.patientHeader}>
                <PatientSummary patient={patient} />
                <PriorityTag {...getPriorityDisplay(queueEntry)} />
              </div>
              <Link href={chartUrl} rel="noopener noreferrer" renderIcon={Launch} target="_blank">
                {t('viewChart', 'Ver historia clínica')}
              </Link>
            </div>
            <div>
              <ExtensionSlot name={vitalsSlot} state={vitalsState} />
              {userHasAccess(vitalsEditPrivilege, session?.user) && (
                <Button kind="ghost" onClick={openVitalsForm} renderIcon={Add} size="sm">
                  {t('recordVitalSigns', 'Registrar signos vitales')}
                </Button>
              )}
            </div>
            {notes?.length > 0 && <PreviousNotes notes={notes} />}
            {!notes && (
              <div>
                <InlineNotification
                  hideCloseButton
                  kind="warning"
                  lowContrast
                  title={t('previousNotesNotRead', 'No se pudieron leer las notas anteriores.')}
                />
                <Button kind="ghost" onClick={onReadNotes} size="sm">
                  {t('retry', 'Reintentar')}
                </Button>
              </div>
            )}
            {renderSections(beforeDiagnoses)}
            <fieldset className={styles.section}>
              <legend className={styles.sectionTitle}>{labels.texts.diagnoses}</legend>
              {canCodeDiagnoses ? (
                <DiagnosesField isLocked={isLocked} isRequired={isDiagnosisRequired} />
              ) : (
                <NoteTextField
                  hideLabel
                  name="diagnoses"
                  readOnly={isLocked}
                  requiredText={isDiagnosisRequired ? t('writeDiagnosis', 'Escriba el diagnóstico.') : undefined}
                />
              )}
            </fieldset>
            {renderSections(afterDiagnoses)}
            <div className={styles.exit}>
              <ExitFields isLocked={isLocked} patientUuid={patient.uuid} />
            </div>
          </div>
          {/* The buttons are always in sight, so what happens with them is too. */}
          <div className={styles.footer}>
            {notice && <InlineNotification hideCloseButton kind="error" lowContrast role="alert" title={notice} />}
            {provider && !attempt && (
              <p className={styles.author}>
                {t('noteAuthor', 'Se guardará a nombre de {{name}}.', {
                  name: (session.user?.person?.display ?? provider.identifier).trim(),
                  interpolation: { escapeValue: false },
                })}
              </p>
            )}
            {!provider && (
              <InlineNotification
                hideCloseButton
                kind="warning"
                lowContrast
                title={t(
                  'noteNeedsProvider',
                  'Su usuario no está vinculado a un profesional de salud. Pida a soporte que lo vincule para guardar notas.',
                )}
              />
            )}
            <ButtonSet className={styles.buttonSet}>
              <Button
                className={styles.button}
                disabled={isSaving}
                kind="secondary"
                onClick={() => void closeWorkspace({ closeWindow: true })}
              >
                {t('cancel', 'Cancelar')}
              </Button>
              <Button className={styles.button} disabled={isSaving || !provider} type="submit">
                {isSaving ? <InlineLoading description={t('saving', 'Guardando...')} /> : getSaveLabel()}
              </Button>
            </ButtonSet>
          </div>
        </Form>
      </FormProvider>
    </Workspace2>
  );
};

export default AttentionFormWorkspace;
