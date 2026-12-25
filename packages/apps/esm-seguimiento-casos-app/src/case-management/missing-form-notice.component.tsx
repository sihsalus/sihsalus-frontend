import { InlineNotification } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

import styles from './missing-form-notice.scss';

/** Explains why nothing can be recorded when the content of the system does not bring the form of the program. */
const MissingFormNotice: React.FC = () => {
  const { t } = useTranslation();

  return (
    <InlineNotification
      className={styles.notice}
      hideCloseButton
      kind="info"
      lowContrast
      subtitle={t('missingFormDetail', 'Ask the system administrator to install it or to set it up.')}
      title={t('missingForm', 'There is no form to record this follow-up')}
    />
  );
};

export default MissingFormNotice;
