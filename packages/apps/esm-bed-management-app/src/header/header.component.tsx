import { InPatientPictogram, PageHeader, PageHeaderContent } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

const Header: React.FC = () => {
  const { t } = useTranslation();

  return (
    <PageHeader>
      <PageHeaderContent illustration={<InPatientPictogram />} title={t('bedManagement', 'Bed management')} />
    </PageHeader>
  );
};

export default Header;
