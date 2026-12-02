import {
  Button,
  InlineNotification,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  SkeletonText,
  TextArea,
} from '@carbon/react';
import { CheckmarkOutline, Edit } from '@carbon/react/icons';
import { formatDate, getUserFacingErrorMessage, openmrsFetch, showSnackbar, useSession } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';

import { fuaUpdatePrivilege, ModuleFuaRestURL } from '../constant';
import type { FuaRequest } from '../hooks/useFuaRequests';

import styles from './fua-modals.scss';

interface FuaObservacion {
  uuid: string;
  id: number;
  fuaUuid: string;
  observacion: string;
  usuario: string;
  activo: boolean;
  fechaCreacion: number;
  fechaActualizacion: number;
}

interface FuaObservacionesModalProps {
  closeModal: () => void;
  fuaRequest: FuaRequest;
}

type ObservationFilter = 'all' | 'completed' | 'notCompleted';

const FuaObservacionesModal: React.FC<FuaObservacionesModalProps> = ({ closeModal, fuaRequest }) => {
  const { t } = useTranslation();
  const session = useSession();
  const [observacion, setObservacion] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [observationFilter, setObservationFilter] = useState<ObservationFilter>('all');
  const [editingUuids, setEditingUuids] = useState<ReadonlySet<string>>(new Set());
  const [observationDrafts, setObservationDrafts] = useState<Readonly<Record<string, string>>>({});
  const [pendingCompletions, setPendingCompletions] = useState<ReadonlySet<string>>(new Set());
  const url = `${ModuleFuaRestURL}/observacion/${encodeURIComponent(fuaRequest.uuid)}`;
  const { data, error, isLoading, mutate } = useSWR<{ data: Array<FuaObservacion> }>(url, openmrsFetch);
  const observations = data?.data ?? [];
  const pendingObservationEdits = useMemo(
    () =>
      observations.filter((entry) => {
        const draft = observationDrafts[entry.uuid];
        return typeof draft === 'string' && draft.trim().length > 0 && draft !== entry.observacion;
      }),
    [observations, observationDrafts],
  );
  const hasPendingChanges = pendingObservationEdits.length > 0 || pendingCompletions.size > 0;
  const filteredObservations = observations.filter((entry) => {
    if (observationFilter === 'completed') return !entry.activo;
    if (observationFilter === 'notCompleted') return entry.activo;
    return true;
  });

  const handleSubmit = async () => {
    const value = observacion.trim();
    if (!value || !session?.user?.display) return;

    setIsSubmitting(true);
    try {
      await openmrsFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { observacion: value, usuario: session.user.display },
      });
      setObservacion('');
      await mutate();
      showSnackbar({
        kind: 'success',
        title: t('success', 'Éxito'),
        subtitle: t('fuaObservationSaved', 'Observación del FUA guardada'),
      });
    } catch (submitError) {
      showSnackbar({
        kind: 'error',
        title: t('errorSavingFuaObservation', 'No se pudo guardar la observación del FUA'),
        subtitle: getUserFacingErrorMessage(
          submitError,
          t('errorSavingFuaObservationMessage', 'Revise su conexión e intente nuevamente.'),
          { logContext: `Save FUA observation ${fuaRequest.uuid}` },
        ),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveChanges = async () => {
    const username = session?.user?.display;
    if (!hasPendingChanges || (pendingObservationEdits.length > 0 && !username)) return;

    setIsSubmitting(true);
    let savedCount = 0;
    let refreshFailed = false;
    const failedEditUuids = new Set<string>();
    const failedCompletionUuids = new Set<string>();

    for (const entry of pendingObservationEdits) {
      const editedObservation = observationDrafts[entry.uuid];
      if (!editedObservation) continue;
      if (!username) {
        failedEditUuids.add(entry.uuid);
        continue;
      }

      try {
        await openmrsFetch(`${ModuleFuaRestURL}/observacion/editar/${encodeURIComponent(entry.uuid)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: { observacion: editedObservation, usuario: username },
        });
        savedCount += 1;
      } catch {
        failedEditUuids.add(entry.uuid);
      }
    }

    for (const uuid of pendingCompletions) {
      try {
        await openmrsFetch(`${ModuleFuaRestURL}/observacion/completar/${encodeURIComponent(uuid)}`, { method: 'PUT' });
        savedCount += 1;
      } catch {
        failedCompletionUuids.add(uuid);
      }
    }

    if (savedCount > 0) {
      try {
        await mutate();
      } catch {
        refreshFailed = true;
      }
      setObservationDrafts((current) => Object.fromEntries(Object.entries(current).filter(([uuid]) => failedEditUuids.has(uuid))));
      setPendingCompletions(failedCompletionUuids);
      setEditingUuids((current) => new Set([...current].filter((uuid) => failedEditUuids.has(uuid))));
    }

    if (failedEditUuids.size === 0 && failedCompletionUuids.size === 0 && !refreshFailed) {
      showSnackbar({
        kind: 'success',
        title: t('success', 'Éxito'),
        subtitle: t('fuaObservationChangesSaved', 'Cambios de las observaciones del FUA guardados'),
      });
    } else {
      showSnackbar({
        kind: 'error',
        title: refreshFailed
          ? t('fuaObservationRefreshFailed', 'Los cambios se guardaron, pero no se pudo actualizar la lista')
          : t('errorSavingFuaObservationChanges', 'No se pudieron guardar todos los cambios'),
        subtitle: failedEditUuids.size > 0 || failedCompletionUuids.size > 0
          ? t('fuaObservationChangesPartiallySaved', 'Algunos cambios se guardaron. Los cambios pendientes siguen disponibles para reintentar.')
          : t('fuaObservationRefreshFailedMessage', 'Vuelva a cargar las observaciones para confirmar el estado actualizado.'),
      });
    }
    setIsSubmitting(false);
  };

  const handleStartEditing = (entry: FuaObservacion) => {
    setObservationDrafts((current) => ({ ...current, [entry.uuid]: entry.observacion }));
    setEditingUuids((current) => new Set(current).add(entry.uuid));
  };

  const handleCancelEditing = (uuid: string) => {
    setObservationDrafts((current) => {
      const next = { ...current };
      delete next[uuid];
      return next;
    });
    setEditingUuids((current) => {
      const next = new Set(current);
      next.delete(uuid);
      return next;
    });
  };

  return (
    <>
      <ModalHeader closeModal={closeModal} title={t('fuaObservations', 'Observaciones del FUA')} />
      <ModalBody>
        <div className={styles.modalContent}>
          <div className={styles.fuaInfo}>
            <p><strong>{t('fuaName', 'Nombre del FUA')}:</strong> {fuaRequest.name || 'N/A'}</p>
          </div>

          <RequirePrivilege privilege={fuaUpdatePrivilege}>
            <div className={styles.observationForm}>
              <TextArea
                id="fua-observation"
                className={styles.observationTextArea}
                labelText={t('observation', 'Observación')}
                placeholder={t('enterFuaObservation', 'Escriba la observación para esta solicitud FUA')}
                value={observacion}
                onChange={(event) => setObservacion(event.target.value)}
                rows={4}
                disabled={isSubmitting}
              />
              <Button onClick={handleSubmit} disabled={isSubmitting || !observacion.trim() || !session?.user?.display}>
                {isSubmitting ? t('saving', 'Guardando...') : t('saveObservation', 'Guardar observación')}
              </Button>
            </div>
          </RequirePrivilege>

          <h3>{t('registeredObservations', 'Observaciones registradas')}</h3>
          {!isLoading && !error && observations.length > 0 && (
            <Select
              id="fua-observation-filter"
              labelText={t('filterObservations', 'Filtrar observaciones')}
              value={observationFilter}
              onChange={(event) => setObservationFilter(event.target.value as ObservationFilter)}
            >
              <SelectItem value="all" text={t('allObservationStatuses', 'Todas')} />
              <SelectItem value="completed" text={t('observationCompleted', 'Completadas')} />
              <SelectItem value="notCompleted" text={t('observationNotCompleted', 'No completadas')} />
            </Select>
          )}
          {isLoading && <SkeletonText paragraph lineCount={3} />}
          {error && (
            <InlineNotification
              kind="error"
              title={t('errorLoadingFuaObservations', 'No se pudieron cargar las observaciones')}
              subtitle={getUserFacingErrorMessage(
                error,
                t('errorLoadingFuaObservationsMessage', 'Intente actualizar la lista nuevamente.'),
                { logContext: `Load FUA observations ${fuaRequest.uuid}` },
              )}
              hideCloseButton
            />
          )}
          {!isLoading && !error && observations.length === 0 && (
            <p className={styles.noTransitions}>{t('noFuaObservations', 'Esta solicitud aún no tiene observaciones')}</p>
          )}
          {!isLoading && !error && observations.length > 0 && filteredObservations.length === 0 && (
            <p className={styles.noTransitions}>{t('noObservationsForFilter', 'No hay observaciones para este filtro')}</p>
          )}
          {!isLoading && !error && filteredObservations.length > 0 && (
            <ul className={styles.observationList}>
              {filteredObservations.map((entry) => (
                <li key={entry.uuid} className={`${styles.observationEntry} ${entry.activo ? '' : styles.inactiveObservation}`}>
                  {editingUuids.has(entry.uuid) ? (
                    <div className={styles.observationEdit}>
                      <TextArea
                        id={`fua-observation-edit-${entry.uuid}`}
                        labelText={t('observation', 'Observación')}
                        value={observationDrafts[entry.uuid] ?? entry.observacion}
                        onChange={(event) => setObservationDrafts((current) => ({ ...current, [entry.uuid]: event.target.value }))}
                        rows={4}
                        disabled={isSubmitting}
                      />
                      <Button kind="ghost" size="sm" onClick={() => handleCancelEditing(entry.uuid)} disabled={isSubmitting}>
                        {t('cancel', 'Cancelar')}
                      </Button>
                    </div>
                  ) : (
                    <p className={styles.observationText}>{entry.observacion}</p>
                  )}
                  <div className={styles.observationMetadata}>
                    <span>{t('user', 'Usuario')}: {entry.usuario}</span>
                    <span>{formatDate(new Date(entry.fechaCreacion), { mode: 'standard', time: true })}</span>
                    <span>{entry.activo
                      ? t('observationNotCompleted', 'No completada')
                      : t('observationCompleted', 'Completada')}</span>
                    {pendingCompletions.has(entry.uuid) && <span>{t('completionPendingSave', 'Se completará al guardar')}</span>}
                  </div>
                  <RequirePrivilege privilege={fuaUpdatePrivilege}>
                    <div className={styles.observationActions}>
                      {entry.activo && !editingUuids.has(entry.uuid) && (
                        <Button
                          kind="ghost"
                          size="sm"
                          hasIconOnly
                          renderIcon={Edit}
                          iconDescription={t('editObservation', 'Editar')}
                          onClick={() => handleStartEditing(entry)}
                          disabled={isSubmitting}
                        />
                      )}
                      {entry.activo && (
                        <Button
                          kind="ghost"
                          size="sm"
                          hasIconOnly
                          renderIcon={CheckmarkOutline}
                          iconDescription={t('completeObservation', 'Completar')}
                          onClick={() => setPendingCompletions((current) => new Set(current).add(entry.uuid))}
                          disabled={isSubmitting || pendingCompletions.has(entry.uuid)}
                        />
                      )}
                    </div>
                  </RequirePrivilege>
                </li>
              ))}
            </ul>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <RequirePrivilege privilege={fuaUpdatePrivilege}>
          <Button
            onClick={handleSaveChanges}
            disabled={isSubmitting || !hasPendingChanges || (pendingObservationEdits.length > 0 && !session?.user?.display)}
          >
            {isSubmitting ? t('saving', 'Guardando...') : t('saveChanges', 'Guardar cambios')}
          </Button>
        </RequirePrivilege>
        <Button kind="primary" onClick={closeModal}>{t('close', 'Cerrar')}</Button>
      </ModalFooter>
    </>
  );
};

export default FuaObservacionesModal;
