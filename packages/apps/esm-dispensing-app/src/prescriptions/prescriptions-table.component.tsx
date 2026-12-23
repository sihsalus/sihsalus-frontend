import {
  DataTable,
  DataTableSkeleton,
  Layer,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
} from '@carbon/react';
import {
  formatDatetime,
  getUserFacingErrorMessage,
  parseDate,
  TablePagination,
  useConfig,
} from '@openmrs/esm-framework';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type PharmacyConfig } from '../config-schema';
import { usePrescriptionsTable } from '../medication-request/medication-request.resource';
import PatientInfoCell from '../patient/patient-info-cell.component';
import { type SimpleLocation } from '../types';
import PrescriptionExpanded from './prescription-expanded.component';
import styles from './prescriptions.scss';

interface PrescriptionsTableProps {
  loadData: boolean;
  debouncedSearchTerm: string;
  locations: SimpleLocation[];
  status?: string;
  customPrescriptionsTableEndpoint?: string;
}

const PrescriptionsTable: React.FC<PrescriptionsTableProps> = ({
  loadData,
  debouncedSearchTerm,
  locations,
  status,
  customPrescriptionsTableEndpoint,
}) => {
  const { t } = useTranslation();
  const config = useConfig<PharmacyConfig>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const nextOffSet = (page - 1) * pageSize;
  const { prescriptionsTableRows, error, isLoading, totalOrders } = usePrescriptionsTable(
    loadData,
    customPrescriptionsTableEndpoint,
    status,
    pageSize,
    nextOffSet,
    debouncedSearchTerm,
    locations,
    config.medicationRequestExpirationPeriodInDays,
    config.refreshInterval,
  );

  // reset back to page 1 whenever search term changes
  // biome-ignore lint/correctness/useExhaustiveDependencies: the search term intentionally resets table pagination.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearchTerm]);

  // dynamic status keys we need to maintain
  // t('active', 'Active')
  // t('paused', 'Paused')
  // t('closed', 'Closed')
  // t('completed', 'Completed')
  // t('expired', 'Expired')
  // t('cancelled', 'Cancelled')

  let columns = [
    { header: t('datePrescribed', 'Date prescribed'), key: 'created' },
    { header: t('patientName', 'Patient name'), key: 'patient' },
    { header: t('prescribedBy', 'Prescribed by'), key: 'prescriber' },
    { header: t('prescribedMedications', 'Prescribed medications'), key: 'drugs' },
    { header: t('lastDispenser', 'Last dispenser'), key: 'lastDispenser' },
    { header: t('status', 'Status'), key: 'status' },
  ];

  // add the locations column, if enabled
  if (config.locationBehavior?.locationColumn?.enabled) {
    columns = [...columns.slice(0, 3), { header: t('location', 'Location'), key: 'location' }, ...columns.slice(3)];
  }

  return (
    <div className={styles.patientListTableContainer}>
      {isLoading && <DataTableSkeleton role="progressbar" />}
      {error && (
        <div className={styles.filterEmptyState}>
          <Layer>
            <Tile className={styles.filterEmptyStateTile}>
              <p className={styles.filterEmptyStateContent}>
                {t('errorLoadingPrescriptions', 'Error loading prescriptions')}
              </p>
              <p className={styles.filterEmptyStateHelper}>
                {getUserFacingErrorMessage(
                  error,
                  t(
                    'errorLoadingPrescriptionsMessage',
                    'No se pudieron cargar las prescripciones. Intente nuevamente.',
                  ),
                  { logContext: 'Load dispensing prescriptions table' },
                )}
              </p>
            </Tile>
          </Layer>
        </div>
      )}
      {prescriptionsTableRows && (
        <>
          <DataTable rows={prescriptionsTableRows} headers={columns} isSortable>
            {({ rows, headers, getExpandHeaderProps, getHeaderProps, getRowProps, getTableProps }) => (
              <TableContainer>
                <Table {...getTableProps()} useZebraStyles>
                  <TableHead>
                    <TableRow>
                      <TableExpandHeader {...getExpandHeaderProps()} />
                      {headers.map((header) => {
                        const { key, ...headerProps } = getHeaderProps({ header });
                        return (
                          <TableHeader key={key} {...headerProps}>
                            {header.header}
                          </TableHeader>
                        );
                      })}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => {
                      const { key, ...rowProps } = getRowProps({ row });
                      return (
                        <React.Fragment key={row.id}>
                          <TableExpandRow {...rowProps}>
                            {row.cells.map((cell) => (
                              <TableCell key={cell.id}>
                                {cell.id.endsWith('created') ? (
                                  formatDatetime(parseDate(cell.value))
                                ) : cell.id.endsWith('patient') ? (
                                  <PatientInfoCell patient={cell.value} />
                                ) : cell.id.endsWith('drugs') ? (
                                  <ul
                                    aria-label={t('prescribedMedications', 'Prescribed medications')}
                                    className={styles.prescribedMedications}
                                  >
                                    {String(cell.value)
                                      .split('; ')
                                      .filter(Boolean)
                                      .map((medication) => (
                                        <li key={medication}>{medication}</li>
                                      ))}
                                  </ul>
                                ) : cell.id.endsWith('status') ? (
                                  cell.value ? (
                                    <Tag size="sm" type={getPrescriptionStatusTagType(cell.value)}>
                                      {t(cell.value)}
                                    </Tag>
                                  ) : (
                                    '—'
                                  )
                                ) : (
                                  cell.value
                                )}
                              </TableCell>
                            ))}
                          </TableExpandRow>
                          {row.isExpanded ? (
                            <TableExpandedRow colSpan={headers.length + 1}>
                              {row.cells.find((cell) => cell.id.endsWith('patient'))?.value?.uuid && (
                                <PrescriptionExpanded
                                  encounterUuid={row.id}
                                  patientUuid={row.cells.find((cell) => cell.id.endsWith('patient')).value.uuid}
                                />
                              )}
                            </TableExpandedRow>
                          ) : (
                            <TableExpandedRow className={styles.hiddenRow} colSpan={headers.length + 1} />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </DataTable>
          {prescriptionsTableRows?.length === 0 && (
            <div className={styles.filterEmptyState}>
              <Layer>
                <Tile className={styles.filterEmptyStateTile}>
                  <p className={styles.filterEmptyStateContent}>
                    {t('noPrescriptionsToDisplay', 'No prescriptions to display')}
                  </p>
                  <p className={styles.filterEmptyStateHelper}>{t('checkFilters', 'Check the filters above')}</p>
                </Tile>
              </Layer>
            </div>
          )}
          {prescriptionsTableRows?.length > 0 && (
            <div className={styles.paginationContainer}>
              <TablePagination
                page={page}
                pageSize={pageSize}
                pageSizes={[10, 20, 30, 40, 50, 100]}
                totalItems={totalOrders}
                onChange={({ page: newPage, pageSize: newPageSize }) => {
                  if (newPageSize !== pageSize) {
                    setPage(1);
                  } else {
                    setPage(newPage);
                  }
                  setPageSize(newPageSize);
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PrescriptionsTable;

function getPrescriptionStatusTagType(status: string): 'blue' | 'green' | 'purple' | 'red' | 'gray' {
  switch (status) {
    case 'active':
      return 'blue';
    case 'completed':
      return 'green';
    case 'paused':
      return 'purple';
    case 'cancelled':
    case 'closed':
    case 'expired':
      return 'red';
    default:
      return 'gray';
  }
}
