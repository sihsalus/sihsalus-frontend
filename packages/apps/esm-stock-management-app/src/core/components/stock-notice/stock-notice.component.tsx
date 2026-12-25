import { InlineNotification } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useStockPrivileges } from '../../../stock-lookups/stock-lookups.resource';
import styles from './stock-notice.scss';

/** Why a page of the module has nothing to show, and what is missing. */
export const StockNotice: React.FC<{ kind?: 'error' | 'warning'; subtitle?: string; title: string }> = ({
  kind = 'warning',
  subtitle,
  title,
}) => (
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

/** The server only shows quantities, operations and reports of the places given to each person in the user role scopes. */
export const StockScopeNotice: React.FC = () => {
  const { t } = useTranslation();
  const { privileges } = useStockPrivileges();

  return privileges?.length === 0 ? (
    <StockNotice
      subtitle={t(
        'noStockScopeHelp',
        'You will not see quantities, operations or reports until you are given a place in the user role scopes.',
      )}
      title={t('noStockScope', 'You have no stock places assigned')}
    />
  ) : null;
};
