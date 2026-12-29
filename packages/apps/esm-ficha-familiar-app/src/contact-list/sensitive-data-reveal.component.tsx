import { Button } from '@carbon/react';
import { View, ViewOff } from '@carbon/react/icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './sensitive-data-reveal.scss';

interface SensitiveDataRevealProps {
  children: React.ReactNode;
  /** What is hidden. */
  name: string;
}

/** Keeps something private out of sight, and does not even ask the server for it, until somebody needs it. */
const SensitiveDataReveal: React.FC<SensitiveDataRevealProps> = ({ children, name }) => {
  const { t } = useTranslation();
  const [isRevealed, setIsRevealed] = useState(false);
  const action = isRevealed ? t('hideSensitiveData', 'Hide') : t('revealSensitiveData', 'Show');

  return (
    <span className={styles.data}>
      {isRevealed ? <span>{children}</span> : null}
      <Button
        aria-label={`${action}: ${name}`}
        className={styles.button}
        kind="ghost"
        onClick={() => setIsRevealed(!isRevealed)}
        renderIcon={isRevealed ? ViewOff : View}
        size="sm"
      >
        {action}
      </Button>
    </span>
  );
};

export default SensitiveDataReveal;
