/**
 * Assigns the priority of a patient, from I to V, or changes it later.
 *
 * The professional in charge decides. The vital signs of triage and the reason for the visit only
 * suggest a priority, always with the reasons for it, and choosing a less urgent one needs an explanation.
 */

import {
  Button,
  InlineLoading,
  InlineNotification,
  ModalBody,
  ModalFooter,
  ModalHeader,
  SkeletonText,
  TextInput,
} from '@carbon/react';
import { formatDatetime, getUserFacingErrorMessage, parseDate, showSnackbar, useConfig } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PatientSummary } from '../components/patient-summary.component';
import type { Config } from '../config-schema';
import PrioritySelector from '../emergency-workflow/components/priority-selector.component';
import VisitReasonField from '../emergency-workflow/components/visit-reason-field.component';
import { getProblemPriority, getProblemsForPatient } from '../emergency-workflow/triage-problems';
import {
  calculateTriagePriority,
  getMostUrgent,
  isLessUrgent,
  type TriageFindingCode,
  type TriagePriority,
  validateTriageComplete,
} from '../emergency-workflow/utils';
import {
  EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED,
  EMERGENCY_QUEUE_ENTRY_TRANSITION_UNVERIFIED,
  type EmergencyQueueEntry,
  transitionEmergencyQueueEntry,
  useMutateEmergencyQueueEntries,
} from '../resources/emergency.resource';
import { type MeasuredSign, useTriageVitals } from '../resources/triage-vitals.resource';
import { getAgeInMonths } from '../utils/patient-age';
import { getVisitReason, maxExplanationLength, toPriorityComment } from '../utils/priority-comment';
import { getAssignedPriority, getPriorityConfigByLevel } from '../utils/priority-helpers';
import { isBeforeAttention } from '../utils/stage';
import styles from './assign-priority.modal.scss';

const measuredSigns: Array<MeasuredSign> = [
  'systolicBp',
  'diastolicBp',
  'heartRate',
  'respiratoryRate',
  'oxygenSaturation',
  'temperature',
  'glasgowComaScale',
];

interface AssignPriorityModalProps {
  closeModal: () => void;
  queueEntry: EmergencyQueueEntry;
}

