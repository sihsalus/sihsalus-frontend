import { Tag } from '@carbon/react';
import classNames from 'classnames';
import React from 'react';
import styles from './priority-tag.scss';

interface PriorityTagProps {
  color: string;
  label: string;
}

/** A priority from I to V or, before triage, whether the patient arrived as an emergency. */
export const PriorityTag: React.FC<PriorityTagProps> = ({ color, label }) => (
  <Tag
    as="span"
    // Carbon has neither orange nor yellow.
    className={classNames(styles.tag, { [styles.orange]: color === 'orange', [styles.yellow]: color === 'yellow' })}
    size="sm"
    type={color === 'red' || color === 'green' || color === 'blue' ? color : 'gray'}
  >
    {label}
  </Tag>
);
