import { ClickableTile, Layer } from '@carbon/react';
import { ArrowRightIcon } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

const OpenConceptLabCardLink: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Layer>
      <ClickableTile href={`${globalThis.spaBase}/ocl`} rel="noreferrer" target="_blank">
        <div>
          <div className="heading">{t('manageConcepts', 'Manage Concepts')}</div>
          <div className="content">{t('openConceptLab', 'Open Concept Lab')}</div>
        </div>
        <div className="iconWrapper">
          <ArrowRightIcon size={16} />
        </div>
      </ClickableTile>
    </Layer>
  );
};

export default OpenConceptLabCardLink;
