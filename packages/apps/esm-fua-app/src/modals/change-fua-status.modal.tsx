import { Button, InlineLoading, ModalBody, ModalFooter, ModalHeader, Select, SelectItem } from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { fuaUpdatePrivilege } from '../constant';
import { type FuaRequest, setFuaEstado, useFuaEstados } from '../hooks/useFuaRequests';
import { manualEstadoOptions } from '../utils/fua-status';

import styles from './fua-modals.scss';

interface ChangeFuaStatusModalProps {
  closeModal: () => void;
  fuaRequest: FuaRequest;
  onStatusChanged?: () => void;
}

const ChangeFuaStatusModal: React.FC<ChangeFuaStatusModalProps> = ({ closeModal, fuaRequest, onStatusChanged }) => {
  const { t } = useTranslation();
  const [selectedEstadoId, setSelectedEstadoId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { estados, isError, isLoading } = useFuaEstados();
  const availableEstados =
    isError || isLoading || fuaRequest.activo === false ? [] : manualEstadoOptions(estados, fuaRequest.fuaEstado);
  const selected = availableEstados.find((state) => state.id === selectedEstadoId);

  const handleSubmit = async () => {
    if (!selected) {
      showSnackbar({
        title: t('error', 'Error'),
        subtitle: t('selectStatus', 'Debe seleccionar un estado'),
        kind: 'error',
      });
      return;
    }

    setIsSubmitting(true);
    const abortController = new AbortController();

    try {
      await setFuaEstado(fuaRequest.id, selected.id, abortController);

      showSnackbar({
        title: t('success', 'Éxito'),
        subtitle: t('statusChangedSuccessfully', 'El estado del FUA se actualizó correctamente'),
        kind: 'success',
      });

      onStatusChanged?.();
      closeModal();
    } catch {
      showSnackbar({
        title: t('error', 'Error'),
        subtitle: t('errorChangingStatus', 'Ocurrió un error al cambiar el estado del FUA'),
        kind: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RequirePrivilege privilege={fuaUpdatePrivilege}>
      <ModalHeader closeModal={closeModal} title={t('changeStatus', 'Cambiar Estado del FUA')} />
      <ModalBody>
        <div className={styles.modalContent}>
          <div className={styles.fuaInfo}>
            <p>
              <strong>{t('fuaName', 'Nombre del FUA')}:</strong> {fuaRequest.name || 'N/A'}
            </p>
            <p>
              <strong>{t('currentStatus', 'Estado Actual')}:</strong>{' '}
              {fuaRequest.fuaEstado?.nombre || t('noStatus', 'Sin estado')}
            </p>
          </div>

          {isLoading ? (
            <InlineLoading description={t('loading', 'Cargando...')} />
          ) : isError ? (
            <p role="alert">{t('errorLoadingFuaStatus', 'No se pudieron cargar los estados.')}</p>
          ) : availableEstados.length > 0 ? (
            <Select
              id="fua-status-select"
              labelText={t('newStatus', 'Nuevo Estado')}
              value={selectedEstadoId?.toString() || ''}
              onChange={(e) => setSelectedEstadoId(Number(e.target.value))}
              disabled={isSubmitting}
            >
              <SelectItem value="" text={t('selectOption', 'Seleccione una opción')} />
              {availableEstados.map((estado) => (
                <SelectItem key={estado.id} value={estado.id.toString()} text={estado.nombre} />
              ))}
            </Select>
          ) : (
            <p className={styles.noTransitions}>
              {t('noAvailableTransitions', 'No hay transiciones de estado disponibles para este FUA')}
            </p>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal} disabled={isSubmitting}>
          {t('cancel', 'Cancelar')}
        </Button>
        <Button kind="primary" onClick={handleSubmit} disabled={isSubmitting || !selected}>
          {isSubmitting ? <InlineLoading description={t('saving', 'Guardando...')} /> : t('save', 'Guardar')}
        </Button>
      </ModalFooter>
    </RequirePrivilege>
  );
};

export default ChangeFuaStatusModal;
