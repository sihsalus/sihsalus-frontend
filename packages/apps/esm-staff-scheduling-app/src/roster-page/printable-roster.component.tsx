import { formatDatetime, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatMonth } from '../dates';
import styles from './printable-roster.scss';
import { RosterLegend, type RosterRow, RosterTable } from './roster-table.component';

interface PrintableRosterProps {
  month: string;
  placeName?: string;
  printedOn: Date;
  rows: Array<RosterRow>;
}

/** The published month in one sheet, to put it where the staff can see it. It has no identity documents. */
export const PrintableRoster = React.forwardRef<HTMLDivElement, PrintableRosterProps>(function PrintableRoster(
  { month, placeName, printedOn, rows },
  ref,
) {
  const { t } = useTranslation();
  const session = useSession();

  return (
    <div className={styles.sheet} ref={ref}>
      <h1>
        {t('rosterOf', 'Programación de turnos de {{month}}', {
          interpolation: { escapeValue: false },
          month: formatMonth(month),
        })}
      </h1>
      <p>{[session?.sessionLocation?.display, placeName].filter(Boolean).join(' · ')}</p>
      <RosterTable
        isPrinted
        label={t('monthRoster', 'Rol del mes')}
        month={month}
        renderName={({ name }) => name}
        rows={rows}
      />
      <RosterLegend isPrinted shifts={rows.flatMap(({ shifts }) => shifts)} />
      <p className={styles.date}>
        {t('printedOn', 'Impreso el {{date}}', {
          date: formatDatetime(printedOn, { noToday: true }),
          interpolation: { escapeValue: false },
        })}
      </p>
    </div>
  );
});
