import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { userHasAccess, useSession } from '@openmrs/esm-framework';
import { FormLoader } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stockManagementItemsEditPrivilege } from '../../constants';
import { type StockFormProps } from '../../core/components/stock-form/stock-form.component';
import { StockItemBatches } from './stock-item-batches.component';
import { StockItemEditor } from './stock-item-editor.component';
import { useSavedItem } from './stock-item-form.resource';
import styles from './stock-item-form.scss';
import { StockItemMovements } from './stock-item-movements.component';

type RegisteredItemProps = StockFormProps & { stockItemUuid: string };

/** What is known about an item, what there is of it and how it has moved. */
const RegisteredItem: React.FC<RegisteredItemProps> = ({ stockItemUuid, ...formProps }) => {
  const { t } = useTranslation();
  const { user } = useSession();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { data: saved, error: loadFailure } = useSavedItem(stockItemUuid, formProps.formKey);
  const canEdit = userHasAccess(stockManagementItemsEditPrivilege, user);
  const tabs = [
    ...(canEdit
      ? [
          {
            content: <StockItemEditor {...formProps} saved={saved} />,
            // What is typed in it stays while the person looks at the other tabs.
            isForm: true,
            name: t('itemDetails', 'Details'),
          },
        ]
      : []),
    { content: <StockItemBatches saved={saved} />, isForm: false, name: t('stockOnHand', 'Stock') },
    { content: <StockItemMovements saved={saved} />, isForm: false, name: t('movements', 'Movements') },
  ];

  return (
    <FormLoader error={loadFailure} isLoading={!saved}>
      <div className={styles.item}>
        <Tabs onChange={({ selectedIndex: index }) => setSelectedIndex(index)} selectedIndex={selectedIndex}>
          <TabList aria-label={t('aboutItem', 'About the item')} className={styles.tabs}>
            {tabs.map(({ name }) => (
              <Tab key={name}>{name}</Tab>
            ))}
          </TabList>
          <TabPanels>
            {tabs.map(({ content, isForm, name }, index) => (
              <TabPanel className={isForm ? styles.form : styles.list} key={name}>
                {isForm || index === selectedIndex ? content : null}
              </TabPanel>
            ))}
          </TabPanels>
        </Tabs>
      </div>
    </FormLoader>
  );
};

type StockItemFormProps = StockFormProps & {
  /** The item to see or change. Without it, the form registers a new one. */
  stockItemUuid?: string | null;
};

const StockItemForm: React.FC<StockItemFormProps> = ({ stockItemUuid, ...formProps }) =>
  stockItemUuid ? (
    <RegisteredItem key={formProps.formKey} {...formProps} stockItemUuid={stockItemUuid} />
  ) : (
    <RequirePrivilege privilege={stockManagementItemsEditPrivilege}>
      <StockItemEditor {...formProps} />
    </RequirePrivilege>
  );

export default StockItemForm;
