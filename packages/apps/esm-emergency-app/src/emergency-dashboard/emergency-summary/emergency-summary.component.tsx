import { SkeletonText, Tag } from '@carbon/react';
import { WarningAltFilled } from '@carbon/react/icons';
import { useConfig } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { PriorityTag } from '../../components/priority-tag.component';
import type { Config } from '../../config-schema';
import { triagePriorities } from '../../emergency-workflow/utils';
import { useNow } from '../../hooks/useNow';
import {
  type EmergencyQueueEntry,
  type EmergencyQueueFilters,
  useEmergencyQueueEntries,
} from '../../resources/emergency.resource';
import { getAssignedPriority, getPriorityConfigByLevel } from '../../utils/priority-helpers';
import { isBeforeAttention } from '../../utils/stage';
import {
  formatMinutes,
  getExceededLimitInMinutes,
  getMinutesInEmergency,
  isWaitingForAttention,
} from '../../utils/waiting-time';
import styles from './emergency-summary.scss';

interface EmergencySummaryProps {
  filters?: EmergencyQueueFilters;
}

/** How many patients there are in triage and in each priority, and how long they have been waiting. */
const EmergencySummary: React.FC<EmergencySummaryProps> = ({ filters }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const { error, queueEntries } = useEmergencyQueueEntries(filters);

  // The list of patients already tells the error.
  if (error && !queueEntries) return null;

  return (
    <ul aria-label={t('patientsByPriority', 'Pacientes por prioridad')} className={styles.summary}>
      <SummaryGroup
        patients={queueEntries?.filter((queueEntry) => isBeforeAttention(queueEntry, config))}
        tag={
          <Tag as="span" size="sm" type="gray">
            {t('triage', 'Triaje')}
          </Tag>
        }
      />
      {triagePriorities.map((level) => {
        const priority = getPriorityConfigByLevel(level, config.priorityConfigs);
        return (
          priority && (
            <SummaryGroup
              key={level}
              patients={queueEntries?.filter((queueEntry) => getAssignedPriority(queueEntry, config) === level)}
              tag={<PriorityTag color={priority.color} label={priority.label} />}
            />
          )
        );
      })}
    </ul>
  );
};

interface SummaryGroupProps {
  /** Undefined until they are read. */
  patients?: Array<EmergencyQueueEntry>;
  tag: React.ReactNode;
}

const SummaryGroup: React.FC<SummaryGroupProps> = ({ patients, tag }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const now = useNow();
  const waitingPatients = patients?.filter((patient) => isWaitingForAttention(patient, config)) ?? [];
  const longestWait = Math.max(...waitingPatients.map((patient) => getMinutesInEmergency(patient, config, now)));
  const isLate = waitingPatients.some((patient) => getExceededLimitInMinutes(patient, config, now) != null);

  return (
    <li className={classNames(styles.group, { [styles.late]: isLate })}>
      {tag}
      {patients ? (
        <>
          <span className={styles.number}>
            {patients.length}
            {isLate && <WarningAltFilled aria-label={t('overTheLimit', 'Fuera del tiempo límite')} />}
          </span>
          <span className={styles.wait}>
            {waitingPatients.length > 0
              ? // The time is not divided between two lines.
                t('longestWait', 'Mayor espera: {{time}}', {
                  time: formatMinutes(longestWait).replaceAll(' ', '\u00a0'),
                })
              : t('nobodyWaiting', 'Nadie en espera')}
          </span>
        </>
      ) : (
        <SkeletonText lineCount={2} paragraph />
      )}
    </li>
  );
};

export default EmergencySummary;
