import { Button } from '@carbon/react';
import { showModal } from '@openmrs/esm-framework';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

const AddStockItemsBulktImportActionButton: React.FC = () => {
  const { t } = useTranslation();

  const handleLaunchImportBulkStockItemsModal = useCallback(() => {
    const dispose = showModal('import-bulk-stock-items', {
      closeModal: () => dispose(),
    });
  }, []);

  return (
    <Button kind="ghost" onClick={handleLaunchImportBulkStockItemsModal} size="md">
      {t('import', 'Import')}
    </Button>
  );
};

export default AddStockItemsBulktImportActionButton;
