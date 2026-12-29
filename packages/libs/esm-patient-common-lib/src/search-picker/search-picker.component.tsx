import { ComboBox } from '@carbon/react';
import { getCoreTranslation, isDesktop, useDebounce, useLayoutType } from '@openmrs/esm-framework';
import React, { useId, useState } from 'react';
import styles from './search-picker.scss';

export interface PickerOption {
  /** What tells two options with the same name apart. */
  detail?: string;
  name: string;
  uuid: string;
}

/** What to look for in the server. While the field only says what is already chosen, the list offers everything else. */
export function usePickerSearch(value: PickerOption | null) {
  const [typed, setTyped] = useState('');
  const search = useDebounce(typed.trim());
  return { onSearch: setTyped, search: search === value?.name ? '' : search };
}

export interface PickerProps<Option extends PickerOption = PickerOption> {
  helperText?: string;
  invalidText?: string;
  label: string;
  onChange: (option: Option | null) => void;
  /** Must stay the same object while the option is the same. */
  value: Option | null;
}

interface SearchPickerProps<Option extends PickerOption> extends PickerProps<Option> {
  onSearch: (typed: string) => void;
  options: Array<Option>;
  placeholder?: string;
  /** Why there are no options, when it is not because of what was typed. */
  warnText?: string;
}

const renderOption = ({ detail, name }: PickerOption) => (
  <>
    {name}
    {detail && detail !== name ? <span className={styles.detail}>{detail}</span> : null}
  </>
);

/** Chooses one of many options, which the server finds from what is typed. */
export const SearchPicker = React.forwardRef(function SearchPicker<Option extends PickerOption>(
  {
    helperText,
    invalidText,
    label,
    onChange,
    onSearch,
    options,
    placeholder,
    value,
    warnText,
  }: SearchPickerProps<Option>,
  ref: React.ForwardedRef<HTMLInputElement>,
) {
  const carbonTexts: Record<string, string> = {
    'clear.selection': getCoreTranslation('clearSelection'),
    'close.menu': getCoreTranslation('closeList'),
    'open.menu': getCoreTranslation('openList'),
  };

  return (
    <ComboBox<Option>
      autoAlign
      className={styles.picker}
      helperText={helperText}
      id={useId()}
      invalid={Boolean(invalidText)}
      invalidText={invalidText}
      itemToElement={renderOption}
      items={options}
      itemToString={(option) => option?.name ?? ''}
      onChange={({ selectedItem }) => onChange(selectedItem ?? null)}
      onInputChange={onSearch}
      placeholder={placeholder ?? getCoreTranslation('searchByName')}
      ref={ref}
      selectedItem={value}
      size={isDesktop(useLayoutType()) ? 'md' : 'lg'}
      titleText={label}
      translateWithId={(messageId) => carbonTexts[messageId]}
      warn={Boolean(warnText)}
      warnText={warnText}
    />
  );
}) as <Option extends PickerOption>(
  props: SearchPickerProps<Option> & React.RefAttributes<HTMLInputElement>,
) => React.ReactElement;
