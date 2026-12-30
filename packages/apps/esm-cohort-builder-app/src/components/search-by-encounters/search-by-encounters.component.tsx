import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocations } from '../../cohort-builder.resources';
import type { EncounterDetails, SearchByProps } from '../../types';
import SearchButtonSet from '../search-button-set/search-button-set';
import { DatesField, FieldPair, NumberField, OptionsField } from '../search-fields/search-fields.component';
import { useEncounterTypes, useForms } from './search-by-encounters.resources';
import { getDescription, getQueryDetails } from './search-by-encounters.utils';

const nothingChosen: EncounterDetails = {
  atLeastCount: '',
  atMostCount: '',
  encounterForms: [],
  encounterLocations: [],
  from: null,
  selectedEncounterTypes: [],
  to: null,
};

const SearchByEncounters: React.FC<SearchByProps> = ({ onSubmit }) => {
  const { t } = useTranslation();
  const encounterTypes = useEncounterTypes();
  const forms = useForms();
  const locations = useLocations();
  const [details, setDetails] = useState(nothingChosen);
  const [isLoading, setIsLoading] = useState(false);
  const change = (changes: Partial<EncounterDetails>) => setDetails((current) => ({ ...current, ...changes }));

  const submit = async () => {
    setIsLoading(true);
    await onSubmit(getQueryDetails(details), getDescription(details, t));
    setIsLoading(false);
  };

  return (
    <>
      <OptionsField
        id="encounters"
        label={t('encounters', 'Encounters')}
        onChange={(selectedEncounterTypes) => change({ selectedEncounterTypes })}
        options={encounterTypes}
        placeholder={t('selectEncounterTypes', 'Select encounter types')}
        value={details.selectedEncounterTypes}
      />
      <OptionsField
        id="forms"
        label={t('forms', 'Forms')}
        onChange={(encounterForms) => change({ encounterForms })}
        options={forms}
        placeholder={t('selectForms', 'Select forms')}
        value={details.encounterForms}
      />
      <OptionsField
        id="encounter-locations"
        label={t('location', 'Location')}
        onChange={(encounterLocations) => change({ encounterLocations })}
        options={locations}
        placeholder={t('selectLocations', 'Select locations')}
        value={details.encounterLocations}
      />
      <FieldPair>
        <NumberField
          id="atLeastCount"
          label={t('atLeast', 'at least')}
          min={0}
          onChange={(atLeastCount) => change({ atLeastCount })}
          value={details.atLeastCount}
        />
        <NumberField
          id="atMostCount"
          label={t('upto', 'upto this many')}
          min={0}
          onChange={(atMostCount) => change({ atMostCount })}
          value={details.atMostCount}
        />
      </FieldPair>
      <DatesField
        from={details.from}
        fromLabel={t('from', 'From')}
        id="encounter-dates"
        onChangeFrom={(from) => change({ from })}
        onChangeTo={(to) => change({ to })}
        to={details.to}
        toLabel={t('to', 'to')}
      />
      <SearchButtonSet isLoading={isLoading} onHandleSubmit={submit} onHandleReset={() => setDetails(nothingChosen)} />
    </>
  );
};

export default SearchByEncounters;
