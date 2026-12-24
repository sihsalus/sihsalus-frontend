import { formatDate, parseDate } from '@openmrs/esm-framework';
import { orderPriorities } from '@openmrs/esm-patient-common-lib';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import styles from '../components/order-details-table.scss';
import { getScheduledDay, orderStates } from '../utils/order-state';
import type { OrderRow } from './useOrderRows';

export interface OrderColumn {
  key: string;
  header: string;
  compare: (a: OrderRow, b: OrderRow) => number;
  render: (row: OrderRow) => ReactNode;
}

/** The same columns for the screen and for paper, which has no "today". The first one names the order. */
export function useOrderColumns({ noToday = false } = {}): Array<OrderColumn> {
  const { t } = useTranslation();

  return [
    {
      key: 'order',
      header: t('order', 'Order'),
      compare: (a, b) => a.name.localeCompare(b.name),
      render: ({ name, order, type }) => (
        <>
          {name}
          <small>
            {type.label} · <span className={styles.nowrap}>{order.orderNumber}</span>
          </small>
        </>
      ),
    },
    {
      key: 'status',
      header: t('status', 'Status'),
      compare: (a, b) => orderStates.indexOf(a.state.value) - orderStates.indexOf(b.state.value),
      render: ({ state }) => (
        <span className={styles.pill} data-state={state.value}>
          {state.label}
        </span>
      ),
    },
    {
      key: 'priority',
      header: t('priority', 'Priority'),
      compare: (a, b) => orderPriorities.indexOf(a.priority.value) - orderPriorities.indexOf(b.priority.value),
      render: ({ order, priority }) => {
        const scheduledDay = getScheduledDay(order);
        return (
          <>
            <span className={styles.pill} data-priority={priority.value}>
              {priority.label}
            </span>
            {scheduledDay && <small>{formatDate(scheduledDay, { noToday, time: false })}</small>}
          </>
        );
      },
    },
    {
      key: 'requested',
      header: t('requested', 'Requested'),
      compare: (a, b) => a.order.dateActivated.localeCompare(b.order.dateActivated),
      render: ({ order, requester }) => (
        <>
          <span className={styles.nowrap}>{formatDate(parseDate(order.dateActivated), { noToday, time: true })}</span>
          <small>{requester}</small>
        </>
      ),
    },
  ];
}
