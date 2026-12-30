import { InlineNotification } from '@carbon/react';
import React from 'react';
import styles from './inline-notice.scss';

interface InlineNoticeProps {
  kind?: 'error' | 'info' | 'warning';
  subtitle?: string;
  title: string;
}

/** What somebody has to know about a page or a form, in the place where it matters. */
export const InlineNotice: React.FC<InlineNoticeProps> = ({ kind = 'warning', subtitle, title }) => (
  <InlineNotification
    className={styles.notice}
    hideCloseButton
    kind={kind}
    lowContrast
    role={kind === 'error' ? 'alert' : 'status'}
    subtitle={subtitle}
    title={title}
  />
);
