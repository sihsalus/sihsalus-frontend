import { IconButton, InlineLoading } from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { getUserFacingErrorMessage, restBaseUrl, showModal, showSnackbar } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handleMutate } from '../../utils';
import { deleteUserRoleScopes } from '../stock-user-role-scopes.resource';

interface StockUserScopDeleteActionMenuProps {
  name?: string;
  uuid: string;
}

const StockUserScopeDeleteActionMenu: React.FC<StockUserScopDeleteActionMenuProps> = ({ name, uuid }) => {
  const { t } = useTranslation();

  const [deletingUserScope, setDeletingUserScope] = useState(false);

  const handleDeleteStockUserScope = React.useCallback(() => {
    const close = showModal('delete-stock-user-scope-modal', {
      close: () => close(),
      uuid: uuid,
      onConfirmation: () => {
        const ids = [];
        ids.push(uuid);
        deleteUserRoleScopes(ids)
          .then(
            () => {
              handleMutate(`${restBaseUrl}/stockmanagement/userrolescope`);
              setDeletingUserScope(false);
              showSnackbar({
                isLowContrast: true,
                title: t('deletingStockUserScope', 'Delete Stock User Scope'),
                kind: 'success',
                subtitle: t('stockUserScopeDeletedSuccessfully', 'Stock User Scope Deleted Successfully'),
              });
            },
            (error) => {
              setDeletingUserScope(false);
              showSnackbar({
                title: t('errorDeletingUserScope', 'Error deleting a user scope'),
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
      label={[t('deleteUserRoleScope', 'Delete user role scope'), name].filter(Boolean).join(': ')}
      onClick={handleDeleteStockUserScope}
    >
      <TrashCan size={16} />
    </IconButton>
  );

  return deletingUserScope ? <InlineLoading /> : deleteButton;
};

export default StockUserScopeDeleteActionMenu;
