import { FilterableMultiSelect, NumberInput } from '@carbon/react';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import React, { type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { toNumber } from '../../search-criteria';
import { type DropdownValue } from '../../types';
import styles from './search-fields.scss';

interface OptionsFieldProps {
  id: string;
  label: string;
  onChange: (options: Array<DropdownValue>) => void;
  options: Array<DropdownValue>;
  placeholder: string;
  value: Array<DropdownValue>;
}

/** Several options of a catalogue, which may be long: it is searched by writing. */
export const OptionsField: React.FC<OptionsFieldProps> = ({ id, label, onChange, options, placeholder, value }) => {
  const { t } = useTranslation();
  const names: Record<string, string> = {
    'clear.all': t('clearSelection', 'Clear selection'),
    'clear.selection': t('clearSelection', 'Clear selection'),
    'close.menu': t('closeList', 'Close list'),
    'open.menu': t('openList', 'Open list'),
  };

  return (
    <div className={styles.options}>
      <FilterableMultiSelect
        clearSelectionDescription={t('chosenOptions', 'Chosen options:')}
        clearSelectionText={t('clearSelectionHelp', 'To clear them, press Delete')}
        id={id}
        items={options}
        itemToString={(option) => option?.label ?? ''}
        onChange={({ selectedItems }) => onChange(selectedItems)}
        placeholder={placeholder}
        selectedItems={value}
        titleText={label}
        translateWithId={(messageId) => names[messageId] ?? ''}
      />
      {value.length > 0 && <p className={styles.chosen}>{value.map((option) => option.label).join(', ')}</p>}
    </div>
  );
};

/** Two fields that are read together: side by side when they fit. */
export const FieldPair: React.FC<PropsWithChildren> = ({ children }) => <div className={styles.pair}>{children}</div>;

interface NumberFieldProps {
  id: string;
  invalidText?: string;
  label: string;
  max?: number;
  min?: number;
  onChange: (value: number | '') => void;
  value: number | '';
}

/** A number that may be left empty, which is not the same as zero. */
export const NumberField: React.FC<NumberFieldProps> = ({ onChange, ...props }) => (
  <NumberInput
    {...props}
    allowEmpty
    data-testid={props.id}
    hideSteppers
    onChange={(_event, { value }) => onChange(toNumber(value))}
  />
);

interface DatesFieldProps {
  from: Date | null;
  fromLabel: string;
  id: string;
  onChangeFrom: (date: Date | null) => void;
  onChangeTo: (date: Date | null) => void;
  to: Date | null;
  toLabel: string;
}

/** From one day to another, or only one of the two. */
export const DatesField: React.FC<DatesFieldProps> = ({
  from,
  fromLabel,
  id,
  onChangeFrom,
  onChangeTo,
  to,
  toLabel,
}) => (
  <FieldPair>
    <OpenmrsDatePicker
      id={`${id}-from`}
      labelText={fromLabel}
      maxDate={to ?? undefined}
      onChange={(date) => onChangeFrom(date ?? null)}
      value={from}
    />
    <OpenmrsDatePicker
      id={`${id}-to`}
      labelText={toLabel}
      minDate={from ?? undefined}
      onChange={(date) => onChangeTo(date ?? null)}
      value={to}
    />
  </FieldPair>
);
