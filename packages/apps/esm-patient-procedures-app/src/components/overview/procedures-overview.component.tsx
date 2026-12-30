import {
  Button,
  DataTable,
  DataTableSkeleton,
  InlineLoading,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Add } from '@carbon/react/icons';
import {
  CardHeader,
  EmptyCard,
  ErrorState,
  isDesktop as isDesktopLayout,
  launchWorkspace2,
  useConfig,
  useLayoutType,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { PatientChartPagination } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../config-schema';
import { formatStartDate } from '../../format-start-date';
import { useProcedures } from '../../procedures.resource';
import styles from './procedures-overview.scss';

type ProceduresOverviewProps = {
  patientUuid: string;
};

const ProceduresOverviewTable: React.FC<ProceduresOverviewProps> = ({ patientUuid }) => {
  const { overviewPageSize } = useConfig<ConfigObject>();
  const { t } = useTranslation();
  const session = useSession();
  const canEdit = userHasAccess('app:hoja.clinica.procedimientos.editar', session?.user);
  const launchProceduresForm = useCallback(
    () => launchWorkspace2('procedures-form-workspace', { formContext: 'creating' }),
    [],
  );
  const headerTitle = t('procedures', 'Procedures');
  const displayText = t('procedures_lower', 'procedures');
  const pageUrl = `\${openmrsSpaBase}/patient/${patientUuid}/chart/procedures`;
  const urlLabel = t('seeAll', 'See all');
  const layout = useLayoutType();
  const isDesktop = isDesktopLayout(layout);

  const { procedures, error, isLoading, isValidating } = useProcedures(patientUuid);

  const headers = useMemo(
    () => [
      { key: 'display', header: t('procedure', 'Procedure') },
      { key: 'startDateTimeRender', header: t('date', 'Date') },
      { key: 'status', header: t('status', 'Status') },
    ],
    [t],
  );

  const tableRows = useMemo(
    () =>
      procedures?.map((p) => ({
        id: p.uuid,
        display: p.display ?? p.procedureNonCoded ?? '',
        startDateTimeRender: formatStartDate(p),
        status: p.status?.display ?? '--',
      })),
    [procedures],
  );
  const { results: paginatedRows, currentPage, goTo } = usePagination(tableRows, overviewPageSize);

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
          overflowMenuOnHover={isDesktop}
          rows={paginatedRows}
          size={isDesktop ? 'sm' : 'lg'}
          useZebraStyles
        >
          {({ rows, headers, getHeaderProps, getTableProps }) => (
            <>
              <TableContainer className={styles.tableContainer}>
                <Table
                  {...getTableProps()}
                  className={styles.table}
                  aria-label={t('proceduresOverview', 'Procedures overview')}
                >
                  <TableHead>
                    <TableRow>
                      {headers.map((header) => (
                        <TableHeader {...getHeaderProps({ header })} key={header.key}>
                          {header.header}
                        </TableHeader>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.cells.map((cell) => (
                          <TableCell key={cell.id}>{cell.value}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </DataTable>
        <PatientChartPagination
          currentItems={paginatedRows.length}
          onPageNumberChange={({ page }) => goTo(page)}
          pageNumber={currentPage}
          pageSize={overviewPageSize}
          totalItems={procedures.length}
          dashboardLinkUrl={pageUrl}
          dashboardLinkLabel={urlLabel}
        />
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

const ProceduresOverview: React.FC<ProceduresOverviewProps> = ({ patientUuid }) => (
  <ProceduresOverviewTable key={patientUuid} patientUuid={patientUuid} />
);

export default ProceduresOverview;
