import { Button, Layer, Tile } from '@carbon/react';
import { useLayoutType } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyDataIllustration } from './empty-data-illustration.component';
import styles from './empty-state.scss';

export interface EmptyStateProps {
  readonly displayText: string;
  readonly headerTitle: string;
  readonly launchForm?: () => void;
  /** Says something more precise than "there are no … to display". */
  readonly message?: string;
  /** Other actions, before the one that opens the form. */
  readonly children?: React.ReactNode;
}

/** Lowercases a title for use inside a sentence, keeping acronyms such as VIH or CRED. */
function toSentenceText(text: string) {
  return text.replace(/\p{L}+/gu, (word) =>
    word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase(),
  );
}

export const EmptyState: React.FC<EmptyStateProps> = (props) => {
  const { t } = useTranslation('@sihsalus/esm-patient-chart-app');
  const isTablet = useLayoutType() === 'tablet';
  const launchForm = props.launchForm;
  const displayText = toSentenceText(props.displayText);

  return (
    <Layer className={styles.layer}>
      <Tile className={styles.tile}>
        <div className={isTablet ? styles.tabletHeading : styles.desktopHeading}>
          <h4>{props.headerTitle}</h4>
        </div>
        <EmptyDataIllustration />
        <p className={styles.content}>
          {props.message ??
            t('emptyStateText', 'There are no {{displayText}} to display for this patient', {
              displayText,
              // React escapes interpolated text when rendering it. Disabling the
              // i18next HTML escaping here prevents safe characters such as "/"
              // from being displayed as literal entities (for example &#x2F;).
              interpolation: { escapeValue: false },
            })}
        </p>
        {(props.children || launchForm) && (
          <div className={styles.action}>
            {props.children}
            {launchForm && (
              <Button onClick={launchForm} kind="ghost" size={isTablet ? 'lg' : 'sm'}>
                {t('record', 'Record')} {displayText}
              </Button>
            )}
          </div>
        )}
      </Tile>
    </Layer>
  );
};
