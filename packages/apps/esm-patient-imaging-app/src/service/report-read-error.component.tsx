import { Button, InlineNotification } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

const ReportReadError: React.FC<{ onRetry: () => void }> = ({ onRetry }) => {
  const { t } = useTranslation();

  return (
    <>
      <InlineNotification
        hideCloseButton
        kind="error"
        lowContrast
        title={t('reportUnavailable', 'The report could not be loaded.')}
      />
      <Button kind="tertiary" onClick={onRetry}>
        {t('retry', 'Retry')}
      </Button>
    </>
  );
};

export default ReportReadError;
