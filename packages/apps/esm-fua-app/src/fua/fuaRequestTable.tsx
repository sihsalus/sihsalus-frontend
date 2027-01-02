import {
  Button,
  DataTable,
  DataTableSkeleton,
  InlineNotification,
  Pagination,
  Search,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
  Tooltip,
} from '@carbon/react';
import { Download, EventSchedule, Renew, View } from '@carbon/react/icons';
import {
  formatDate,
  getUserFacingErrorMessage,
  openmrsFetch,
  restBaseUrl,
  showModal,
  showSnackbar,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { getPreferredIdentifier } from '@openmrs/esm-utils';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';

import { fuaStatusUpdatePrivileges, ModuleFuaRestURL } from '../constant';
import useFuaRequests, {
  confirmFuaDownload,
  type FuaRequest,
  fetchVisitFuaHtml,
  selectFua,
  useFuaEstados,
} from '../hooks/useFuaRequests';
import type { VisitPatientInfo } from '../hooks/useVisit';
import { fuaConflictMessage, isFuaConflict } from '../utils/fua-conflict';
import { exportFuasToExcel } from '../utils/fua-export';
import { findActiveEstado, normalizeEstadoName, setiSentStatus } from '../utils/fua-status';
import { loadSafeFuaHtmlInWindow } from '../utils/safe-fua-html';

import { FuaDateRangePicker } from './fua-date-range-picker.component';
import styles from './fua-request-table.scss';

interface FuaRequestTableProps {
  statusFilter?: string;
}

type TagType =
  | 'blue'
  | 'cyan'
  | 'gray'
  | 'green'
  | 'magenta'
  | 'red'
  | 'teal'
  | 'warm-gray'
  | 'cool-gray'
  | 'high-contrast'
  | 'outline';

const estadoTagType: Record<string, TagType> = {
  Pendiente: 'warm-gray',
  'En Proceso': 'blue',
  Completado: 'teal',
  'Enviado a SETI-SIS': 'cyan',
  Rechazado: 'red',
  Cancelado: 'magenta',
};

const estadoClassName: Record<string, string> = {
  Pendiente: styles.estadoPendiente,
  'En Proceso': styles.estadoEnProceso,
  Completado: styles.estadoCompletado,
  'Enviado a SETI-SIS': styles.estadoEnviado,
  Rechazado: styles.estadoRechazado,
  Cancelado: styles.estadoCancelado,
};

const downloadedEstadoNames = new Set(['emitido', 'descargado']);

function isDownloadedEstado(nombre: string | null | undefined) {
  return downloadedEstadoNames.has(normalizeEstadoName(nombre));
}

function getEstadoTagType(nombre: string): TagType {
  return isDownloadedEstado(nombre) ? 'green' : estadoTagType[nombre] || 'gray';
}

function getEstadoClassName(nombre: string) {
  return isDownloadedEstado(nombre) ? styles.estadoEmitido : estadoClassName[nombre];
}

interface FuaRequestPatientInfo {
  display: string;
  identifier: string | null;
  searchableText: string;
}

function getPatientDisplayName(display: string | null | undefined) {
  return display?.replace(/^\s*[^-]+?\s+-\s+/, '').trim() ?? '';
}

interface FuaActionsCellProps {
  fuaRequest: FuaRequest;
  onView: (fuaRequest: FuaRequest) => void;
  onViewHistory: (fuaRequest: FuaRequest) => void;
  onDownload: (fuaRequest: FuaRequest) => void;
  isDownloading: boolean;
  t: (key: string, defaultValue: string) => string;
}

const FuaActionsCell: React.FC<FuaActionsCellProps> = ({
  fuaRequest,
  onView,
  onViewHistory,
  onDownload,
  isDownloading,
  t,
}) => (
  <div className={styles.actionsCell}>
    <Button
      kind="ghost"
      size="sm"
      renderIcon={View}
      iconDescription={t('viewFua', 'Ver FUA')}
      hasIconOnly
      onClick={() => onView(fuaRequest)}
      tooltipPosition="left"
    />
    <Button
      kind="ghost"
      size="sm"
      renderIcon={EventSchedule}
      iconDescription={t('viewHistory', 'Ver historial')}
      hasIconOnly
      onClick={() => onViewHistory(fuaRequest)}
      tooltipPosition="left"
    />
    <Button
      kind="ghost"
      size="sm"
      renderIcon={Download}
      iconDescription={t('downloadFua', 'Descargar FUA')}
      hasIconOnly
      className={isDownloading ? styles.downloadingAction : undefined}
      disabled={isDownloading}
      onClick={() => onDownload(fuaRequest)}
      tooltipPosition="left"
    />
  </div>
);

async function fetchFuaRequestPatients(_key: string, visitUuids: Array<string>) {
  const patientEntries = await Promise.all(
    visitUuids.map(async (visitUuid) => {
      const response = await openmrsFetch<{ patient: VisitPatientInfo }>(
        `${restBaseUrl}/visit/${visitUuid}?v=custom:(patient:(display,identifiers:(identifier,identifierType:(display))))`,
      );
      const patient = response.data?.patient;
      const identifier = getPreferredIdentifier(patient?.identifiers ?? [])?.identifier ?? null;
      const display = getPatientDisplayName(patient?.display);
      const searchableText = [display, identifier].filter(Boolean).join(' ').toLowerCase();

      return [
        visitUuid,
        {
          display,
          identifier,
          searchableText,
        },
      ] as const;
    }),
  );

  return new Map<string, FuaRequestPatientInfo>(patientEntries);
}

const PatientCell: React.FC<{ visitUuid: string; patientInfo?: FuaRequestPatientInfo }> = ({
  visitUuid,
  patientInfo,
}) => {
  if (!patientInfo) {
    return <span>—</span>;
  }

  if (!patientInfo.display) {
    return <span title={visitUuid}>—</span>;
  }

  return (
    <div className={styles.patient}>
      {patientInfo.display}
      {patientInfo.identifier ? <small>{patientInfo.identifier}</small> : null}
    </div>
  );
};

function getFuaRequestRowId(request: FuaRequest, index: number) {
  return request.uuid || request.visitUuid || String(index);
}

function getPatientCellValue(patientInfo?: FuaRequestPatientInfo) {
  return [patientInfo?.display, patientInfo?.identifier].filter(Boolean).join(' ') || '—';
}

// Check both ends of the generator output before reporting a download.
async function hasFuaPdfMarkers(file: Blob) {
  if ((await file.slice(0, 5).text()) !== '%PDF-') return false;
  const trailer = await file.slice(-1024).text();
  return trailer.trimEnd().endsWith('%%EOF');
}

function formatFuaRequestDate(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return 'N/A';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'N/A' : formatDate(date, { mode: 'standard' });
}

const FuaRequestTable: React.FC<FuaRequestTableProps> = ({ statusFilter = 'all' }) => {
  const { t } = useTranslation();
  const { user } = useSession();
  const canUpdateStatus = Boolean(user && userHasAccess(fuaStatusUpdatePrivileges, user));

  const { fuaOrders, hasLoadedRequests, isError, isLoading, isValidating, mutate } = useFuaRequests({
    status: statusFilter !== 'all' ? statusFilter : null,
    excludeCanceled: true,
  });
  const { estados, isLoading: loadingStates, isError: statesError, mutate: refreshStates } = useFuaEstados();
  const sentOnly = statusFilter === 'ENVIADO';
  const sentUnavailable = sentOnly && (statesError || !findActiveEstado(estados, setiSentStatus));

  const [searchString, setSearchString] = useState('');
  const [selectedEstadoUuid, setSelectedEstadoUuid] = useState('all');
  const [downloadingVisitUuids, setDownloadingVisitUuids] = useState<ReadonlySet<string>>(new Set());
  const visitUuids = useMemo(
    () => Array.from(new Set((fuaOrders ?? []).map((request) => request.visitUuid).filter(Boolean))).sort(),
    [fuaOrders],
  );
  const { data: patientInfoByVisitUuid } = useSWR(
    visitUuids.length > 0 ? ['fua-request-patients', visitUuids] : null,
    ([key, uuids]) => fetchFuaRequestPatients(key, uuids),
  );

  const filteredData = useMemo(() => {
    if (!fuaOrders) return [];
    const estadoFilteredOrders =
      selectedEstadoUuid === 'all' ? fuaOrders : fuaOrders.filter((req) => req.fuaEstado?.uuid === selectedEstadoUuid);

    if (!searchString) return estadoFilteredOrders;
    if (!patientInfoByVisitUuid) return estadoFilteredOrders;
    const search = searchString.toLowerCase().trim();
    return estadoFilteredOrders.filter((req) =>
      patientInfoByVisitUuid.get(req.visitUuid)?.searchableText.includes(search),
    );
  }, [fuaOrders, patientInfoByVisitUuid, searchString, selectedEstadoUuid]);

  const pageSizes = [10, 20, 30, 40, 50];
  const [currentPageSize, setPageSize] = useState(10);
  const { results, goTo, currentPage } = usePagination(filteredData ?? [], currentPageSize);

  const handleViewFua = useCallback(
    async (fuaRequest: FuaRequest) => {
      if (!fuaRequest.visitUuid) {
        showSnackbar({
          kind: 'error',
          title: t('errorLoadingFua', 'Error al cargar FUA'),
          subtitle: t('missingVisitUuid', 'No se encontro el identificador de visita para este FUA'),
        });
        return;
      }

      const fuaWindow = window.open('', '_blank');

      if (!fuaWindow) {
        showSnackbar({
          kind: 'error',
          title: t('errorLoadingFua', 'Error al cargar FUA'),
          subtitle: t('popupBlocked', 'El navegador bloqueo la nueva pestana'),
        });
        return;
      }

      fuaWindow.document.body.textContent = t('loadingFuaDocument', 'Cargando documento FUA...');

      try {
        const html = await fetchVisitFuaHtml(fuaRequest);
        loadSafeFuaHtmlInWindow(fuaWindow, html);
      } catch (error) {
        const errorMessage = getUserFacingErrorMessage(
          error,
          isFuaConflict(error)
            ? fuaConflictMessage(t)
            : t('errorLoadingFuaMessage', 'No se pudo cargar el FUA. Intente nuevamente.'),
          { log: false },
        );
        fuaWindow.document.body.textContent = errorMessage;
        showSnackbar({
          kind: 'error',
          title: t('errorLoadingFua', 'Error al cargar FUA'),
          subtitle: errorMessage,
        });
      }
    },
    [t],
  );

  const handleDownloadFua = useCallback(
    async (fuaRequest: FuaRequest) => {
      if (!fuaRequest.visitUuid) {
        showSnackbar({
          kind: 'error',
          title: t('errorDownloadingFua', 'Error al descargar FUA'),
          subtitle: t('missingVisitUuid', 'No se encontro el identificador de visita para este FUA'),
        });
        return;
      }

      setDownloadingVisitUuids((current) => new Set(current).add(fuaRequest.visitUuid));

      try {
        const selection = selectFua(fuaRequest);
        const response = await openmrsFetch(`${ModuleFuaRestURL}/solicitudes/pdf`, {
          method: 'POST',
          headers: {
            Accept: 'application/pdf',
            'Content-Type': 'application/json',
          },
          body: selection,
          rejectOnAuthFailure: true,
          redirect: 'error',
        });
        if (
          !response.ok ||
          response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf'
        ) {
          throw new Error('Invalid FUA response');
        }
        const blob = await response.blob();
        if (!(await hasFuaPdfMarkers(blob))) {
          showSnackbar({
            kind: 'error',
            title: t('errorDownloadingFua', 'Error al descargar FUA'),
            subtitle: t('invalidFuaPdf', 'El PDF está incompleto o no es válido. Vuelva a intentarlo.'),
          });
          return;
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `FUA-${fuaRequest.numeroFua || fuaRequest.visitUuid}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);

        if (!canUpdateStatus || normalizeEstadoName(fuaRequest.fuaEstado?.nombre) !== 'pendiente') return;

        try {
          await confirmFuaDownload(selection);
        } catch (error) {
          const errorMessage = getUserFacingErrorMessage(
            error,
            isFuaConflict(error)
              ? t('fuaStatusChangedAfterDownload', 'Descarga iniciada. Revise el estado con Seguros.')
              : t('errorUpdatingFuaStatusMessage', 'Descarga iniciada. Revise el estado antes de repetir.'),
            { log: false },
          );
          showSnackbar({
            kind: 'error',
            title: t('errorUpdatingFuaStatus', 'Error al actualizar estado FUA'),
            subtitle: errorMessage,
          });
        }
      } catch (error) {
        const errorMessage = getUserFacingErrorMessage(
          error,
          isFuaConflict(error)
            ? fuaConflictMessage(t)
            : t('errorDownloadingFuaMessage', 'No se pudo descargar el FUA. Intente nuevamente.'),
          { log: false },
        );
        showSnackbar({
          kind: 'error',
          title: t('errorDownloadingFua', 'Error al descargar FUA'),
          subtitle: errorMessage,
        });
      } finally {
        setDownloadingVisitUuids((current) => {
          const next = new Set(current);
          next.delete(fuaRequest.visitUuid);
          return next;
        });
      }
    },
    [canUpdateStatus, t],
  );

  const handleViewHistorial = useCallback((fuaRequest: FuaRequest) => {
    const dispose = showModal('fua-historial-modal', {
      fuaRequest,
      closeModal: () => dispose(),
    });
  }, []);

  const handleExport = useCallback(() => {
    void exportFuasToExcel(filteredData);
  }, [filteredData]);

  const handleRefresh = useCallback(async () => {
    try {
      await Promise.all([mutate(), sentOnly && refreshStates()]);
    } catch {
      // SWR exposes revalidation failures through isError.
    }
  }, [mutate, refreshStates, sentOnly]);

  const headers = [
    { key: 'requestId', header: t('id', 'ID') },
    { key: 'patient', header: t('patient', 'Paciente') },
    { key: 'estado', header: t('status', 'Estado') },
    { key: 'fechaCreacion', header: t('creationDate', 'Fecha de Creación') },
    { key: 'fechaActualizacion', header: t('fuaUpdatedAt', 'Fecha de Actualización') },
    { key: 'actions', header: t('actions', 'Acciones') },
  ];

  const rows =
    results?.map((request: FuaRequest, index: number) => ({
      id: getFuaRequestRowId(request, index),
      requestId: request.id,
      patient: getPatientCellValue(patientInfoByVisitUuid?.get(request.visitUuid)),
      fechaActualizacion: formatFuaRequestDate(request.fechaActualizacion),
      estado: request.fuaEstado?.nombre || t('noStatus', 'Sin estado'),
      fechaCreacion: formatFuaRequestDate(request.fechaCreacion),
      actions: request,
    })) ?? [];

  const requestByRowId = useMemo(
    () => new Map(results?.map((request, index) => [getFuaRequestRowId(request, index), request]) ?? []),
    [results],
  );

  if ((isLoading && !hasLoadedRequests && !isError) || (sentOnly && loadingStates && !fuaOrders.length)) {
    return <DataTableSkeleton role="progressbar" showHeader={false} showToolbar={false} />;
  }

  const loadNotice = (
    <div className={styles.cachedError}>
      <InlineNotification
        hideCloseButton
        kind="error"
        lowContrast
        role="alert"
        title={
          hasLoadedRequests
            ? t('fuaRequestsRefreshError', 'No se pudieron actualizar las solicitudes FUA')
            : t('fuaRequestsLoadError', 'No se pudieron cargar las solicitudes FUA')
        }
        subtitle={
          hasLoadedRequests
            ? t('visitsRefreshErrorCached', 'Se muestran los últimos datos disponibles. Intente actualizar nuevamente.')
            : undefined
        }
      />
    </div>
  );

  if (isError && !hasLoadedRequests) {
    return (
      <div className={styles.tableContainer} aria-busy={isValidating}>
        {loadNotice}
        <div className={styles.errorActions}>
          <Button kind="ghost" size="sm" renderIcon={Renew} onClick={handleRefresh} disabled={isValidating}>
            {isValidating ? t('refreshing', 'Actualizando...') : t('retry', 'Reintentar')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.tableContainer} aria-busy={isValidating}>
      {isError && loadNotice}
      <DataTable rows={rows} headers={headers} isSortable useZebraStyles size="sm">
        {({ rows, headers, getHeaderProps, getTableProps, getRowProps }) => (
          <TableContainer>
            <div className={styles.toolbar}>
              <Search
                className={styles.toolbarSearch}
                id={`fua-request-search-${statusFilter}`}
                labelText={t('searchNameOrDni', 'Buscar Nombre o DNI')}
                onChange={(event) => setSearchString(event.target.value)}
                placeholder={t('searchNameOrDni', 'Buscar Nombre o DNI')}
                size="md"
                value={searchString}
              />
              {statusFilter === 'all' ? (
                <Select
                  className={styles.toolbarField}
                  id="fua-request-status-filter"
                  labelText={t('status', 'Estado')}
                  size="md"
                  value={selectedEstadoUuid}
                  onChange={(event) => setSelectedEstadoUuid(event.target.value)}
                >
                  <SelectItem value="all" text={t('allStatuses', 'Todos los estados')} />
                  {estados.map((estado) => (
                    <SelectItem key={estado.uuid} value={estado.uuid} text={estado.nombre} />
                  ))}
                </Select>
              ) : null}
              <FuaDateRangePicker id={`fua-date-filter-${statusFilter}`} />
              <div className={styles.toolbarActions}>
                <Button
                  kind="ghost"
                  size="md"
                  renderIcon={Download}
                  onClick={handleExport}
                  disabled={filteredData.length === 0}
                >
                  {t('exportExcel', 'Exportar a Excel')}
                </Button>
                <Button kind="ghost" size="md" renderIcon={Renew} onClick={handleRefresh} disabled={isValidating}>
                  {isValidating ? t('refreshing', 'Actualizando...') : t('refresh', 'Actualizar')}
                </Button>
              </div>
            </div>
            <Table {...getTableProps()} className={styles.table} aria-label={t('fuaRequests', 'Solicitudes FUA')}>
              <TableHead>
                <TableRow>
                  {headers.map((header) => (
                    <TableHeader key={header.key} {...getHeaderProps({ header })} className={styles.tableHeader}>
                      {header.header}
                    </TableHeader>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => {
                  const fuaRequest = requestByRowId.get(row.id);
                  if (!fuaRequest) {
                    return null;
                  }

                  return (
                    <TableRow key={row.id} {...getRowProps({ row })}>
                      {row.cells.map((cell) => (
                        <TableCell key={cell.id} className={styles.tableCell}>
                          {cell.info.header === 'patient' ? (
                            <PatientCell
                              visitUuid={fuaRequest.visitUuid}
                              patientInfo={patientInfoByVisitUuid?.get(fuaRequest.visitUuid)}
                            />
                          ) : cell.info.header === 'estado' ? (
                            <div>
                              <Tag
                                type={getEstadoTagType(cell.value)}
                                size="sm"
                                className={getEstadoClassName(cell.value)}
                              >
                                {cell.value}
                              </Tag>
                              {fuaRequest?.observacionesSetiSis && (
                                <Tooltip align="bottom" label={fuaRequest.observacionesSetiSis}>
                                  <span
                                    title={t('setiSisObservation', 'Observación SETI-SIS')}
                                    style={{
                                      marginLeft: '4px',
                                      fontSize: '0.75rem',
                                      color: 'var(--cds-text-error)',
                                      cursor: 'help',
                                    }}
                                  >
                                    ⚠ SETI-SIS
                                  </span>
                                </Tooltip>
                              )}
                            </div>
                          ) : cell.info.header === 'actions' ? (
                            <FuaActionsCell
                              fuaRequest={fuaRequest}
                              onView={handleViewFua}
                              onViewHistory={handleViewHistorial}
                              onDownload={handleDownloadFua}
                              isDownloading={Boolean(
                                fuaRequest.visitUuid && downloadingVisitUuids.has(fuaRequest.visitUuid),
                              )}
                              t={t}
                            />
                          ) : (
                            cell.value
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {!isError && rows.length === 0 ? (
              <div className={styles.tileContainer}>
                <Tile className={styles.tile}>
                  <div className={styles.tileContent}>
                    {sentUnavailable ? (
                      <p className={styles.content} role="status">
                        {t('sentStatusUnavailable', 'Estado de envío a SETI-SIS no disponible.')}
                      </p>
                    ) : (
                      <>
                        <p className={styles.content}>{t('noFuaRequestsFound', 'No se encontraron solicitudes FUA')}</p>
                        <p className={styles.emptyStateHelperText}>
                          {t('checkFilters', 'Por favor revisa los filtros de arriba e intenta de nuevo')}
                        </p>
                      </>
                    )}
                  </div>
                </Tile>
              </div>
            ) : null}
          </TableContainer>
        )}
      </DataTable>
      {filteredData.length > 0 && (
        <Pagination
          backwardText={t('previousPage', 'Página anterior')}
          forwardText={t('nextPage', 'Página siguiente')}
          itemRangeText={(min, max, total) =>
            t('paginationItemRange', '{{min}}–{{max}} de {{total}} elementos', { min, max, total })
          }
          itemText={(min, max) => t('paginationItems', '{{min}}–{{max}} elementos', { min, max })}
          itemsPerPageText={t('itemsPerPage', 'Elementos por página:')}
          page={currentPage}
          pageRangeText={(_current, total) => t('paginationPageRange', 'de {{total}} páginas', { total })}
          pageSelectLabelText={(total) => t('paginationPageSelect', 'Página de {{total}} páginas', { total })}
          pageText={(page) => t('paginationPage', 'página {{page}}', { page })}
          pageSize={currentPageSize}
          pageSizes={pageSizes}
          totalItems={filteredData.length}
          onChange={({ page, pageSize }) => {
            if (pageSize !== currentPageSize) setPageSize(pageSize);
            goTo(page);
          }}
          className={styles.pagination}
        />
      )}
    </div>
  );
};

export default FuaRequestTable;
