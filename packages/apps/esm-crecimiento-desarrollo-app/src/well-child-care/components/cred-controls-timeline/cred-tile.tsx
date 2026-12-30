import classNames from 'classnames';
import dayjs from 'dayjs';
import React from 'react';

import type { ControlStatus } from '../../../hooks/useCREDSchedule';

import { CredControlStatus } from './cred-control-status.component';
import styles from './cred-matrix.scss';

export interface CredTileProps {
  label: string;
  date: Date;
  status: ControlStatus;
}

const CredTile: React.FC<CredTileProps> = ({ label, date, status }) => (
  <li className={classNames(styles.control, styles[status])}>
    <span className={styles.controlAge}>{label}</span>
    <time className={styles.controlDate} dateTime={dayjs(date).format('YYYY-MM-DD')}>
      {dayjs(date).format('DD/MM/YYYY')}
    </time>
    <CredControlStatus
      status={status === 'overdue' ? 'missed' : status}
      // Most of the calendar is still ahead; repeating it on every tile hides what matters now.
      className={status === 'future' ? 'cds--visually-hidden' : undefined}
    />
  </li>
);

export default CredTile;
