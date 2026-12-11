import {
  Button,
  DataTable,
  type DataTableHeader,
  type DataTableProps,
  type DataTableRow,
  DataTableSkeleton,
  Layer,
  Search,
  SearchSkeleton,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableSelectAll,
  TableSelectRow,
} from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import {
  age,
  type DynamicOfflineDataSyncState,
  deleteSynchronizationItem,
  getDynamicOfflineDataEntries,
  getFullSynchronizationItems,
  getUserFacingErrorMessage,
  isDesktop,
  removeDynamicOfflineData,
  showModal,
  showSnackbar,
  useLayoutType,
} from '@openmrs/esm-framework';
import { capitalize } from 'lodash-es';
import React, { type ChangeEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useOfflinePatientsWithEntries, useOfflineRegisteredPatients } from '../hooks/offline-patient-data-hooks';

import EmptyState from './empty-state.component';
import LastUpdatedTableCell from './last-updated-table-cell.component';
import { syncSelectedOfflinePatients } from './offline-patient-sync';
import styles from './offline-patient-table.scss';
import PatientNameTableCell from './patient-name-table-cell.component';

export interface OfflinePatientTableProps {
  isInteractive: boolean;
  showHeader: boolean;
}

interface FilterableCellValue {
  value: React.ReactNode;
  filterableValue: string;
}

interface OfflinePatientTableRow {
  id: string;
  name: FilterableCellValue;
  lastUpdated: React.ReactNode;
  gender: string;
  age: string;
}

type OfflinePatientTableColumnValues = [FilterableCellValue, React.ReactNode, string, string];
type OfflinePatientDataTableRow = DataTableRow<OfflinePatientTableColumnValues> & OfflinePatientTableRow;
type OfflinePatientFilterRows = NonNullable<
  DataTableProps<OfflinePatientTableRow, OfflinePatientTableColumnValues>['filterRows']
>;

