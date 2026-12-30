import { Loading } from '@carbon/react';
import { getCoreTranslation } from '@openmrs/esm-framework';
import React from 'react';

import styles from './loading.scss';

const LoadingIcon: React.FC = () => (
  <div className={styles['centerLoadingSVG']}>
    <Loading description={getCoreTranslation('loading')} role="progressbar" withOverlay={false} small />
  </div>
);

export default LoadingIcon;
