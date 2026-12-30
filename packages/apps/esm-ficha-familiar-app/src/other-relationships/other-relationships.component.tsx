import React from 'react';
import { useTranslation } from 'react-i18next';

import RelativesList from '../relationships/relatives-list.component';

export const OtherRelationships: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation();

  return (
    <RelativesList
      addText={t('addRelationship', 'Add relationship')}
      emptyText={t('noOtherRelationships', 'This patient has no other registered relationships.')}
      isFamily={false}
      patientUuid={patientUuid}
      title={t('otherRelationships', 'Other relationships')}
    />
  );
};
