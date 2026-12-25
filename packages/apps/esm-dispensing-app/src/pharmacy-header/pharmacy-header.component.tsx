import { PageHeader, PageHeaderContent, PharmacyPictogram, useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type PharmacyConfig } from '../config-schema';
import FillPrescriptionButton from '../fill-prescription/fill-prescription-button.component';

export const PharmacyHeader: React.FC = () => {
  const { t } = useTranslation();
  const config = useConfig<PharmacyConfig>();

  return (
    <PageHeader>
      <PageHeaderContent title={t('appName', config.appName)} illustration={<PharmacyPictogram />} />
      <FillPrescriptionButton />
    </PageHeader>
  );
};
