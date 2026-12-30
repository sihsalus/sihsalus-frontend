import { InlineNotification } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { OrthancConfiguration } from '../../types';

interface ImagingServerNoticeProps {
  isLoading: boolean;
  /** The servers could not be read, which is not the same as having none. */
  isUnavailable: boolean;
  servers?: Array<OrthancConfiguration>;
}

/** Explains why a form that needs an imaging server cannot be sent. */
const ImagingServerNotice: React.FC<ImagingServerNoticeProps> = ({ isLoading, isUnavailable, servers }) => {
  const { t } = useTranslation();

  if (isUnavailable) {
    return (
      <InlineNotification
        hideCloseButton
        kind="error"
        lowContrast
        title={t('imagingConfigurationUnavailable', 'Imaging servers could not be loaded.')}
      />
    );
  }

  if (isLoading || servers?.length) return null;

  return (
    <InlineNotification
      hideCloseButton
      kind="warning"
      lowContrast
      title={t('noImagingServers', 'There is no imaging server yet. Ask support to add it.')}
    />
  );
};

export default ImagingServerNotice;
