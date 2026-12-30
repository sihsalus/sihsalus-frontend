import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAmountFormat } from '../helpers';
import styles from './amount-table.scss';

export interface AmountRow {
  amount: number;
  name: string;
  /** What else is known about it, one thing under the other. */
  notes?: Array<string>;
  uuid: string;
}

export interface AmountTotal {
  amount: number;
  /** Whether it is the one to look at first. */
  isMain?: boolean;
  name: string;
}

interface AmountTableProps {
  /** What to say when there are no rows. */
  emptyText?: string;
  /** What the names of the rows are. */
  header: string;
  /** What the table is, for whoever does not see where it is. */
  label: string;
  renderAction?: (row: AmountRow) => React.ReactNode;
  rows: Array<AmountRow>;
  totals?: Array<AmountTotal>;
}

/** Amounts one under the other as in a receipt, which stay legible in a phone and on paper. */
export const AmountTable: React.FC<AmountTableProps> = ({
  emptyText,
  header,
  label,
  renderAction,
  rows,
  totals = [],
}) => {
  const { t } = useTranslation();
  const formatAmount = useAmountFormat();

  return (
    <table aria-label={label} className={styles.table}>
      <thead>
        <tr>
          <th scope="col">{header}</th>
          <th className={styles.amount} scope="col">
            {t('amount', 'Amount')}
          </th>
          {renderAction ? <td className={styles.action} /> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.uuid}>
            <th scope="row">
              {row.name}
              {row.notes?.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </th>
            <td className={styles.amount}>{formatAmount(row.amount)}</td>
            {renderAction ? <td className={styles.action}>{renderAction(row)}</td> : null}
          </tr>
        ))}
        {rows.length ? null : (
          <tr>
            <td colSpan={2}>{emptyText}</td>
          </tr>
        )}
      </tbody>
      {totals.length ? (
        <tfoot>
          {totals.map(({ amount, isMain, name }) => (
            <tr className={isMain ? styles.main : undefined} key={name}>
              <th scope="row">{name}</th>
              <td className={styles.amount}>{formatAmount(amount)}</td>
              {renderAction ? <td className={styles.action} /> : null}
            </tr>
          ))}
        </tfoot>
      ) : null}
    </table>
  );
};
