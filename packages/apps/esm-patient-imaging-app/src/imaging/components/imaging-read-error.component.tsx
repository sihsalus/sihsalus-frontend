import { InlineNotification } from '@carbon/react';
import { ErrorState } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

interface ImagingReadErrorProps {
  error: unknown;
  headerTitle: string;
}

/** Reading images and requests needs server privileges that chart access alone does not grant. */
const ImagingReadError: React.FC<ImagingReadErrorProps> = ({ error, headerTitle }) => {
  const { t } = useTranslation();

  if ((error as { response?: Response })?.response?.status !== 403) {
    return <ErrorState error={error} headerTitle={headerTitle} />;
  }

  return (
    <InlineNotification
      hideCloseButton
      kind="info"
      lowContrast
      subtitle={t('imagingAccessHelp', 'Ask support to give your user access to medical images.')}
      title={t('imagingAccessDenied', 'Your user cannot see this information.')}
    />
  );
};

export default ImagingReadError;
