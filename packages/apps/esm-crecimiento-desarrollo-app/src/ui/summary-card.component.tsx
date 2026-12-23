import { Button, DataTableSkeleton } from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { CardHeader, ErrorState } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { CardHeaderActions } from './card-header-actions.component';
import styles from './summary-card.scss';

export interface SummaryCardRow {
  id: string;
  label: React.ReactNode;
  /** Null or undefined is shown as missing, so an empty record never looks like a normal one. */
  value?: React.ReactNode;
  action?: React.ReactNode;
}

interface SummaryCardProps {
  title: string;
  rows: SummaryCardRow[];
  status?: React.ReactNode;
  /** Opens the form that records these values. */
  onAdd?: () => void;
  canAdd?: boolean;
  isAddDisabled?: boolean;
  /** Replaces the Add button when the card leads somewhere else. */
  action?: React.ReactNode;
  notice?: React.ReactNode;
  note?: string;
  isLoading?: boolean;
  error?: Error | null;
  /** Shown between the rows and the note, for example a progress bar. */
  children?: React.ReactNode;
}

/** Latest records of one clinical area, in the same order and format on every CRED tab. */
export function SummaryCard({
  title,
  rows,
  status = null,
  onAdd,
  canAdd = false,
  isAddDisabled = false,
  action,
  notice,
  note,
  isLoading = false,
  error,
  children,
}: SummaryCardProps) {
  const { t } = useTranslation('@sihsalus/esm-cred-app');

  // A page that fails partway leaves the request loading, so the error goes first.
  if (error) {
    return <ErrorState error={error} headerTitle={title} />;
  }

  if (isLoading) {
    return (
      <DataTableSkeleton
        size="sm"
        rowCount={3}
        columnCount={2}
        showHeader={false}
        showToolbar={false}
        role="progressbar"
        aria-label={t('loadingData', 'Loading data...')}
      />
    );
  }

  return (
    <section className={styles.widgetCard}>
      <CardHeader title={title}>
        <CardHeaderActions
          status={status}
          showAction={action ? true : canAdd}
          action={
            action ??
            (onAdd && (
              <Button
                kind="ghost"
                size="sm"
                renderIcon={Add}
                onClick={canAdd ? onAdd : undefined}
                disabled={!canAdd || isAddDisabled}
                aria-label={`${t('add', 'Add')}: ${title}`}
              >
                {t('add', 'Add')}
              </Button>
            ))
          }
        />
      </CardHeader>
      <div className={styles.container}>
        {notice}
        {rows.length > 0 && (
          <dl className={styles.rows}>
            {rows.map(({ id, label, value, action: rowAction }) => (
              <div className={styles.row} key={id}>
                <dt className={styles.label}>{label}</dt>
                <dd className={styles.value}>
                  {value ?? <span className={styles.noData}>{t('noData', 'Sin datos')}</span>}
                </dd>
                {rowAction && <dd>{rowAction}</dd>}
              </div>
            ))}
          </dl>
        )}
        {children}
        {note && <p className={styles.note}>{note}</p>}
      </div>
    </section>
  );
}
