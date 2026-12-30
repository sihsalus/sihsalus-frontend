import { Column, Dropdown } from '@carbon/react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocations } from '../../cohort-builder.resources';
import { type DropdownValue, type SearchByProps } from '../../types';
import SearchButtonSet from '../search-button-set/search-button-set';
import { OptionsField } from '../search-fields/search-fields.component';
import { getDescription, getQueryDetails } from './search-by-location.utils';

const SearchByLocation: React.FC<SearchByProps> = ({ onSubmit }) => {
  const { t } = useTranslation();
  const methods = [
    { label: t('anyEncounter', 'Any Encounter'), value: 'ANY' },
    { label: t('mostRecentEncounter', 'Most Recent Encounter'), value: 'LAST' },
    { label: t('earliestEncounter', 'Earliest Encounter'), value: 'FIRST' },
  ];
  const locations = useLocations();
  const [selectedLocations, setSelectedLocations] = useState<Array<DropdownValue>>([]);
  const [method, setMethod] = useState('ANY');
  const [isLoading, setIsLoading] = useState(false);
  const selectedMethod = methods.find(({ value }) => value === method);

  const handleResetInputs = () => {
    setSelectedLocations([]);
    setMethod('ANY');
  };

  const submit = async () => {
    setIsLoading(true);
    await onSubmit(
      getQueryDetails(method, selectedLocations),
      getDescription(selectedMethod.label, selectedLocations, t),
    );
    setIsLoading(false);
  };

  return (
    <>
      <OptionsField
        id="locations"
        label={t('location', 'Location')}
        onChange={setSelectedLocations}
        options={locations}
        placeholder={t('selectLocations', 'Select locations')}
        value={selectedLocations}
      />
      <Column>
        <Dropdown
          id="methods"
          data-testid="methods"
          items={methods}
          itemToString={(item) => item?.label ?? ''}
          label={t('selectMethod', 'Select a method')}
          onChange={({ selectedItem }) => setMethod(selectedItem.value)}
          selectedItem={selectedMethod}
          titleText={t('encounters', 'Encounters')}
        />
      </Column>
      <SearchButtonSet onHandleReset={handleResetInputs} onHandleSubmit={submit} isLoading={isLoading} />
    </>
  );
};

export default SearchByLocation;
