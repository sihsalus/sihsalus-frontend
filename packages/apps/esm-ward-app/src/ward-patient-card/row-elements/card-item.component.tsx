import { Button } from '@carbon/react';
import { type CarbonIconType } from '@carbon/react/icons';
import React from 'react';
import { useCanEditWards } from '../../hooks/useCanEditWards';
import styles from '../ward-patient-card.scss';

interface CardItemProps {
  /** What somebody who can edit the wards may do about it. */
  action?: { label: string; onClick(): void };
  children: string;
  icon: CarbonIconType;
}

/** Something to attend to on the card of a patient. Its button goes below the text when both do not fit. */
export const CardItem: React.FC<CardItemProps> = ({ action, children, icon: Icon }) => {
  const canEdit = useCanEditWards();

  return (
    <>
      <Icon aria-hidden="true" size={20} />
      <div className={styles.itemContent}>
        <span>{children}</span>
        {action && canEdit ? (
          <Button className={styles.cardButton} kind="ghost" onClick={action.onClick} size="sm">
            {action.label}
          </Button>
        ) : null}
      </div>
    </>
  );
};
