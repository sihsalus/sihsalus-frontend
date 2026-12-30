import { Button } from '@carbon/react';
import { useAppContext } from '@openmrs/esm-framework';
import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type WardViewContext } from '../types';
import styles from './ward-view-header.scss';

/** What the page could not read, so that nobody takes what is missing for what there is. */
const WardFailures: React.FC = () => {
  const { t } = useTranslation();
  const [isRetrying, setIsRetrying] = useState(false);
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const { admissionsFailure, bedsFailure, mutate, requestsFailure } = wardPatientGroupDetails ?? {};
  const parts = [
    admissionsFailure ? t('admittedPatients', 'admitted patients') : '',
    bedsFailure ? t('beds', 'beds') : '',
    requestsFailure ? t('requests', 'admission requests') : '',
  ].filter(Boolean);

  if (!parts.length) {
    return null;
  }

  return (
    <div className={styles.failures}>
      <InlineNotice
        kind="error"
        subtitle={t('wardIncompleteHelp', 'Missing or out of date: {{parts}}.', { parts: parts.join(', ') })}
        title={t('wardIncomplete', 'The ward could not be read completely')}
      />
      <Button
        disabled={isRetrying}
        kind="tertiary"
        onClick={async () => {
          setIsRetrying(true);
          await mutate().catch(() => undefined);
          setIsRetrying(false);
        }}
        size="sm"
      >
        {t('retry', 'Retry')}
      </Button>
    </div>
  );
};

export default WardFailures;
