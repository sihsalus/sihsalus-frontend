import { ClickableTile, Layer } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import React from 'react';
import { useTranslation } from 'react-i18next';

const DyakuPatientsLink: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Layer>
      <ClickableTile href={`${globalThis.spaBase}/dyaku-patients`}>
        <div>
          <div className="heading">{t('interoperability', 'Interoperability')}</div>
          <div className="content">{t('minsaPatients', 'Patients at MINSA')}</div>
        </div>
        <div className="iconWrapper">
          <ArrowRight size={16} />
        </div>
      </ClickableTile>
    </Layer>
  );
};

export default DyakuPatientsLink;
