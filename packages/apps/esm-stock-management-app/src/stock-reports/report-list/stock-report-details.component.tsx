import { formatDatetime, parseDate } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type BatchJob, BatchJobStatusCancelled, parseParametersToMap } from '../../core/api/types/BatchJob';
import { RowFact, RowFacts } from '../../core/components/list-page/list-page.component';

/** What a report was asked with, or how far its generation went: one line for each value. */
export const ReportValues: React.FC<{ ignoredLines?: Array<string>; text?: string | null }> = ({
  ignoredLines,
  text,
}) => (
  <>
    {Object.entries(parseParametersToMap(text, ignoredLines) ?? {}).map(([key, { description, display, value }]) => (
      <p key={key}>{[description ?? key, display ?? value].filter(Boolean).join(': ')}</p>
    ))}
  </>
);

/** How the generation of a report went. */
const StockReportDetails: React.FC<{ report: BatchJob }> = ({ report }) => {
  const { t } = useTranslation();
  const dates = [
    { date: report.startTime, name: t('started', 'Started') },
    { date: report.completedDate ?? report.endTime, name: t('ended', 'Ended') },
    {
      date: report.status === BatchJobStatusCancelled ? report.cancelledDate : null,
      name: t('cancelled', 'Cancelled'),
      reason: report.cancelReason,
    },
    { date: report.expiration, name: t('expires', 'Expires') },
  ];

  return (
    <RowFacts>
      {dates
        .filter(({ date }) => date)
        .map(({ date, name, reason }) => (
          <RowFact key={name} name={name}>
            <p>{formatDatetime(parseDate(String(date)))}</p>
            {reason ? <p>{reason}</p> : null}
          </RowFact>
        ))}
      {report.executionState ? (
        <RowFact name={t('executionState', 'Execution state')}>
          <ReportValues text={report.executionState} />
        </RowFact>
      ) : null}
      {report.exitMessage ? <RowFact name={t('exitMessage', 'Message')}>{report.exitMessage}</RowFact> : null}
    </RowFacts>
  );
};

export default StockReportDetails;
