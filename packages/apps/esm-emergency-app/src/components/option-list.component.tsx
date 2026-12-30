import React from 'react';
import styles from './option-list.scss';

interface OptionListProps {
  children: React.ReactNode;
  label: string;
}

/** The options that match what somebody writes. It goes right under the field. */
export const OptionList: React.FC<OptionListProps> = ({ children, label }) => (
  <ul aria-label={label} className={styles.options}>
    {children}
  </ul>
);

interface OptionProps {
  children: React.ReactNode;
  /** The list disappears after choosing: whoever uses a keyboard needs the focus back in the field. */
  onChoose: (isKeyboard: boolean) => void;
}

export const Option: React.FC<OptionProps> = ({ children, onChoose }) => (
  <li>
    <button className={styles.option} onClick={(event) => onChoose(event.detail === 0)} type="button">
      {children}
    </button>
  </li>
);
