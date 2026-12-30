import { Column, ContentSwitcher, Dropdown, Switch } from '@carbon/react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SearchByProps } from '../../types';
import SearchButtonSet from '../search-button-set/search-button-set';
import { DatesField, FieldPair, NumberField } from '../search-fields/search-fields.component';
import styles from './search-by-concepts.style.scss';
import { type ConceptSearch, getDescription, getQueryDetails, operators } from './search-by-concepts.utils';
import { SearchConcept } from './search-concept/search-concept.component';

const nothingChosen: ConceptSearch = {
  concept: null,
  from: null,
  lastDays: '',
  lastMonths: '',
  operator: 'LESS_THAN',
  timeModifier: 'ANY',
  to: null,
  value: '',
};

const SearchByConcepts: React.FC<SearchByProps> = ({ onSubmit }) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState(nothingChosen);
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const change = (changes: Partial<ConceptSearch>) => setSearch((current) => ({ ...current, ...changes }));
  const { concept } = search;
  const isNumeric = concept?.hl7Abbrev === 'NM';

  const modifiers = isNumeric
    ? [
        { label: t('any', 'Any'), value: 'ANY' },
        { label: t('none', 'None'), value: 'NO' },
        { label: t('earliest', 'Earliest'), value: 'FIRST' },
        { label: t('recent', 'Most Recent'), value: 'LAST' },
        { label: t('lowest', 'Lowest'), value: 'MIN' },
        { label: t('highest', 'Highest'), value: 'MAX' },
        { label: t('average', 'Average'), value: 'AVG' },
      ]
    : [
        { label: t('haveObservations', 'Patients who have these observations'), value: 'ANY' },
        { label: t('haveNoObservations', 'Patients who do not have these observations'), value: 'NO' },
      ];
  const modifier = modifiers.find(({ value }) => value === search.timeModifier);

  const handleReset = () => {
    setSearch(nothingChosen);
    setSearchText('');
  };

  const handleSubmit = async () => {
    setIsLoading(true);
    await onSubmit(getQueryDetails(search), getDescription(search, modifier.label, t));
    setIsLoading(false);
  };

  return (
    <>
      <SearchConcept
        concept={concept}
        searchText={searchText}
        // What is asked about a number does not suit the other concepts.
        setConcept={(chosen) =>
          change({ concept: chosen, operator: nothingChosen.operator, timeModifier: 'ANY', value: '' })
        }
        setSearchText={setSearchText}
      />
      <Column className={styles.column}>
        <Dropdown
          id="timeModifier"
          data-testid="timeModifier"
          className={isNumeric ? styles.timeModifier : undefined}
          items={modifiers}
          itemToString={(item) => item?.label ?? ''}
          label={t('whatObservations', 'What observations')}
          onChange={({ selectedItem }) => change({ timeModifier: selectedItem.value })}
          selectedItem={modifier}
          titleText={t('whatObservations', 'What observations')}
        />
      </Column>
      {isNumeric && (
        <Column className={styles.column}>
          <p className={styles.value}>{t('whatValues', 'What values')}</p>
          <div className={styles.whatValuesInputs}>
            <div className={styles.operators}>
              <ContentSwitcher
                selectedIndex={operators.findIndex(({ value }) => value === search.operator)}
                className={styles.contentSwitcher}
                size="lg"
                onChange={({ index }) => change({ operator: operators[index].value })}
              >
                {operators.map(({ label, value }) => (
                  <Switch key={value} name={value} text={label} />
                ))}
              </ContentSwitcher>
            </div>
            <NumberField
              id="operator-value"
              label={
                concept.units
                  ? t('valueInUnits', 'Value ({{units}})', {
                      units: concept.units,
                      interpolation: { escapeValue: false },
                    })
                  : t('value', 'Value')
              }
              onChange={(value) => change({ value })}
              value={search.value}
            />
          </div>
        </Column>
      )}
      <FieldPair>
        <NumberField
          id="last-months"
          invalidText={t('numberIsNotValid', 'Number is not valid')}
          label={t('withinTheLast', 'Within the last months')}
          min={0}
          onChange={(lastMonths) => change({ lastMonths })}
          value={search.lastMonths}
        />
        <NumberField
          id="last-days"
          invalidText={t('numberIsNotValid', 'Number is not valid')}
          label={t('lastDays', 'and / or days')}
          min={0}
          onChange={(lastDays) => change({ lastDays })}
          value={search.lastDays}
        />
      </FieldPair>
      <DatesField
        from={search.from}
        fromLabel={t('dateRange', 'Date range start date')}
        id="observed"
        onChangeFrom={(from) => change({ from })}
        onChangeTo={(to) => change({ to })}
        to={search.to}
        toLabel={t('endDate', 'End date')}
      />
      <SearchButtonSet isLoading={isLoading} onHandleSubmit={handleSubmit} onHandleReset={handleReset} />
    </>
  );
};

export default SearchByConcepts;
