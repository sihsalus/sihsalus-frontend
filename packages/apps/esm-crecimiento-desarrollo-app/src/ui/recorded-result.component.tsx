import { WarningAltFilled } from '@carbon/react/icons';
import React from 'react';
import { useTranslation } from 'react-i18next';

import styles from './recorded-result.scss';

interface RecordedResultProps {
  needsAttention: boolean;
  date?: string;
  children: React.ReactNode;
}

/** Marks a result outside the expected one with a named icon, so color is never the only cue. */
export function RecordedResult({ needsAttention, date, children }: RecordedResultProps) {
  const { t } = useTranslation('@sihsalus/esm-cred-app');

  return (
    <>
      {needsAttention ? (
        <span className={styles.attention}>
          <WarningAltFilled size={16} aria-label={t('needsAttention', 'Requiere atención')} />
          <span>{children}</span>
        </span>
      ) : (
        children
      )}
      {date && <span className={styles.date}>{date}</span>}
    </>
  );
}
