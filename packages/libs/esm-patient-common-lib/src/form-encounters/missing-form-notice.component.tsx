import { InlineNotification } from '@carbon/react';
import { getCoreTranslation } from '@openmrs/esm-framework';
import React from 'react';

import styles from './missing-form-notice.scss';

/** Explains why nothing can be recorded when the content of the system does not bring the form. */
export const MissingFormNotice: React.FC = () => (
  <InlineNotification
    className={styles.notice}
    hideCloseButton
    kind="info"
    lowContrast
    subtitle={getCoreTranslation('missingFormDetail')}
    title={getCoreTranslation('missingForm')}
  />
);
