import React from 'react';
import { useTranslation } from 'react-i18next';

import RelativesList from '../relationships/relatives-list.component';

const FamilyHistory: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation();

  return (
    <RelativesList
      addText={t('addRelative', 'Add relative')}
      emptyText={t('noFamilyHistoryData', 'This patient has no registered relatives.')}
      isFamily
      patientUuid={patientUuid}
      title={t('family', 'Family')}
    />
  );
};

export default FamilyHistory;
