import { Search, Select, SelectItem } from '@carbon/react';
import { isDesktop, OpenmrsDateRangePicker, useLayoutType } from '@openmrs/esm-framework';
import { matchesSearch, orderPriorities } from '@openmrs/esm-patient-common-lib';
import React, { type ComponentProps, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Option, OrderRow } from '../hooks/useOrderRows';
import { isWithinDays, orderStates } from '../utils/order-state';
import styles from './order-details-table.scss';

export interface OrderCriteria {
  search: string;
  type: Option | null;
  state: Option | null;
  priority: Option | null;
  labGroup: Option | null;
  /** The first and the last one. */
  days: [Date, Date] | null;
}

export const noCriteria: OrderCriteria = {
  search: '',
  type: null,
  state: null,
  priority: null,
  labGroup: null,
  days: null,
};

export function matchesCriteria(row: OrderRow, criteria: OrderCriteria): boolean {
  const { labGroups, name, order, priority, requester, state, type } = row;
  const hasChosen = (chosen: Option | null, options: Array<Option>) =>
    !chosen || options.some(({ value }) => value === chosen.value);

  return (
    hasChosen(criteria.type, [type]) &&
    hasChosen(criteria.state, [state]) &&
    hasChosen(criteria.priority, [priority]) &&
    hasChosen(criteria.labGroup, labGroups) &&
    (!criteria.days || isWithinDays(order, state.value, criteria.days)) &&
    matchesSearch(
      [name, type.label, order.orderNumber, state.label, priority.label, requester].join(' '),
      criteria.search,
    )
  );
}

const firstDate = new Date(2000, 0, 1);

const byLabel = (a: Option, b: Option) => a.label.localeCompare(b.label);
const byPositionIn = (values: ReadonlyArray<string>) => (a: Option, b: Option) =>
  values.indexOf(a.value) - values.indexOf(b.value);

interface OrderFiltersProps {
  criteria: OrderCriteria;
  onChange: (changes: Partial<OrderCriteria>) => void;
  rows: Array<OrderRow>;
}

/** Offers only what the orders of the patient have. */
const OrderFilters: React.FC<OrderFiltersProps> = ({ criteria, onChange, rows }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const [typedDays, setTypedDays] = useState<ComponentProps<typeof OpenmrsDateRangePicker>['value']>(
    criteria.days ?? [null, null],
  );

  const getFilterProps = (
    criterion: 'type' | 'state' | 'priority' | 'labGroup',
  ): Pick<FilterProps, 'chosen' | 'onChoose' | 'size'> => ({
    chosen: criteria[criterion],
    onChoose: (option: Option | null) => onChange({ [criterion]: option }),
    size,
  });
  const labGroups = rows.flatMap((row) => row.labGroups);

  return (
    <div className={styles.filters}>
      <Search
        className={styles.search}
        closeButtonLabelText={t('clearSearch', 'Clear search')}
        labelText={t('searchOrders', 'Search orders')}
        onChange={(event) => onChange({ search: event.target.value })}
        placeholder={t('searchOrders', 'Search orders')}
        size={size}
        value={criteria.search}
      />
      <OpenmrsDateRangePicker
        className={styles.days}
        endName="end"
        labelText={t('dateOfOrder', 'Date of order')}
        minDate={firstDate}
        onChange={([start, end]) => {
          setTypedDays([start, end]);
          if (!start && !end) {
            onChange({ days: null });
          } else if (start && end && start >= firstDate && start <= end) {
            // While somebody types a year, it can still be 2, 20 or 202.
            onChange({ days: [start, end] });
          }
        }}
        size={size}
        startName="start"
        value={typedDays}
      />
      <div className={styles.lists}>
        <Filter
          {...getFilterProps('type')}
          label={t('orderType', 'Order type')}
          options={rows.map(({ type }) => type).sort(byLabel)}
        />
        <Filter
          {...getFilterProps('state')}
          label={t('status', 'Status')}
          options={rows.map(({ state }) => state).sort(byPositionIn(orderStates))}
        />
        <Filter
          {...getFilterProps('priority')}
          label={t('priority', 'Priority')}
          options={rows.map(({ priority }) => priority).sort(byPositionIn(orderPriorities))}
        />
        {(labGroups.length > 0 || criteria.labGroup) && (
          <Filter
            {...getFilterProps('labGroup')}
            label={t('testGroup', 'Test group')}
            options={labGroups.sort(byLabel)}
          />
        )}
      </div>
    </div>
  );
};

interface FilterProps {
  chosen: Option | null;
  label: string;
  onChoose: (option: Option | null) => void;
  options: Array<Option>;
  size: 'md' | 'lg';
}

const Filter: React.FC<FilterProps> = ({ chosen, label, onChoose, options, size }) => {
  const { t } = useTranslation();
  // An option stays while it is chosen, even if no order has it any more.
  const optionsByValue = new Map([...options, ...(chosen ? [chosen] : [])].map((option) => [option.value, option]));

  return (
    <Select
      className={styles.filter}
      id={useId()}
      labelText={label}
      onChange={(event) => onChoose(optionsByValue.get(event.target.value) ?? null)}
      size={size}
      value={chosen?.value ?? ''}
    >
      <SelectItem text={t('any', 'Any')} value="" />
      {[...optionsByValue.values()].map((option) => (
        <SelectItem key={option.value} text={option.label} value={option.value} />
      ))}
    </Select>
  );
};

export default OrderFilters;
