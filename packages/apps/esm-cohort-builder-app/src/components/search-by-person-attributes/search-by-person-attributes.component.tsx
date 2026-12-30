import { Column, Dropdown, TextInput } from '@carbon/react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type DropdownValue, type SearchByProps } from '../../types';
import SearchButtonSet from '../search-button-set/search-button-set';
import { usePersonAttributes } from './search-by-person-attributes.resource';
import styles from './search-by-person-attributes.style.scss';
import { getDescription, getQueryDetails, splitValues } from './search-by-person-attributes.utils';

const SearchByPersonAttributes: React.FC<SearchByProps> = ({ onSubmit }) => {
  const { t } = useTranslation();
  const personAttributes = usePersonAttributes();
  const [attribute, setAttribute] = useState<DropdownValue | null>(null);
  const [text, setText] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleResetInputs = () => {
    setAttribute(null);
    setText('');
  };

  const submit = async () => {
    const values = splitValues(text);
    setIsLoading(true);
    await onSubmit(getQueryDetails(attribute, values), getDescription(attribute, values, t));
    setIsLoading(false);
  };

  return (
    <>
      <Column>
        <Dropdown
          id="personAttributes"
          data-testid="personAttributes"
          items={personAttributes}
          itemToString={(item) => item?.label ?? ''}
          label={t('selectAttribute', 'Select a person attribute')}
          onChange={({ selectedItem }) => setAttribute(selectedItem)}
          selectedItem={attribute}
          titleText={t('personAttributes', 'Person Attributes')}
        />
      </Column>
      <div className={styles.column}>
        <Column>
          <TextInput
            id="selectedAttributeValues"
            data-testid="selectedAttributeValues"
            disabled={!attribute}
            helperText={t('attributeValuesHelp', 'Leave it empty to find whoever has the attribute.')}
            labelText={t('selectedAttributeValues', 'Enter Comma Delimited Values')}
            onChange={(event) => setText(event.target.value)}
            value={text}
          />
        </Column>
      </div>
      <SearchButtonSet onHandleReset={handleResetInputs} onHandleSubmit={submit} isLoading={isLoading} />
    </>
  );
};

export default SearchByPersonAttributes;
