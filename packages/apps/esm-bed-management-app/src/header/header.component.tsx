import { InPatientPictogram, PageHeader, PageHeaderContent } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

type HeaderProps = {
  title: string;
};

const Header: React.FC<HeaderProps> = ({ title }) => {
  const { t } = useTranslation();

  return (
    <PageHeader>
      <PageHeaderContent illustration={<InPatientPictogram />} title={t(title, title)} />
    </PageHeader>
  );
};

export default Header;
