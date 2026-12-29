import { Button } from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { isDesktop, showModal, useLayoutType } from '@openmrs/esm-framework';
import React from 'react';
import { type RemovalModalProps } from './removal.modal';
import styles from './removal.scss';

interface RemovalSectionProps extends Omit<RemovalModalProps, 'close'> {
  children: string;
  /** The name that the application gives to `RemovalModal` in its routes. */
  modal: string;
  /** Why it cannot be removed now. */
  obstacle?: string;
}

/** The end of a form, where what it changes can be removed. */
export const RemovalSection: React.FC<RemovalSectionProps> = ({ children, modal, obstacle, ...confirmation }) => {
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';

  return (
    <div className={styles.section}>
      {obstacle ? (
        <p>{obstacle}</p>
      ) : (
        <Button
          className={styles.button}
          kind="danger--ghost"
          onClick={() => showModal(modal, { ...confirmation })}
          renderIcon={TrashCan}
          size={size}
        >
          {children}
        </Button>
      )}
    </div>
  );
};
