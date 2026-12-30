import React from 'react';

import type { OrderNote } from '../hooks/useOrderNotes';
import styles from './order-notes.scss';

/** Short data of an order, one below the other. */
const OrderNotes: React.FC<{ notes: Array<OrderNote> }> = ({ notes }) =>
  notes.length ? (
    <dl className={styles.notes}>
      {notes.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  ) : null;

export default OrderNotes;
