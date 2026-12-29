import { Link, Tag, type TagProps } from '@carbon/react';
import { Download } from '@carbon/react/icons';
import { formatDatetime, parseDate } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  APP_STOCKMANAGEMENT_REPORTS_VIEW,
  stockManagementReportsEditPrivilege,
  TASK_STOCKMANAGEMENT_REPORTS_MUTATE,
  URL_BATCH_JOB_ARTIFACT,
} from '../../constants';
import { type ResourceFilterCriteria, ResourceRepresentation } from '../../core/api/api';
import {
  type BatchJob,
  type BatchJobStatus,
  BatchJobStatusCompleted,
  BatchJobTypeReport,
  isBatchJobStillActive,
} from '../../core/api/types/BatchJob';
import { ListFilter } from '../../core/components/list-page/list-filter.component';
import { ListPage, RowNote } from '../../core/components/list-page/list-page.component';
import { useServerList } from '../../core/components/list-page/list-page.resource';
import { StockScopeNotice } from '../../core/components/stock-notice/stock-notice.component';
import { getReportTexts, readReportSystemName } from '../ReportType';
import NewReportActionButton from './new-report-button.component';
import StockReportDetails, { ReportValues } from './stock-report-details.component';

/** How often the list looks for a report that is still being generated. */
const refreshInterval = 5000;

interface ReportFilter extends ResourceFilterCriteria {
  batchJobType: string;
  status: string;
}

const ReportList: React.FC = () => {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const reports = useServerList<BatchJob, ReportFilter>(
    'batchjob',
    { batchJobType: BatchJobTypeReport, status, v: ResourceRepresentation.Default },
    {
      refreshInterval: (latest) =>
        latest?.data?.results?.some((report) => isBatchJobStillActive(report.status)) ? refreshInterval : 0,
    },
  );
  const statuses: Record<BatchJobStatus, { color: TagProps<'div'>['type']; label: string }> = {
    Pending: { color: 'blue', label: t('reportPending', 'Waiting') },
    Running: { color: 'blue', label: t('reportRunning', 'In progress') },
    Completed: { color: 'green', label: t('completed', 'Completed') },
    Failed: { color: 'red', label: t('reportFailed', 'Failed') },
    Cancelled: { color: 'gray', label: t('cancelled', 'Cancelled') },
    Expired: { color: 'gray', label: t('expired', 'Expired') },
  };

  // The ones asked for in other versions of the form were kept with their name in English.
  const getName = ({ description, parameters }: BatchJob) =>
    getReportTexts(t, readReportSystemName(parameters))?.name ?? description ?? '';

  return (
    <ListPage
      {...reports}
      actions={
        <RequirePrivilege
          hideUnauthorized
          privilege={[stockManagementReportsEditPrivilege, TASK_STOCKMANAGEMENT_REPORTS_MUTATE]}
        >
          <NewReportActionButton />
        </RequirePrivilege>
      }
      columns={[
        { header: t('report', 'Report'), key: 'report', render: getName, text: 'long' },
        {
          header: t('parameters', 'Parameters'),
          key: 'parameters',
          text: 'long',
          render: ({ parameters }) => <ReportValues ignoredLines={['param.report']} text={parameters} />,
        },
        {
          header: t('requested', 'Requested'),
          key: 'requested',
          render: ({ dateCreated, owners }) => (
            <>
              {dateCreated ? formatDatetime(parseDate(String(dateCreated))) : null}
              {owners?.map(({ ownerFamilyName, ownerGivenName, uuid }) => (
                <RowNote key={uuid}>{[ownerFamilyName, ownerGivenName].filter(Boolean).join(' ')}</RowNote>
              ))}
            </>
          ),
        },
        {
          header: t('status', 'Status'),
          key: 'status',
          text: 'short',
          render: (report) => (
            <Tag size="md" type={statuses[report.status]?.color ?? 'gray'}>
              {statuses[report.status]?.label ?? report.status}
            </Tag>
          ),
        },
      ]}
      details={{
        getName,
        render: (report) => <StockReportDetails report={report} />,
      }}
      emptyText={t('noReportsToDisplay', 'No stock reports to display')}
      filters={
        <ListFilter
          label={t('status', 'Status')}
          onChange={setStatus}
          options={Object.entries(statuses).map(([value, { label }]) => ({ label, value }))}
          value={status}
        />
      }
      isFiltered={Boolean(status)}
      notice={<StockScopeNotice />}
      onClear={() => setStatus('')}
      renderActions={(report) =>
        report.status === BatchJobStatusCompleted && report.outputArtifactSize > 0 ? (
          <Link
            aria-label={[t('download', 'Download'), getName(report)].filter(Boolean).join(': ')}
            href={URL_BATCH_JOB_ARTIFACT(report.uuid, true)}
            rel="noopener noreferrer"
            renderIcon={Download}
            target="_blank"
          >
            {t('download', 'Download')}
          </Link>
        ) : null
      }
      title={t('reports', 'Reports')}
    />
  );
};

const StockReports: React.FC = () => (
  <RequirePrivilege privilege={APP_STOCKMANAGEMENT_REPORTS_VIEW}>
    <ReportList />
  </RequirePrivilege>
);

export default StockReports;