const AssignPriorityModal: React.FC<AssignPriorityModalProps> = ({ closeModal, queueEntry }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();
  const { earlierTimes, hasFailed, isLoading, recordedAt, vitals } = useTriageVitals(queueEntry.visit?.uuid);

  const needsTriage = isBeforeAttention(queueEntry, config);
  const currentPriority = getAssignedPriority(queueEntry, config);
  const { birthdate, gender } = queueEntry.patient.person ?? {};
  const ageInMonths = getAgeInMonths(birthdate);
  const problems = useMemo(
    () => getProblemsForPatient(config.triageProblems, { ageInMonths, gender }),
    [ageInMonths, config.triageProblems, gender],
  );

  const [reason, setReason] = useState(() => getVisitReason(queueEntry.priorityComment));
  const [chosenPriority, setChosenPriority] = useState<TriagePriority | null>(null);
  const [explanation, setExplanation] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  const assessment = calculateTriagePriority(vitals, ageInMonths ?? undefined);
  const vitalsPriority = assessment.findings.length > 0 ? assessment.priority : null;
  const problemPriority = getProblemPriority(problems, reason);
  const suggestedPriority = getMostUrgent([vitalsPriority, problemPriority]);
  // Nothing less urgent than what the patient already has is chosen without a person deciding it.
  const expectedPriority = getMostUrgent([suggestedPriority, currentPriority]);
  const priority = chosenPriority ?? expectedPriority;

  const needsExplanation = isLessUrgent(priority, expectedPriority);
  const hasTried = failedAttempts > 0;
  const isReasonMissing = !reason.trim() && priority !== 'I';
  const isExplanationMissing = needsExplanation && !explanation.trim();

  const formRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The first field with a message may be out of sight.
    if (failedAttempts > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"] input')?.focus();
    }
  }, [failedAttempts]);

  const signLabels: Record<MeasuredSign, string> = {
    systolicBp: t('systolicBp', 'Presión sistólica (mmHg)'),
    diastolicBp: t('diastolicBp', 'Presión diastólica (mmHg)'),
    heartRate: t('heartRate', 'Frecuencia cardíaca (lpm)'),
    respiratoryRate: t('respiratoryRate', 'Frecuencia respiratoria (rpm)'),
    oxygenSaturation: t('oxygenSaturation', 'Saturación O₂ (%)'),
    temperature: t('temperature', 'Temperatura (°C)'),
    glasgowComaScale: t('glasgow', 'Escala de Glasgow'),
  };
  /** When a sign was measured, if it was not with the last ones. */
  const getEarlierTime = (sign: MeasuredSign) => {
    const time = earlierTimes[sign];
    return time && t('measuredAt', 'Medido: {{datetime}}', { datetime: formatDatetime(parseDate(time)) });
  };
  const describeFinding = (code: TriageFindingCode) => {
    switch (code) {
      case 'news2':
        return t('severalAlteredSigns', 'Varios signos alterados (NEWS2: {{score}})', {
          score: assessment.news2Score,
        });
      case 'consciousness':
        return t('alteredConsciousness', 'Conciencia alterada');
      default:
        return [`${signLabels[code]}: ${vitals[code]}`, getEarlierTime(code)].filter(Boolean).join('. ');
    }
  };
  const findings = vitalsPriority === suggestedPriority ? assessment.findings.map(({ code }) => code) : [];
  const suggestionReasons = [
    ...(suggestedPriority && problemPriority === suggestedPriority ? [reason.trim()] : []),
    ...findings.map(describeFinding),
  ];
  const recordedSigns = measuredSigns.filter((sign) => vitals[sign] != null);
  const { missingFields } = validateTriageComplete(vitals);

  const save = async () => {
    const newPriority = priority && getPriorityConfigByLevel(priority, config.priorityConfigs)?.conceptUuid;
    if (!newPriority || isReasonMissing || isExplanationMissing) {
      setFailedAttempts((attempts) => attempts + 1);
      return;
    }

    setIsSaving(true);
    try {
      await transitionEmergencyQueueEntry({
        queueEntryToTransition: queueEntry.uuid,
        newPriority,
        newPriorityComment: toPriorityComment(
          reason,
          needsExplanation
            ? `${t('lessUrgentThan', 'Menos urgente que Prioridad {{priority}}', { priority: expectedPriority })}: ${explanation}`
            : '',
        ),
        // Whoever is already being attended stays so.
        ...(needsTriage && {
          newQueue: config.emergencyAttentionQueueUuid,
          newStatus: config.queueStatuses.waitingUuid,
        }),
      });
      showSnackbar({
        kind: 'success',
        title: needsTriage
          ? t('patientMovedToAttentionQueueWithPriority', 'Paciente enviado a atención con prioridad {{priority}}', {
              priority,
            })
          : t('prioritySaved', 'Prioridad {{priority}} guardada', { priority }),
      });
      closeModal();
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: t('priorityNotSaved', 'No se guardó la prioridad'),
        subtitle: getUserFacingErrorMessage(error, t('tryAgain', 'Intente nuevamente.'), {
          codeMessages: {
            [EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED]: t(
              'patientAlreadyMoved',
              'Otra persona ya movió o atendió a este paciente. Revise la lista.',
            ),
            [EMERGENCY_QUEUE_ENTRY_TRANSITION_UNVERIFIED]: t(
              'priorityUnverified',
              'No se pudo confirmar el cambio. Revise la lista antes de repetirlo.',
            ),
          },
          logContext: 'Assign emergency priority',
        }),
      });
      if ((error as { code?: string } | null)?.code === EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED) closeModal();
    } finally {
      setIsSaving(false);
      void mutateEmergencyQueueEntries();
    }
  };

  return (
    <>
      <ModalHeader
        closeModal={closeModal}
        iconDescription={t('close', 'Cerrar')}
        title={currentPriority ? t('changePriority', 'Cambiar prioridad') : t('assignPriority', 'Asignar prioridad')}
      />
      <ModalBody>
        <div className={styles.form} ref={formRef}>
          <PatientSummary patient={queueEntry.patient} />

          {isLoading ? (
            <SkeletonText lineCount={2} paragraph />
          ) : hasFailed ? (
            <InlineNotification
              hideCloseButton
              kind="warning"
              lowContrast
              title={t('vitalsNotRead', 'No se pudieron leer los signos vitales')}
            />
          ) : recordedSigns.length > 0 ? (
            <section>
              <div className={styles.sectionHeader}>
                <h3 className={styles.heading}>{t('vitalSigns', 'Signos vitales')}</h3>
                <p className={styles.secondary}>{recordedAt && formatDatetime(parseDate(recordedAt))}</p>
              </div>
              <dl className={styles.vitals}>
                {recordedSigns.map((sign) => (
                  <div key={sign}>
                    <dt>{signLabels[sign]}</dt>
                    <dd className={classNames({ [styles.altered]: findings.includes(sign) })}>{vitals[sign]}</dd>
                    {earlierTimes[sign] && <dd className={styles.earlier}>{getEarlierTime(sign)}</dd>}
                  </div>
                ))}
              </dl>
              {missingFields.length > 0 && (
                <p className={styles.secondary}>
                  {t('missingVitals', 'Falta medir')}: {missingFields.map((sign) => signLabels[sign]).join(', ')}
                </p>
              )}
            </section>
          ) : (
            <p className={styles.secondary}>{t('noTriageVitals', 'Aún no hay signos vitales de triaje.')}</p>
          )}

          <VisitReasonField
            invalid={hasTried && isReasonMissing}
            onChange={setReason}
            problems={problems}
            value={reason}
          />

          <div aria-live="polite" className={styles.suggestion}>
            {suggestedPriority ? (
              <>
                <p className={styles.heading}>
                  {t('suggestedPriority', 'Se sugiere Prioridad {{priority}}', { priority: suggestedPriority })}
                </p>
                <ul>
                  {suggestionReasons.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>{t('noSuggestedPriority', 'Sin prioridad sugerida. Elija según su evaluación.')}</p>
            )}
          </div>

          <PrioritySelector invalid={hasTried && !priority} onChange={setChosenPriority} value={priority} />

          {needsExplanation && (
            <TextInput
              id="less-urgent-priority-explanation"
              invalid={hasTried && isExplanationMissing}
              invalidText={t('writeExplanation', 'Escriba por qué.')}
              labelText={t('whyLessUrgent', '¿Por qué elige una prioridad menos urgente?')}
              maxLength={maxExplanationLength}
              onChange={(event) => setExplanation(event.target.value)}
              value={explanation}
            />
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button disabled={isSaving} kind="secondary" onClick={closeModal}>
          {t('notNow', 'Ahora no')}
        </Button>
        <Button disabled={isSaving} onClick={save}>
          {isSaving ? (
            <InlineLoading description={t('saving', 'Guardando...')} />
          ) : needsTriage ? (
            t('sendToAttention', 'Enviar a atención')
          ) : (
            t('savePriority', 'Guardar prioridad')
          )}
        </Button>
      </ModalFooter>
    </>
  );
};

export default AssignPriorityModal;
