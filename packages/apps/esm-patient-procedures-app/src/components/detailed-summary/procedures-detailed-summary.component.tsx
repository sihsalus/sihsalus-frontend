import {
  Button,
  DataTable,
  DataTableSkeleton,
  InlineLoading,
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
} from '@carbon/react';
import { Add } from '@carbon/react/icons';
import {
  CardHeader,
  EmptyCard,
  ErrorState,
  formatDate,
  isDesktop as isDesktopLayout,
  launchWorkspace2,
  parseDate,
  useConfig,
  useLayoutType,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { compare, PatientChartPagination, useConditionTableSorting } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../config-schema';
import { formatStartDate } from '../../format-start-date';
import { useProcedures } from '../../procedures.resource';
import { ProceduresActionMenu } from '../action-menu/procedures-action-menu.component';
import styles from './procedures-detailed-summary.scss';

type ProceduresDetailedSummaryProps = {
  patient: fhir.Patient;
};

type ProcedureTableRow = {
  id: string;
  display: string;
  procedureType: string;
  bodySite: string;
  startDateTimeRender: string;
  endDateTimeRender: string;
  status: string;
  startTime?: number;
  endTime?: number;
};

const toTime = (dateTime?: string) => (dateTime ? parseDate(dateTime).getTime() : undefined);

const byText =
  (key: 'display' | 'procedureType' | 'bodySite' | 'status') => (a: ProcedureTableRow, b: ProcedureTableRow) =>
    a[key].localeCompare(b[key]);

const byTime = (key: 'startTime' | 'endTime') => (a: ProcedureTableRow, b: ProcedureTableRow) =>
  compare(a[key], b[key]);

const ProceduresDetailedTable = ({ patient }: ProceduresDetailedSummaryProps) => {
  const { t } = useTranslation();
  const { detailedViewPageSize } = useConfig<ConfigObject>();
  const session = useSession();
  const canEdit = userHasAccess('app:hoja.clinica.procedimientos.editar', session?.user);
  const headerTitle = t('procedures', 'Procedures');
  const displayText = t('procedures_lower', 'procedures');
  const layout = useLayoutType();
  const isDesktop = isDesktopLayout(layout);
  const launchProceduresForm = useCallback(
    () => launchWorkspace2('procedures-form-workspace', { formContext: 'creating' }),
    [],
  );

  const { procedures, error, isLoading, isValidating } = useProcedures(patient.id);

  const headers = useMemo(
    () => [
      { key: 'display', header: t('procedure', 'Procedure'), sortFunc: byText('display') },
      { key: 'procedureType', header: t('procedureType', 'Procedure type'), sortFunc: byText('procedureType') },
      { key: 'bodySite', header: t('bodySite', 'Body site'), sortFunc: byText('bodySite') },
      { key: 'startDateTimeRender', header: t('startDate', 'Start date'), sortFunc: byTime('startTime') },
      { key: 'endDateTimeRender', header: t('endDate', 'End date'), sortFunc: byTime('endTime') },
      { key: 'status', header: t('status', 'Status'), sortFunc: byText('status') },
    ],
    [t],
  );

  const tableRows: ProcedureTableRow[] = useMemo(
    () =>
      procedures?.map((p) => ({
        id: p.uuid,
        display: p.display ?? p.procedureNonCoded ?? '--',
        procedureType: p.procedureType?.name ?? '--',
        bodySite: p.bodySite?.display ?? '--',
        startDateTimeRender: formatStartDate(p),
        endDateTimeRender: p.endDateTime ? formatDate(parseDate(p.endDateTime), { mode: 'wide' }) : '--',
        status: p.status?.display ?? '--',
        startTime: toTime(p.startDateTime),
        endTime: toTime(p.endDateTime),
      })),
    [procedures],
  );

  const { sortedRows, sortRow, onHeaderClick } = useConditionTableSorting(headers, tableRows);
  const { results: paginatedRows, currentPage, goTo } = usePagination(sortedRows, detailedViewPageSize);

  if (isLoading) {
    return <DataTableSkeleton role="progressbar" zebra />;
  }

  if (error) {
    return <ErrorState error={error} headerTitle={headerTitle} />;
  }

  if (procedures?.length) {
    return (
      <div className={styles.widgetCard}>
        <CardHeader title={headerTitle}>
          <span>{isValidating ? <InlineLoading /> : null}</span>
          {canEdit ? (
            <Button
              kind="ghost"
              renderIcon={(props) => <Add size={16} {...props} />}
              iconDescription={t('addProcedure', 'Add procedure')}
              onClick={launchProceduresForm}
            >
              {t('add', 'Add')}
            </Button>
          ) : null}
        </CardHeader>
        <DataTable
          headers={headers}
          isSortable
          overflowMenuOnHover={isDesktop}
          rows={paginatedRows}
          sortRow={sortRow}
          size={isDesktop ? 'sm' : 'lg'}
          useZebraStyles
        >
          {({ rows, headers: carbonHeaders, getRowProps, getExpandedRowProps, getHeaderProps, getTableProps }) => (
            <>
              <TableContainer>
                <Table
                  {...getTableProps()}
                  className={styles.table}
                  aria-label={t('proceduresSummary', 'Procedures summary')}
                >
                  <TableHead>
                    <TableRow>
                      <TableExpandHeader aria-label="expand row" />
                      {carbonHeaders.map((header) => (
                        <TableHeader {...getHeaderProps({ header, onClick: onHeaderClick })} key={header.key}>
                          {header.header}
                        </TableHeader>
                      ))}
                      <TableHeader />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => {
                      const matchingProcedure = procedures?.find((p) => p.uuid === row.id);
                      return (
                        <React.Fragment key={row.id}>
                          <TableExpandRow {...getRowProps({ row })}>
                            {row.cells.map((cell) => (
                              <TableCell key={cell.id}>{cell.value}</TableCell>
                            ))}
                            <TableCell className="cds--table-column-menu">
                              <ProceduresActionMenu procedure={matchingProcedure} patientUuid={patient.id} />
                            </TableCell>
                          </TableExpandRow>
                          <TableExpandedRow colSpan={headers.length + 2} {...getExpandedRowProps({ row })}>
                            <p>
                              <strong>{t('duration', 'Duration')}: </strong>
                              {matchingProcedure?.duration
                                ? `${matchingProcedure.duration} ${matchingProcedure.durationUnit?.display ?? ''}`
                                : '--'}
                            </p>
                            <p>
                              <strong>{t('notes', 'Notes')}: </strong>
                              {matchingProcedure?.notes ?? '--'}
                            </p>
                          </TableExpandedRow>
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <PatientChartPagination
                currentItems={rows.length}
                totalItems={procedures.length}
                pageNumber={currentPage}
                pageSize={detailedViewPageSize}
                onPageNumberChange={({ page }: { page: number }) => goTo(page)}
              />
            </>
          )}
        </DataTable>
      </div>
    );
  }

  return (
    <EmptyCard
      displayText={displayText}
      headerTitle={headerTitle}
      launchForm={canEdit ? launchProceduresForm : undefined}
    />
  );
};

const ProceduresDetailedSummary = ({ patient }: ProceduresDetailedSummaryProps) => (
  <ProceduresDetailedTable key={patient.id} patient={patient} />
);

export default ProceduresDetailedSummary;
