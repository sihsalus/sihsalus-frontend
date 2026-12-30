import { Button } from '@carbon/react';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { openStockForm } from '../core/utils/open-form';

const AddStockSourceActionButton: React.FC = () => {
  const { t } = useTranslation();

  const handleClick = useCallback(() => {
    openStockForm('stock-sources-form-workspace', {
      workspaceTitle: t('addNewStockSource', 'Add new source'),
    });
  }, [t]);

  return (
    <Button onClick={handleClick} size="md" kind="primary">
      {t('addNewStockSource', 'Add new source')}
    </Button>
  );
};

export default AddStockSourceActionButton;
