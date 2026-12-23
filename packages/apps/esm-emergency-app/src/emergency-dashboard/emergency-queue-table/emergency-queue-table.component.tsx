import {
  Button,
  DataTable,
  DataTableSkeleton,
  Dropdown,
  InlineLoading,
  Layer,
  Search,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Add, Reset } from '@carbon/react/icons';
import {
  ErrorState,
  isDesktop,
  launchWorkspace,
  showModal,
  TablePagination,
  useConfig,
  useLayoutType,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../../config-schema';
import { emergencyEditPrivilege } from '../../constants';
import { emergencyWorkflowWorkspace } from '../../emergency-workflow/constants';
import { usePriorityConfig } from '../../hooks/usePriorityConfig';
import { type EmergencyQueueEntry, useEmergencyQueueEntries } from '../../resources/emergency.resource';
import { matchesSearch } from '../../utils/search';
import { getArrivalTime, getMinutesInEmergency } from '../../utils/waiting-time';
import { useEmergencyQueueColumns } from './emergency-queue-columns.resource';
import { getQueueEntryIdentificationStatus } from './emergency-queue-identity.utils';
import styles from './emergency-queue-table.scss';

/**
 * Emergency Queue Table Component
 *
 * Displays the queue table for emergency patients following the same pattern
 * as esm-service-queues-app with integrated search and pagination.
 */
interface EmergencyQueueTableProps {
  queueUuid?: string;
}

interface QueueFilterOption {
  uuid: string;
  display: string;
}

const EmergencyQueueTable: React.FC<EmergencyQueueTableProps> = ({ queueUuid }) => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const config = useConfig<Config>();
  const session = useSession();
  const { getPriorityByUuid } = usePriorityConfig();
  const { queueEntries, isLoading, error, isValidating } = useEmergencyQueueEntries(
    undefined,
    undefined,
    undefined,
    queueUuid,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<QueueFilterOption | null>(null);
  const [selectedPriority, setSelectedPriority] = useState<QueueFilterOption | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<QueueFilterOption | null>(null);
  const selectedStatusUuid = selectedStatus?.uuid;
  const selectedPriorityUuid = selectedPriority?.uuid;
  const selectedProviderUuid = selectedProvider?.uuid;
  const [selectedIdentificationStatus, setSelectedIdentificationStatus] = useState<string | null>(null);
  const [selectedWaitTimeRange, setSelectedWaitTimeRange] = useState<string | null>(null);
  const [currentPageSize, setPageSize] = useState(10);
  const pageSizes = [10, 20, 30, 40, 50];
  const responsiveSize = isDesktop(layout) ? 'sm' : 'lg';
  const canEdit = userHasAccess(emergencyEditPrivilege, session?.user);

  // Extract unique statuses from queue entries
  const availableStatuses = useMemo(() => {
    const statusMap = new Map<string, string>();
    queueEntries.forEach((entry) => {
      if (entry.status?.uuid && !statusMap.has(entry.status.uuid)) {
        statusMap.set(entry.status.uuid, entry.status.display);
      }
    });
    return Array.from(statusMap, ([uuid, display]) => ({ uuid, display })).sort((a, b) =>
      a.display.localeCompare(b.display),
    );
  }, [queueEntries]);

  // Extract unique priorities from queue entries
  const availablePriorities = useMemo(() => {
    const priorityMap = new Map<string, string>();
    queueEntries.forEach((entry) => {
      if (entry.priority?.uuid && !priorityMap.has(entry.priority.uuid)) {
        priorityMap.set(entry.priority.uuid, entry.priority.display);
      }
    });
    return Array.from(priorityMap, ([uuid, display]) => ({ uuid, display }));
  }, [queueEntries]);

  // Extract unique providers from queue entries
  const availableProviders = useMemo(() => {
    const providerMap = new Map<string, string>();
    queueEntries.forEach((entry) => {
      if (entry.providerWaitingFor?.uuid && !providerMap.has(entry.providerWaitingFor.uuid)) {
        providerMap.set(entry.providerWaitingFor.uuid, entry.providerWaitingFor.display);
      }
    });
    return Array.from(providerMap, ([uuid, display]) => ({ uuid, display })).sort((a, b) =>
      a.display.localeCompare(b.display),
    );
  }, [queueEntries]);

  // This service assigns nobody: a provider comes only with whoever arrives from another queue.
  const columns = useEmergencyQueueColumns(config.patientRegistration).filter(
    ({ key }) => key !== 'provider' || availableProviders.length > 0,
  );

  const availableIdentificationStatuses = useMemo(() => {
    return Array.from(
      new Set(
        queueEntries
          .map((entry) => getQueueEntryIdentificationStatus(entry, config.patientRegistration))
          .filter(Boolean),
      ),
    ).sort();
  }, [queueEntries, config.patientRegistration]);

  // They follow the limits of the standard: 10 and 20 minutes to be attended, and a stay of 12 hours.
  const waitTimeRangeOptions = useMemo(
    () => [
      { id: 'under10', label: t('under10Min', 'Menos de 10 min'), from: 0, to: 10 },
      { id: '10to20', label: t('10to20Min', 'De 10 a 20 min'), from: 10, to: 20 },
      { id: '20to120', label: t('20to120Min', 'De 20 min a 2 h'), from: 20, to: 120 },
      { id: '2to12h', label: t('2to12Hours', 'De 2 a 12 h'), from: 120, to: 720 },
      { id: 'over12h', label: t('over12Hours', 'Más de 12 h'), from: 720, to: Infinity },
    ],
    [t],
  );

  const hasActiveFilters =
    searchTerm.trim() ||
    selectedStatusUuid ||
    selectedPriorityUuid ||
    selectedProviderUuid ||
    selectedIdentificationStatus ||
    selectedWaitTimeRange;

  // Filter queue entries based on all criteria simultaneously (AND logic)
  const filteredQueueEntries = useMemo(() => {
    let entries = queueEntries;

    if (selectedStatusUuid) {
      entries = entries.filter((entry) => entry.status?.uuid === selectedStatusUuid);
    }

    if (selectedPriorityUuid) {
      entries = entries.filter((entry) => entry.priority?.uuid === selectedPriorityUuid);
    }

    if (selectedProviderUuid) {
      entries = entries.filter((entry) => entry.providerWaitingFor?.uuid === selectedProviderUuid);
    }

    if (selectedIdentificationStatus) {
      entries = entries.filter(
        (entry) =>
          getQueueEntryIdentificationStatus(entry, config.patientRegistration) === selectedIdentificationStatus,
      );
    }

    const waitTimeRange = waitTimeRangeOptions.find(({ id }) => id === selectedWaitTimeRange);
    if (waitTimeRange) {
      const now = dayjs();
      entries = entries.filter((entry) => {
        const minutes = getMinutesInEmergency(entry, config, now);
        return minutes >= waitTimeRange.from && minutes < waitTimeRange.to;
      });
    }

    if (searchTerm.trim()) {
      entries = entries.filter((queueEntry) => {
        const text = columns.map(({ getFilterableValue }) => getFilterableValue?.(queueEntry) ?? '').join(' ');
        return matchesSearch(text, searchTerm.trim());
      });
    }

    return entries;
  }, [
    queueEntries,
    selectedStatusUuid,
    selectedPriorityUuid,
    selectedProviderUuid,
    selectedIdentificationStatus,
    selectedWaitTimeRange,
    waitTimeRangeOptions,
    searchTerm,
    columns,
    config,
  ]);

  // Derive sortWeight from priority UUID (API sortWeight may be unreliable/undefined)
  const deriveSortWeight = useCallback(
    (entry: EmergencyQueueEntry): number => {
      const priorityUuid = entry.priority?.uuid;
      if (!priorityUuid) return 999;

      // Pre-triage: Emergencia = 1, Urgencia = 2
      if (priorityUuid === config.concepts.emergencyConceptUuid) return 1;
      if (priorityUuid === config.concepts.urgencyConceptUuid) return 2;

      // Post-triage: Priority I-IV from config
      const priorityConfig = getPriorityByUuid(priorityUuid);
      if (priorityConfig) return priorityConfig.sortWeight;

      // Fallback to API sortWeight or 999
      return entry.sortWeight ?? 999;
    },
    [config.concepts.emergencyConceptUuid, config.concepts.urgencyConceptUuid, getPriorityByUuid],
  );

  // Sort entries by priority (lower sortWeight = higher priority) then by arrival time
  const sortedQueueEntries = useMemo(() => {
    return [...filteredQueueEntries].sort((a, b) => {
      const weightA = deriveSortWeight(a);
      const weightB = deriveSortWeight(b);
      if (weightA !== weightB) return weightA - weightB;
      return (
        getArrivalTime(a, config.emergencyVisitTypeUuid).valueOf() -
        getArrivalTime(b, config.emergencyVisitTypeUuid).valueOf()
      );
    });
  }, [config.emergencyVisitTypeUuid, filteredQueueEntries, deriveSortWeight]);

  const {
    goTo,
    results: paginatedQueueEntries,
    currentPage,
    paginated,
    totalPages,
  } = usePagination(sortedQueueEntries, currentPageSize);

  useEffect(() => {
    if (currentPage > totalPages) {
      goTo(totalPages);
    }
  }, [currentPage, totalPages, goTo]);

  const clearAllFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedStatus(null);
    setSelectedPriority(null);
    setSelectedProvider(null);
    setSelectedIdentificationStatus(null);
    setSelectedWaitTimeRange(null);
    goTo(1);
  }, [goTo]);

  // Build rows using column components
  const rows = useMemo(() => {
    return paginatedQueueEntries.map((queueEntry) => {
      const row: Record<string, JSX.Element | string> & { id: string } = { id: queueEntry.uuid };
      columns.forEach(({ key, CellComponent }) => {
        row[key] = <CellComponent key={key} queueEntry={queueEntry} />;
      });
      return row;
    });
  }, [paginatedQueueEntries, columns]);

  if (isLoading) {
    return (
      <div className={styles.defaultQueueTable}>
        <Layer className={styles.tableSection}>
          <DataTableSkeleton role="progressbar" />
        </Layer>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.defaultQueueTable}>
        <Layer className={styles.tableSection}>
          <ErrorState headerTitle={t('errorLoadingQueue', 'Error loading queue')} error={error} />
        </Layer>
      </div>
    );
  }

  return (
    <div className={styles.defaultQueueTable}>
      <Layer className={styles.tableSection}>
        <div className={styles.headerContainer}>
          <h2 className={styles.heading}>{t('patientsCurrentlyInQueue', 'Patients in queue')}</h2>
          <div className={styles.headerButtons}>
            {canEdit && (
              <Button
                kind="primary"
                renderIcon={(props) => <Add size={16} {...props} />}
                size="md"
                onClick={() => {
                  launchWorkspace(emergencyWorkflowWorkspace, {
                    workspaceTitle: t('newEmergencyPatient', 'Add patient'),
                  });
                }}
              >
                {t('newEmergencyPatient', 'Add patient')}
              </Button>
            )}
          </div>
        </div>
        <DataTable
          data-floating-menu-container
          overflowMenuOnHover={false}
          rows={rows}
          headers={columns}
          size={responsiveSize}
          useZebraStyles={columns.length > 1}
        >
          {({ rows, headers, getTableProps, getHeaderProps, getRowProps }) => (
            <>
              <TableContainer className={styles.tableContainer}>
                <div className={styles.controls}>
                  <div className={styles.searchRow}>
                    <Search
                      id="emergency-queue-search"
                      className={styles.queueSearch}
                      labelText={t('searchThisList', 'Search queue')}
                      closeButtonLabelText={t('clearSearch', 'Clear search')}
                      value={searchTerm}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setSearchTerm(e.target.value);
                        goTo(1);
                      }}
                      placeholder={t('enterNameIdOrDni', 'Name, medical record or document')}
                      size="md"
                    />
                    <div className={styles.controlActions}>
                      {isValidating && <InlineLoading description={t('updatingQueue', 'Updating queue...')} />}
                      {hasActiveFilters && (
                        <Button kind="ghost" size="md" renderIcon={Reset} onClick={clearAllFilters}>
                          {t('clearFilters', 'Limpiar filtros')}
                        </Button>
                      )}
                      {canEdit && filteredQueueEntries.length > 0 && (
                        <Button
                          className={styles.clearQueueButton}
                          kind="ghost"
                          size="md"
                          onClick={() => {
                            const dispose = showModal('emergency-clear-queue-entries-modal', {
                              closeModal: () => dispose(),
                              queueEntries: filteredQueueEntries,
                            });
                          }}
                        >
                          {t('clearQueueEntries', 'Limpiar cola')}
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className={styles.filtersGrid}>
                    <div className={styles.filterContainer}>
                      <Dropdown
                        id="statusFilter"
                        items={[{ uuid: '', display: t('any', 'Any') }, ...availableStatuses]}
                        selectedItem={selectedStatus}
                        itemToString={(item) => (item ? item.display : '')}
                        label={t('all', 'All')}
                        onChange={({ selectedItem }) => {
                          setSelectedStatus(selectedItem?.uuid ? selectedItem : null);
                          goTo(1);
                        }}
                        size="md"
                        titleText={t('status', 'Status')}
                      />
                    </div>
                    <div className={styles.filterContainer}>
                      <Dropdown
                        id="priorityFilter"
                        items={[{ uuid: '', display: t('any', 'Any') }, ...availablePriorities]}
                        selectedItem={selectedPriority}
                        itemToString={(item) => (item ? item.display : '')}
                        label={t('all', 'All')}
                        onChange={({ selectedItem }) => {
                          setSelectedPriority(selectedItem?.uuid ? selectedItem : null);
                          goTo(1);
                        }}
                        size="md"
                        titleText={t('priority', 'Priority')}
                      />
                    </div>
                    {(availableProviders.length > 0 || selectedProvider) && (
                      <div className={styles.filterContainer}>
                        <Dropdown
                          id="providerFilter"
                          items={[{ uuid: '', display: t('any', 'Any') }, ...availableProviders]}
                          selectedItem={selectedProvider}
                          itemToString={(item) => (item ? item.display : '')}
                          label={t('all', 'All')}
                          onChange={({ selectedItem }) => {
                            setSelectedProvider(selectedItem?.uuid ? selectedItem : null);
                            goTo(1);
                          }}
                          size="md"
                          titleText={t('provider', 'Provider')}
                        />
                      </div>
                    )}
                    <div className={styles.filterContainer}>
                      <Dropdown
                        id="identificationStatusFilter"
                        items={[
                          { id: '', label: t('any', 'Any') },
                          ...availableIdentificationStatuses.map((status) => ({ id: status, label: status })),
                        ]}
                        itemToString={(item) => item?.label ?? ''}
                        selectedItem={
                          selectedIdentificationStatus
                            ? { id: selectedIdentificationStatus, label: selectedIdentificationStatus }
                            : null
                        }
                        label={selectedIdentificationStatus || t('all', 'All')}
                        onChange={({ selectedItem }) => {
                          setSelectedIdentificationStatus(selectedItem?.id || null);
                          goTo(1);
                        }}
                        size="md"
                        titleText={t('identification', 'Identification')}
                      />
                    </div>
                    <div className={styles.filterContainer}>
                      <Dropdown
                        id="waitTimeFilter"
                        items={[{ id: '', label: t('any', 'Any') }, ...waitTimeRangeOptions]}
                        selectedItem={waitTimeRangeOptions.find((range) => range.id === selectedWaitTimeRange) ?? null}
                        itemToString={(item) => (item ? item.label : '')}
                        label={
                          selectedWaitTimeRange
                            ? (waitTimeRangeOptions.find((r) => r.id === selectedWaitTimeRange)?.label ??
                              t('all', 'All'))
                            : t('all', 'All')
                        }
                        onChange={({ selectedItem }) => {
                          setSelectedWaitTimeRange(selectedItem?.id || null);
                          goTo(1);
                        }}
                        size="md"
                        titleText={t('timeInEmergency', 'Tiempo en emergencia')}
                      />
                    </div>
                  </div>
                </div>
                <div
                  className={styles.tableScroll}
                  role="region"
                  aria-label={t('emergencyQueue', 'Emergency queue')}
                  // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll all queue columns.
                  tabIndex={0}
                >
                  <Table {...getTableProps()} className={styles.queueTable}>
                    <TableHead>
                      <TableRow>
                        {headers.map((header) => (
                          <TableHeader
                            key={header.key}
                            {...getHeaderProps({ header })}
                            className={header.key === 'actions' ? 'cds--table-column-menu' : undefined}
                          >
                            {header.header}
                          </TableHeader>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.map((row) => (
                        <TableRow {...getRowProps({ row })} key={row.id}>
                          {row.cells.map((cell) => (
                            <TableCell
                              key={cell.id}
                              className={cell.info?.header === 'actions' ? 'cds--table-column-menu' : undefined}
                            >
                              {cell.value}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TableContainer>
              {rows.length === 0 && (
                <div className={styles.emptyState}>
                  <p className={styles.content}>{t('noPatientsToDisplay', 'No patients to display')}</p>
                  <p className={styles.helper}>
                    {hasActiveFilters
                      ? t('checkFilters', 'Change the filters or clear the search.')
                      : t('emptyEmergencyQueueHint', 'Patients in this queue will appear here.')}
                  </p>
                </div>
              )}
              {paginated && (
                <TablePagination
                  forwardText={t('nextPage', 'Next page')}
                  backwardText={t('previousPage', 'Previous page')}
                  page={currentPage}
                  pageSize={currentPageSize}
                  pageSizes={pageSizes}
                  totalItems={sortedQueueEntries.length}
                  onChange={({ pageSize, page }) => {
                    if (pageSize !== currentPageSize) {
                      setPageSize(pageSize);
                      goTo(1);
                    } else if (page !== currentPage) {
                      goTo(page);
                    }
                  }}
                />
              )}
            </>
          )}
        </DataTable>
      </Layer>
    </div>
  );
};

export default EmergencyQueueTable;
