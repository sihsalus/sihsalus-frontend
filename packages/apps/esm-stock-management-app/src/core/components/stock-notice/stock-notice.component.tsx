import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useStockPrivileges } from '../../../stock-lookups/stock-lookups.resource';

/** The server only shows quantities, operations and reports of the places given to each person in the user role scopes. */
export const StockScopeNotice: React.FC = () => {
  const { t } = useTranslation();
  const { privileges } = useStockPrivileges();

  return privileges?.length === 0 ? (
    <InlineNotice
      subtitle={t(
        'noStockScopeHelp',
        'You will not see quantities, operations or reports until you are given a place in the user role scopes.',
      )}
      title={t('noStockScope', 'You have no stock places assigned')}
    />
  ) : null;
};
