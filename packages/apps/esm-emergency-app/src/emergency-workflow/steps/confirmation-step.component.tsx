import { Button, InlineNotification } from '@carbon/react';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PatientSummary } from '../../components/patient-summary.component';
import { type WorkflowState } from '../types';
import styles from './confirmation-step.component.scss';

interface ConfirmationStepProps {
  workflowState: WorkflowState;
  onRegisterAnother: () => void;
  onClose: () => void;
}

/** Says where the patient went once the arrival is registered. */
const ConfirmationStep: React.FC<ConfirmationStepProps> = ({ workflowState, onRegisterAnother, onClose }) => {
  const { t } = useTranslation();
  const isDirectEmergency = workflowState.initialClassification === 'emergency';
  const containerRef = useRef<HTMLDivElement>(null);

  // The button that was pressed is no longer there.
  useEffect(() => containerRef.current?.focus(), []);

  return (
    <div className={styles.container} ref={containerRef} tabIndex={-1}>
      <InlineNotification
        className={styles.notification}
        hideCloseButton
        kind="success"
        lowContrast
        subtitle={
          isDirectEmergency
            ? t('emergencyDirectAttentionSubtitle', 'Prioridad I. Complete el triaje durante la atención.')
            : t('patientAddedToQueueSubtitle', 'Su prioridad se asigna en el triaje.')
        }
        title={
          isDirectEmergency
            ? t('emergencyDirectAttention', 'Paciente enviado a atención inmediata')
            : t('patientAddedToQueue', 'Paciente agregado a la cola de triaje')
        }
      />
      {workflowState.patientData && <PatientSummary patient={workflowState.patientData} />}
      <div className={styles.actions}>
        <Button kind="secondary" onClick={onRegisterAnother}>
          {t('registerAnotherPatient', 'Registrar otro paciente')}
        </Button>
        <Button onClick={onClose}>{t('closeAndReturn', 'Cerrar y volver a la cola')}</Button>
      </div>
    </div>
  );
};

export default ConfirmationStep;
