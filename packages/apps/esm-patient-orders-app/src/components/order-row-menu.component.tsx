import { Layer, OverflowMenu, OverflowMenuItem } from '@carbon/react';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React, { type ComponentProps, useId } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './order-details-table.scss';

interface OrderRowMenuProps {
  items: Array<ComponentProps<typeof OverflowMenuItem>>;
  /** Tells apart the menus of the list, which look the same. */
  name: string;
}

const OrderRowMenu: React.FC<OrderRowMenuProps> = ({ items, name }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const labelId = useId();
  const label = t('moreOptionsFor', 'More options: {{name}}', { name, interpolation: { escapeValue: false } });

  if (!items.length) return null;

  return (
    <Layer>
      {/* The tooltip only says "More options", so that it does not cover the rows with a long name. */}
      <span hidden id={labelId}>
        {label}
      </span>
      <OverflowMenu
        align="top-end"
        aria-label={label}
        aria-labelledby={labelId}
        flipped
        iconDescription={t('moreOptions', 'More options')}
        size={size}
      >
        {items.map((item) => (
          <OverflowMenuItem {...item} className={styles.menuItem} key={String(item.itemText)} />
        ))}
      </OverflowMenu>
    </Layer>
  );
};

export default OrderRowMenu;
