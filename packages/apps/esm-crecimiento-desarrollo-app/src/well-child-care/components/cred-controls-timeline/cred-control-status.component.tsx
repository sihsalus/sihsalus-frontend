import { CheckmarkFilled, CircleDash, CloseOutline, EventSchedule, Time, WarningFilled } from '@carbon/react/icons';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import type { ControlStatus } from '../../../hooks/useCREDSchedule';

import styles from './cred-control-status.scss';

/** `missed` is a past age window: NTS 238 counts from the last control, so it is not recovered. */
export type CredControlStatusType = ControlStatus | 'missed';

const statusIcons: Record<CredControlStatusType, typeof CheckmarkFilled> = {
  completed: CheckmarkFilled,
  scheduled: EventSchedule,
  overdue: WarningFilled,
  missed: CloseOutline,
  pending: Time,
  future: CircleDash,
};

interface CredControlStatusProps {
  status: CredControlStatusType;
  className?: string;
}

/** Status shown with an icon and a word, so it never depends on color alone. */
export function CredControlStatus({ status, className }: CredControlStatusProps) {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const Icon = statusIcons[status];
  const labels: Record<CredControlStatusType, string> = {
    completed: t('statusCompleted', 'Realizado'),
    scheduled: t('statusScheduled', 'Programado'),
    overdue: t('statusOverdue', 'Vencido'),
    missed: t('statusMissed', 'No realizado'),
    pending: t('statusPending', 'Pendiente'),
    future: t('statusFuture', 'Futuro'),
  };

  return (
    <span className={classNames(styles.status, styles[status], className)}>
      <Icon size={16} aria-hidden="true" />
      {labels[status]}
    </span>
  );
}
