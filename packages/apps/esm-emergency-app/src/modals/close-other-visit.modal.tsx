import { Button, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { formatDatetime, parseDate } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { OpenVisit } from '../emergency-workflow/hooks/useEmergencyVisit';
import styles from './close-other-visit.modal.scss';

interface CloseOtherVisitModalProps {
  closeModal: () => void;
  onConfirm: () => void;
  visit: OpenVisit;
}

/** A patient has one open visit at a time: asks before closing the one of another service. */
const CloseOtherVisitModal: React.FC<CloseOtherVisitModalProps> = ({ closeModal, onConfirm, visit }) => {
  const { t } = useTranslation();

  return (
    <>
      <ModalHeader
        closeModal={closeModal}
        iconDescription={t('close', 'Cerrar')}
        title={t('patientHasOtherVisit', 'El paciente tiene otra visita abierta')}
      />
      <ModalBody>
        <p className={styles.visit}>
          {[visit.visitType?.display, visit.location?.display].filter(Boolean).join(' · ')}
        </p>
        <p className={styles.text}>
          {t('openSince', 'Abierta desde')}: {formatDatetime(parseDate(visit.startDatetime))}
        </p>
        <p className={styles.text}>
          {t(
            'closeOtherVisitExplanation',
            'Hay que cerrarla para registrar el ingreso a emergencia. Si la atención sigue en curso o el paciente está hospitalizado, coordine antes.',
          )}
        </p>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {t('cancel', 'Cancelar')}
        </Button>
        <Button onClick={onConfirm}>{t('closeVisitAndContinue', 'Cerrar visita y continuar')}</Button>
      </ModalFooter>
    </>
  );
};

export default CloseOtherVisitModal;
