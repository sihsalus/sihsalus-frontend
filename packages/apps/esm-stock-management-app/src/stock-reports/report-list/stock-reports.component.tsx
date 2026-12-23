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
  TableToolbar,
  TableToolbarAction,
  TableToolbarContent,
  TableToolbarMenu,
  TableToolbarSearch,
  Tile,
} from '@carbon/react';
import {
  CheckmarkOutline,
  Copy,
  Download,
  IncompleteCancel,
  MisuseOutline,
  View,
  WarningAltFilled,
} from '@carbon/react/icons';
import { isDesktop, restBaseUrl, TablePagination, useSession } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  APP_STOCKMANAGEMENT_REPORTS_VIEW,
  stockManagementReportsEditPrivilege,
  TASK_STOCKMANAGEMENT_REPORTS_MUTATE,
  URL_BATCH_JOB_ARTIFACT,
} from '../../constants';
import {
  BatchJobStatusCancelled,
  BatchJobStatusCompleted,
  BatchJobStatusExpired,
  BatchJobStatusFailed,
  BatchJobStatusPending,
} from '../../core/api/types/BatchJob';
import { PrivilegedView } from '../../core/components/privileged-view-component/privileged-view.component';
import { formatDisplayDateTime } from '../../core/utils/datetimeUtils';
import { handleMutate } from '../../utils';
import { useGetReports } from '../stock-reports.resource';
import NewReportActionButton from './new-report-button.component';
import StockReportParameters from './stock-report-parameters.component';
import StockReportStatus from './stock-report-status.component';
import styles from './stock-reports.scss';

