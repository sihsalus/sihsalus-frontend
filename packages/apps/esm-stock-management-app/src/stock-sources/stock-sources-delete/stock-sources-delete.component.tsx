import { IconButton, InlineLoading } from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { getUserFacingErrorMessage, restBaseUrl, showModal, showSnackbar } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handleMutate } from '../../utils';
import { deleteStockSource } from '../stock-sources.resource';

interface StockSourcesDeleteActionMenuProps {
  name?: string;
  uuid: string;
}

const StockSourcesDeleteActionMenu: React.FC<StockSourcesDeleteActionMenuProps> = ({ name, uuid }) => {
  const { t } = useTranslation();

  const [deletingSource, setDeletingSource] = useState(false);

  const handleDeleteStockSource = React.useCallback(() => {
    const close = showModal('delete-stock-modal', {
      close: () => close(),
      uuid: uuid,
      onConfirmation: () => {
        const ids = [];
        ids.push(uuid);
        deleteStockSource(ids)
          .then(
            () => {
              setDeletingSource(false);

              handleMutate(`${restBaseUrl}/stockmanagement/stocksource`);
              showSnackbar({
                isLowContrast: true,
                title: t('deletingSource', 'Delete Source'),
                kind: 'success',
                subtitle: t('stockSourceDeletedSuccessfully', 'Stock Source Deleted Successfully'),
              });
            },
            (error) => {
              setDeletingSource(false);
              showSnackbar({
                title: t('errorDeletingSource', 'Error deleting a source'),
                kind: 'error',
                isLowContrast: true,
                subtitle: getUserFacingErrorMessage(error, t('tryAgain', 'Try again in a moment.')),
              });
            },
          )
          .catch();
        close();
      },
    });
  }, [t, uuid]);

  const deleteButton = (
    <IconButton
      align="left"
      kind="ghost"
      label={[t('deleteSource', 'Delete Source'), name].filter(Boolean).join(': ')}
      onClick={handleDeleteStockSource}
    >
      <TrashCan size={16} />
    </IconButton>
  );

  return deletingSource ? <InlineLoading /> : deleteButton;
};

export default StockSourcesDeleteActionMenu;
