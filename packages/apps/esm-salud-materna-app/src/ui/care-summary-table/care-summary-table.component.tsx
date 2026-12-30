import {
  Button,
  DataTableSkeleton,
  InlineLoading,
  InlineNotification,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { formatDate, formatTime, parseDate } from '@openmrs/esm-framework';
import { CardHeader, EmptyState, ErrorState, getObservationAnswer } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useMaternalFormIdentifierLauncher } from '../../hooks/useMaternalFormLauncher';
import type { RecordedControl, RecordedControls } from '../../hooks/useRecordedControls';
import styles from './care-summary-table.scss';

export interface ControlRow {
  id: string;
  label: string;
  /** Concepts of the answer. Several of them are read together, as in a blood pressure: 120/80. */
  concepts?: Array<string | undefined>;
  /** For what is not an answer of the form. */
  render?: (control: RecordedControl) => string;
}

interface CareSummaryTableProps extends RecordedControls {
  patientUuid: string;
  title: string;
  help?: string;
  emptyStateText: string;
  formUuid: string;
  editPrivilege: string;
  /** What each column is, in singular. */
  recordName?: string;
  rows: ControlRow[];
}

const missingAnswer = '—';

function readAnswer({ observations }: RecordedControl, conceptUuid?: string): string {
  if (!conceptUuid) return '';
  return observations
    .filter(({ concept }) => concept?.uuid === conceptUuid)
    .map((observation) =>
      // Numbers as they were written: the text of the server drops the decimals of some of them.
      typeof observation.value === 'number' ? String(observation.value) : getObservationAnswer(observation),
    )
    .filter(Boolean)
    .join(', ');
}

function readRow(control: RecordedControl, { concepts = [], render }: ControlRow): string {
  if (render) return render(control);
  const answers = concepts.map((concept) => readAnswer(control, concept));
  return answers.some(Boolean) ? answers.map((answer) => answer || missingAnswer).join('/') : '';
}

/** One column for each recorded control, in order, and one row for each answer that any of them has. */
const CareSummaryTable: React.FC<CareSummaryTableProps> = ({
  controls,
  editPrivilege,
  emptyStateText,
  error,
  formUuid,
  hasPregnancyRecord,
  help,
  isLoading,
  isValidating,
  mutate,
  patientUuid,
  recordName,
  rows,
  title,
}) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const columnName = recordName ?? t('control', 'Control');
  const { launchForm } = useMaternalFormIdentifierLauncher(formUuid, title, patientUuid);
  const addControl = () => launchForm('', mutate);
  const scrollArea = useRef<HTMLElement>(null);

  // The latest control is the one that is looked for first.
  useEffect(() => {
    if (!isLoading && controls.length && scrollArea.current) {
      scrollArea.current.scrollLeft = scrollArea.current.scrollWidth;
    }
  }, [controls.length, isLoading]);

  if (error) return <ErrorState error={error} headerTitle={title} />;
  if (isLoading) return <DataTableSkeleton role="progressbar" aria-label={t('loadingData', 'Loading records')} />;

  if (!controls.length) {
    return (
      <RequirePrivilege
        privilege={editPrivilege}
        fallback={<EmptyState headerTitle={title} displayText={emptyStateText} />}
      >
        <EmptyState headerTitle={title} displayText={emptyStateText} launchForm={addControl} />
      </RequirePrivilege>
    );
  }

  const recordedRows = rows
    .map((row) => ({ ...row, answers: controls.map((control) => readRow(control, row)) }))
    .filter(({ answers }) => answers.some(Boolean));

  return (
    <div className={styles.widgetCard}>
      <CardHeader title={title}>
        {isValidating ? <InlineLoading /> : null}
        <RequirePrivilege privilege={editPrivilege} hideUnauthorized>
          <Button kind="ghost" renderIcon={Add} onClick={addControl}>
            {t('add', 'Add')}
          </Button>
        </RequirePrivilege>
      </CardHeader>
      {help ? <p className={styles.help}>{help}</p> : null}
      {hasPregnancyRecord === false ? (
        <InlineNotification
          className={styles.notice}
          hideCloseButton
          kind="info"
          lowContrast
          title={t('noPregnancyRecord', 'No current pregnancy recorded')}
          subtitle={t(
            'noPregnancyRecordControls',
            'All the controls of this patient are shown, including those of other pregnancies.',
          )}
        />
      ) : null}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a wide table has to be scrollable with the keyboard */}
      <section className={styles.tableContainer} aria-label={title} ref={scrollArea} tabIndex={0}>
        <Table className={styles.table} aria-label={title} size="sm" useZebraStyles>
          <TableHead>
            <TableRow>
              <TableHeader className={styles.rowHeading}>{columnName}</TableHeader>
              {controls.map(({ date, id }, index) => (
                <TableHeader key={id}>
                  <span className={styles.controlNumber}>{`${columnName} ${index + 1}`}</span>
                  <span className={styles.controlDate}>
                    {formatDate(parseDate(date), { noToday: true, time: false })}
                  </span>
                  <span className={styles.controlDate}>{formatTime(parseDate(date))}</span>
                </TableHeader>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {recordedRows.map(({ answers, id, label }) => (
              <TableRow key={id}>
                <th className={styles.rowHeading} scope="row">
                  {label}
                </th>
                {answers.map((answer, index) => (
                  <TableCell key={controls[index].id}>{answer || missingAnswer}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
};

export default CareSummaryTable;
