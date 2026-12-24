import { Button } from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { PageHeader, PageHeaderContent, PatientListsPictogram } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

interface HeaderProps {
  handleShowNewListOverlay: () => void;
}

const Header: React.FC<HeaderProps> = ({ handleShowNewListOverlay }) => {
  const { t } = useTranslation();
  return (
    <PageHeader>
      <PageHeaderContent title={t('patientLists', 'Patient lists')} illustration={<PatientListsPictogram />} />
      <Button data-openmrs-role="New List" onClick={handleShowNewListOverlay} renderIcon={Add}>
        {t('newList', 'New list')}
      </Button>
    </PageHeader>
  );
};

export default Header;