const OfflinePatientTable: React.FC<OfflinePatientTableProps> = ({ isInteractive, showHeader }) => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const offlinePatientsSwr = useOfflinePatientsWithEntries();
  const offlineRegisteredPatientsSwr = useOfflineRegisteredPatients();
  const toolbarItemSize = isDesktop(layout) ? 'sm' : undefined;
  const [syncingPatientUuids, setSyncingPatientUuids] = useState<Array<string>>([]);
  const [isPatientListOperationPending, setIsPatientListOperationPending] = useState(false);
  const patientListOperationPendingRef = useRef(false);
  const headers = useOfflinePatientTableHeaders();
  const rows = useOfflinePatientTableRows(syncingPatientUuids);

  const tryBeginPatientListOperation = () => {
    if (patientListOperationPendingRef.current) {
      return false;
    }

    patientListOperationPendingRef.current = true;
    setIsPatientListOperationPending(true);
    return true;
  };

  const finishPatientListOperation = () => {
    patientListOperationPendingRef.current = false;
    setIsPatientListOperationPending(false);
  };

  const handleUpdateSelectedPatientsClick = async (selectedRows: Array<OfflinePatientDataTableRow>) => {
    if (!tryBeginPatientListOperation()) {
      return;
    }

    const selectedPatientUuids = selectedRows.map((row) => row.id);
    let synchronizationIssueReported = false;
    setSyncingPatientUuids(selectedPatientUuids);

    try {
      try {
        const { failedCount, skippedCount } = await syncSelectedOfflinePatients(selectedPatientUuids);

        if (failedCount > 0) {
          synchronizationIssueReported = true;
          showSnackbar({
            kind: 'error',
            title: t('offlinePatientsSyncFailed', 'Some patients could not be synchronized'),
            subtitle: t(
              'offlinePatientsSyncFailedSubtitle',
              '{{count}} patient(s) could not be updated for offline use. Previously downloaded data may be out of date. Please try again.',
              { count: failedCount },
            ),
          });
        }

        if (skippedCount > 0) {
          synchronizationIssueReported = true;
          showSnackbar({
            kind: 'warning',
            title: t('offlinePatientsSyncSkipped', 'Pending registrations cannot be updated'),
            subtitle: t(
              'offlinePatientsSyncSkippedSubtitle',
              '{{count}} selected patient(s) still have pending offline registrations. Synchronize pending actions before updating them.',
              { count: skippedCount },
            ),
          });
        }
      } catch (error) {
        synchronizationIssueReported = true;
        showSnackbar({
          kind: 'error',
          title: t('offlinePatientsSyncFailed', 'Some patients could not be synchronized'),
          subtitle: getUserFacingErrorMessage(
            error,
            t(
              'offlinePatientsSyncFailedGenericSubtitle',
              'The selected patients could not be updated for offline use. Please try again.',
            ),
            { logContext: 'Sync offline patients' },
          ),
        });
      }

      const refreshResults = await Promise.allSettled([
        Promise.resolve().then(() => offlinePatientsSwr.mutate()),
        Promise.resolve().then(() => offlineRegisteredPatientsSwr.mutate()),
      ]);

      if (!synchronizationIssueReported && refreshResults.some((result) => result.status === 'rejected')) {
        showSnackbar({
          kind: 'warning',
          title: t('offlinePatientsTableRefreshFailed', 'Offline patient list could not be refreshed'),
          subtitle: t(
            'offlinePatientsTableUpdateRefreshFailedSubtitle',
            'The update attempt ended, but this page may be out of date. Reload it before taking another action.',
          ),
        });
      }
    } finally {
      setSyncingPatientUuids([]);
      finishPatientListOperation();
    }
  };

  const handleRemovePatientsFromOfflineListClick = (selectedRows: Array<OfflinePatientDataTableRow>) => {
    if (patientListOperationPendingRef.current) {
      return;
    }

    const closeModal = showModal('offline-tools-confirmation-modal', {
      title: t('offlinePatientsTableDeleteConfirmationModalTitle', 'Remove offline patients'),
      children: t(
        'offlinePatientsTableDeleteConfirmationModalContent',
        'Are you sure that you want to remove all selected patients from the offline list? Their charts will no longer be available in offline mode and any newly registered patient will be permanently deleted.',
      ),
      confirmText: t('offlinePatientsTableDeleteConfirmationModalConfirm', 'Remove patients'),
      cancelText: t('offlinePatientsTableDeleteConfirmationModalCancel', 'Cancel'),
      closeModal: () => closeModal(),
      onConfirm: () => {
        if (!tryBeginPatientListOperation()) {
          return;
        }

        void (async () => {
          try {
            let removalFailed = false;

            try {
              removalFailed = !(await removeSelectedOfflinePatients(selectedRows.map((row) => row.id)));
            } catch {
              removalFailed = true;
            }

            const refreshResults = await Promise.allSettled([
              Promise.resolve().then(() => offlinePatientsSwr.mutate()),
              Promise.resolve().then(() => offlineRegisteredPatientsSwr.mutate()),
            ]);
            const refreshFailed = refreshResults.some((result) => result.status === 'rejected');

            // Removal failure takes precedence so one action produces only one, actionable notification.
            if (removalFailed) {
              showSnackbar({
                kind: 'error',
                title: t('offlinePatientsTableRemovalFailed', 'Offline patient removal was incomplete'),
                subtitle: t(
                  'offlinePatientsTableRemovalFailedSubtitle',
                  'The local list may have changed. Review it, verify your session, and try again.',
                ),
              });
            } else if (refreshFailed) {
              showSnackbar({
                kind: 'warning',
                title: t('offlinePatientsTableRefreshFailed', 'Offline patient list could not be refreshed'),
                subtitle: t(
                  'offlinePatientsTableRefreshFailedSubtitle',
                  'The removal request completed, but this page may be out of date. Reload it before taking another action.',
                ),
              });
            }
          } finally {
            finishPatientListOperation();
          }
        })();
      },
    });
  };

  if (offlinePatientsSwr.isValidating || offlineRegisteredPatientsSwr.isValidating) {
    return <TableSkeleton showHeader={showHeader} />;
  }

  if (offlinePatientsSwr?.data?.length === 0 && offlineRegisteredPatientsSwr?.data?.length === 0) {
    return (
      <EmptyState
        displayText={t('offlinePatients_lower', 'offline patients')}
        headerTitle={t('offlinePatients', 'Offline patients')}
      />
    );
  }

  return (
    <>
      <DataTable<OfflinePatientTableRow, OfflinePatientTableColumnValues>
        rows={rows}
        headers={headers}
        filterRows={filterTableRows}
      >
        {({
          rows,
          headers,
          getTableProps,
          getHeaderProps,
          getRowProps,
          getTableContainerProps,
          getSelectionProps,
          onInputChange,
          selectedRows,
        }) => (
          <TableContainer className={styles.tableContainer} {...getTableContainerProps()}>
            <div className={styles.tableHeaderContainer}>
              {showHeader && (
                <h4 className={styles.tableHeader}>{t('offlinePatientsTableTitle', 'Offline patients')}</h4>
              )}
              {selectedRows.length === 0 && (
                <Layer>
                  <Search
                    className={styles.tableSearch}
                    labelText={t('offlinePatientsTableSearchLabel', 'Search this list')}
                    placeholder={t('offlinePatientsTableSearchPlaceholder', 'Search this list')}
                    size={toolbarItemSize}
                    onChange={(e) => onInputChange(e as ChangeEvent<HTMLInputElement>)}
                  />
                </Layer>
              )}
              {selectedRows.length > 0 && (
                <>
                  <Button
                    className={styles.tableSecondaryAction}
                    kind="ghost"
                    size={toolbarItemSize}
                    renderIcon={(props) => <Renew size={32} {...props} />}
                    disabled={isPatientListOperationPending}
                    onClick={() => handleUpdateSelectedPatientsClick(selectedRows)}
                  >
                    {selectedRows.length === 1
                      ? t('offlinePatientsTableUpdatePatient', 'Update patient')
                      : t('offlinePatientsTableUpdatePatients', 'Update patients')}
                  </Button>
                  <Button
                    className={styles.tablePrimaryAction}
                    kind="danger"
                    size={toolbarItemSize}
                    disabled={isPatientListOperationPending}
                    onClick={() => handleRemovePatientsFromOfflineListClick(selectedRows)}
                  >
                    {t('offlinePatientsTableRemoveFromOfflineList', 'Remove from list')}
                  </Button>
                </>
              )}
            </div>
            <Table {...getTableProps()} useZebraStyles>
              <TableHead>
                <TableRow>
                  {isInteractive && <TableSelectAll {...getSelectionProps()} />}
                  {headers.map((header) => (
                    <TableHeader key={header.key} {...getHeaderProps({ header })} isSortable>
                      {header.header}
                    </TableHeader>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} {...getRowProps({ row })}>
                    {isInteractive && <TableSelectRow {...getSelectionProps({ row })} />}
                    {row.cells.map((cell) => (
                      <TableCell key={cell.id}>
                        {getTableCellDisplayValue(cell.value as OfflinePatientTableColumnValues[number])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DataTable>
    </>
  );
};

const TableSkeleton: React.FC<{ showHeader: boolean }> = ({ showHeader }) => {
  return (
    <TableContainer className={styles.tableContainer}>
      <div className={styles.tableHeaderContainer}>
        {showHeader && <SkeletonText heading width="20%" className={styles.tableHeader} />}
        <SearchSkeleton className={styles.tableSearch} />
      </div>
      <DataTableSkeleton showToolbar={false} showHeader={false} />
    </TableContainer>
  );
};

const filterTableRows: OfflinePatientFilterRows = ({ rowIds, headers, cellsById, inputValue, getCellId }) => {
  return rowIds.filter((rowId) =>
    headers.some(({ key }) => {
      const cellId = getCellId(rowId, key);
      const value = cellsById[cellId].value as OfflinePatientTableColumnValues[number];
      const filterableValue = isFilterableCellValue(value) ? value.filterableValue : (value?.toString() ?? '');
      return filterableValue.replace(/\s/g, '').toLowerCase().includes(inputValue.replace(/\s/g, '').toLowerCase());
    }),
  );
};

function isFilterableCellValue(value: unknown): value is FilterableCellValue {
  return typeof value === 'object' && value !== null && 'value' in value && 'filterableValue' in value;
}

function getTableCellDisplayValue(value: OfflinePatientTableColumnValues[number]) {
  return isFilterableCellValue(value) ? value.value : value;
}

function useOfflinePatientTableHeaders(): DataTableHeader[] {
  const { t } = useTranslation();
  return useMemo(
    () => [
      {
        key: 'name',
        header: t('offlinePatientsTableHeaderName', 'Name'),
      },
      {
        key: 'lastUpdated',
        header: t('offlinePatientsTableHeaderLastUpdated', 'Last updated'),
      },
      {
        key: 'gender',
        header: t('offlinePatientsTableHeaderGender', 'Gender'),
      },
      {
        key: 'age',
        header: t('offlinePatientsTableHeaderAge', 'Age'),
      },
    ],
    [t],
  );
}

function useOfflinePatientTableRows(syncingPatientUuids: Array<string>): Array<OfflinePatientTableRow> {
  const offlinePatientsSwr = useOfflinePatientsWithEntries();
  const offlineRegisteredPatientsSwr = useOfflineRegisteredPatients();

  return useMemo(() => {
    const result: Array<OfflinePatientTableRow> = [];
    const mapPatientToRow = (
      patient: fhir4.Patient,
      isNewlyRegistered: boolean,
      lastSyncState?: DynamicOfflineDataSyncState,
    ) => ({
      id: patient.id,
      name: {
        value: <PatientNameTableCell key={patient.id} patient={patient} isNewlyRegistered={isNewlyRegistered} />,
        filterableValue: JSON.stringify(patient.name),
      },
      lastUpdated: isNewlyRegistered ? (
        '--'
      ) : (
        <LastUpdatedTableCell
          key={patient.id}
          patientUuid={patient.id}
          isSyncing={syncingPatientUuids.includes(patient.id)}
          lastSyncState={lastSyncState}
        />
      ),
      gender: capitalize(patient.gender),
      age: patient.birthDate ? age(patient.birthDate) : '',
    });

    for (const patient of offlineRegisteredPatientsSwr.data ?? []) {
      result.push(mapPatientToRow(patient, true));
    }

    for (const { patient, entry } of offlinePatientsSwr.data ?? []) {
      result.push(mapPatientToRow(patient, false, entry.syncState));
    }

    return result;
  }, [syncingPatientUuids, offlinePatientsSwr.data, offlineRegisteredPatientsSwr.data]);
}

async function removeSelectedOfflinePatients(selectedPatientUuids: Array<string>): Promise<boolean> {
  const offlinePatientEntries = await getDynamicOfflineDataEntries('patient');
  const offlineRegisteredPatients = await getFullSynchronizationItems<{
    fhirPatient: fhir4.Patient;
  }>('patient-registration');
  const offlinePatientUuidsToBeDeleted = selectedPatientUuids.filter((id) =>
    offlinePatientEntries.some((entry) => entry.identifier === id),
  );
  const offlineRegisteredPatientUuidsToBeDeleted = selectedPatientUuids.filter(
    (id) => !offlinePatientUuidsToBeDeleted.includes(id),
  );

  const removalOperations = [
    ...offlinePatientUuidsToBeDeleted.map((patientUuid) => () => removeDynamicOfflineData('patient', patientUuid)),
    ...offlineRegisteredPatientUuidsToBeDeleted.map((patientUuid) => async () => {
      const offlineRegisteredPatient = offlineRegisteredPatients.find(
        (syncItem) => syncItem.content.fhirPatient.id === patientUuid,
      );

      if (offlineRegisteredPatient) {
        await deleteSynchronizationItem(offlineRegisteredPatient.id);
      }
    }),
  ];

  const results = await Promise.allSettled(
    removalOperations.map((removePatient) => Promise.resolve().then(removePatient)),
  );

  return results.every((result) => result.status === 'fulfilled');
}

export default OfflinePatientTable;
