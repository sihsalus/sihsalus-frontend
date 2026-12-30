import { ClickableTile, Layer } from '@carbon/react';
import { ArrowRightIcon } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

const AdminPageCardLink: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Layer>
      <ClickableTile href={`${window.spaBase}/home/service-queues/admin`}>
        <div>
          <div className="heading">{t('manageServiceQueues', 'Manage Service Queues')}</div>
          <div className="content">{t('serviceQueuesAdmin', 'Service Queues Admin')}</div>
        </div>
        <div className="iconWrapper">
          <ArrowRightIcon size={16} />
        </div>
      </ClickableTile>
    </Layer>
  );
};

export default AdminPageCardLink;
