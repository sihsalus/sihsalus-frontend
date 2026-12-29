import { Button } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { openStockItem } from '../stock-item.utils';

const AddStockItemActionButton: React.FC = () => {
  const { t } = useTranslation();

  return <Button onClick={() => openStockItem(t)}>{t('addStockItem', 'Add stock item')}</Button>;
};

export default AddStockItemActionButton;
