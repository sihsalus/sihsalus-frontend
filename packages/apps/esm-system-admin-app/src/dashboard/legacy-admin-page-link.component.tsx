import { ClickableTile, Layer } from '@carbon/react';
import { ArrowRightIcon } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';

function LegacyAdminPageLink() {
  const { t } = useTranslation();

  return (
    <Layer>
      <ClickableTile href="/openmrs/admin/index.htm" rel="noreferrer" target="_blank">
        <div>
          <div className="heading">{t('config', 'Configurations')}</div>
          <div className="content">{t('legacyAdmin', 'Legacy Admin')}</div>
        </div>
        <div className="iconWrapper">
          <ArrowRightIcon size={16} />
        </div>
      </ClickableTile>
    </Layer>
  );
}

export default LegacyAdminPageLink;