const StockReports: React.FC = () => {
  const { t } = useTranslation();

  const handleRefresh = () => {
    handleMutate(`${restBaseUrl}/stockmanagement/batchjob?batchJobType=Report&v=default`);
  };
  const { reports, isLoading, currentPage, pageSizes, totalItems, goTo, currentPageSize, setPageSize } =
    useGetReports();

  const { user } = useSession();

  const canViewReports =
    user.privileges.filter((privilage) => privilage.display === APP_STOCKMANAGEMENT_REPORTS_VIEW).length > 0;

  const canCreateReport =
    user.privileges.filter((privilage) => privilage.display === TASK_STOCKMANAGEMENT_REPORTS_MUTATE).length > 0;

  const tableHeaders = useMemo(
    () => [
      {
        id: 0,
        header: t('report', 'Report'),
        key: 'report',
      },

      {
        id: 1,
        header: t('parameters', 'Parameters'),
        key: 'parameters',
      },
      {
        id: 2,
        header: t('dateRequested', 'Date Requested'),
        key: 'dateRequested',
      },
      {
        id: 3,
        header: t('requestedBy', 'Requested By'),
        key: 'requestedBy',
      },
      {
        id: 4,
        header: t('status', 'Status'),
        key: 'status',
      },
      {
        id: 5,
        header: t('timeTaken', 'Time Taken'),
        key: 'timeTaken',
      },
      {
        id: 8,
        header: t('actions', 'Actions'),
        key: 'actions',
      },
    ],
    [t],
  );

  const onDownloadReportClick = useCallback((uuid: string, fileExit: string | undefined | null) => {
    if (uuid) {
      window.open(URL_BATCH_JOB_ARTIFACT(uuid, true), '_blank', 'noopener,noreferrer');
    }
  }, []);

  const tableRows = useMemo(() => {
    return reports?.map((batchJob, index) => ({
      ...batchJob,
      checkbox: 'isBatchJobActive',
      id: batchJob?.uuid,
      key: `key-${batchJob?.uuid}`,
      uuid: `${batchJob?.uuid}`,
      batchJobType: batchJob?.batchJobType,
      dateRequested: formatDisplayDateTime(batchJob.dateCreated),
      parameters: <StockReportParameters model={reports[index]} />,
      report: batchJob?.description,
      requestedBy: batchJob?.owners?.map((p, index) => (
        <div key={`${batchJob.uuid}-owner-${index}`}>{`${p.ownerFamilyName} ${p.ownerGivenName}`}</div>
      )),
      status: (
        <>
          {batchJob.status === BatchJobStatusPending ? (
            <InlineLoading
              status={batchJob.status === BatchJobStatusPending ? 'active' : 'inactive'}
              iconDescription={t('loading', 'Loading')}
              description={
                batchJob.status === BatchJobStatusPending ? t('generatingReport', 'Generating report...') : ''
              }
            />
          ) : null}
          {batchJob.status === BatchJobStatusFailed && (
            <WarningAltFilled className="report-failed" title={batchJob.status} />
          )}
          {batchJob.status === BatchJobStatusCancelled && (
            <MisuseOutline className="report-cancelled" title={batchJob.status} />
          )}
          {batchJob.status === BatchJobStatusCompleted && (
            <CheckmarkOutline className="report-completed" title={batchJob.status} size={16} />
          )}
          {batchJob.status === BatchJobStatusExpired && (
            <IncompleteCancel className="report-expired" title={batchJob.status} />
          )}
        </>
      ),
      timeTaken: formatDuration(batchJob.dateCreated, batchJob.endTime),
      actions: (
        <div key={`${batchJob?.uuid}-actions`} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>
          {batchJob.outputArtifactViewable && batchJob.batchJobType === 'hide' && (
            <Button
              key={`${batchJob?.uuid}-actions-view`}
              type="button"
              size="sm"
              className="submitButton clear-padding-margin"
              iconDescription={t('edit', 'Edit')}
              kind="ghost"
              renderIcon={View}
              // onClick={(e) => onViewItem(batchJob.uuid, e)}
            />
          )}
          <RequirePrivilege privilege={stockManagementReportsEditPrivilege} hideUnauthorized>
            <Button
              type="button"
              size="sm"
              className="submitButton clear-padding-margin"
              iconDescription={'Copy'}
              kind="ghost"
              renderIcon={Copy}
              // onClick={() => onCloneReportClick(batchJob.uuid)}
            />
          </RequirePrivilege>
          {batchJob?.status === BatchJobStatusCompleted && (batchJob.outputArtifactSize ?? 0) > 0 && (
            <Button
              type="button"
              size="sm"
              className="submitButton clear-padding-margin"
              iconDescription={'Download'}
              kind="ghost"
              renderIcon={Download}
              onClick={() => onDownloadReportClick(batchJob.uuid, batchJob.outputArtifactFileExt)}
            />
          )}
        </div>
      ),
    }));
  }, [reports, onDownloadReportClick, t]);

  if (isLoading) {
    return <DataTableSkeleton role="progressbar" />;
  }

  return (
    <div className={styles.container}>
      <h2 className={styles.tableHeader}>{t('stockReportsTableHeader', 'List of reports requested by users.')}</h2>
      <DataTable rows={tableRows} headers={tableHeaders} isSortable useZebraStyles>
        {({ rows, headers, getHeaderProps, getTableProps, getRowProps, onInputChange }) => (
          <TableContainer>
            <TableToolbar
              style={{
                position: 'static',
                overflow: 'visible',
                backgroundColor: 'color',
              }}
            >
              <TableToolbarContent className={styles.toolbarContent}>
                <TableToolbarSearch
                  persistent
                  labelText={t('filterTable', 'Filter table')}
                  placeholder={t('filterTable', 'Filter table')}
                  onChange={onInputChange}
                />
                <TableToolbarMenu>
                  <TableToolbarAction className={styles.toolbarMenuAction} onClick={handleRefresh}>
                    {t('refresh', 'Refresh')}
                  </TableToolbarAction>
                </TableToolbarMenu>
                {canCreateReport && (
                  <RequirePrivilege privilege={stockManagementReportsEditPrivilege} hideUnauthorized>
                    <NewReportActionButton />
                  </RequirePrivilege>
                )}
              </TableToolbarContent>
            </TableToolbar>
            <Table {...getTableProps()}>
              <TableHead>
                <TableRow>
                  <TableExpandHeader />
                  {headers.map((header: any) => (
                    <TableHeader
                      {...getHeaderProps({
                        header,
                        isSortable: header.isSortable,
                      })}
                      className={isDesktop ? styles.desktopHeader : styles.tabletHeader}
                      key={`${header.key}`}
                    >
                      {header.header?.content ?? header.header}
                    </TableHeader>
                  ))}
                  <TableHeader></TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row: any, index) => {
                  return (
                    <React.Fragment key={row.id}>
                      <TableExpandRow
                        className={isDesktop ? styles.desktopRow : styles.tabletRow}
                        {...getRowProps({ row })}
                      >
                        {row.cells.map((cell: any) => (
                          <TableCell key={cell.id}>{cell.value}</TableCell>
                        ))}
                      </TableExpandRow>

                      {row.isExpanded ? (
                        <TableExpandedRow colSpan={headers.length + 2}>
                          <StockReportStatus model={reports[index]} />
                        </TableExpandedRow>
                      ) : (
                        <TableExpandedRow className={styles.hiddenRow} colSpan={headers.length + 2} />
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
            {!canViewReports ? (
              <PrivilegedView
                title={t('cannotViewStockReports', 'Cannot view stock reports')}
                description={t('noPermissionsToViewReports', 'You do not have permission to view reports')}
              />
            ) : rows.length === 0 ? (
              <div className={styles.tileContainer}>
                <Tile className={styles.tile}>
                  <div className={styles.tileContent}>
                    <p className={styles.content}>{t('noReportsToDisplay', 'No Stock reports to display')}</p>
                    <p className={styles.helper}>{t('checkFilters', 'Check the filters above')}</p>
                  </div>
                </Tile>
              </div>
            ) : null}
          </TableContainer>
        )}
      </DataTable>
      <TablePagination
        page={currentPage}
        pageSize={currentPageSize}
        pageSizes={pageSizes}
        itemsPerPageText={t('itemsPerPage', 'Items per page:')}
        pageNumberText={t('pageNumber', 'Page number')}
        pageRangeText={(_, total) => t('pageRangeText', 'of {{total}} pages', { total })}
        totalItems={totalItems}
        onChange={({ pageSize, page }) => {
          if (pageSize !== currentPageSize) {
            setPageSize(pageSize);
          }
          if (page !== currentPage) {
            goTo(page);
          }
        }}
        className={styles.paginationOverride}
      />
    </div>
  );
};

const formatDuration = (start: string, end: string) => {
  const startDate = new Date(start).getTime();
  const endDate = new Date(end).getTime();

  if (!startDate || !endDate) return '';

  const durationInMillis = endDate - startDate;
  const totalSeconds = Math.floor(durationInMillis / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds].map((unit) => String(unit).padStart(2, '0')).join(':');
};

export default StockReports;
