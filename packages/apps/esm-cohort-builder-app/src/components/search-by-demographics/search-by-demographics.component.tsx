import { Column, ContentSwitcher, Switch } from '@carbon/react';
import classNames from 'classnames';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type SearchByProps } from '../../types';
import SearchButtonSet from '../search-button-set/search-button-set';
import { DatesField, FieldPair, NumberField } from '../search-fields/search-fields.component';
import styles from './search-by-demographics.style.scss';
import { type Demographics, getDescription, getQueryDetails } from './search-by-demographics.utils';

const nothingChosen: Demographics = {
  bornFrom: null,
  bornTo: null,
  gender: 'all',
  livingStatus: 'alive',
  maxAge: '',
  minAge: '',
};

const SearchByDemographics: React.FC<SearchByProps> = ({ onSubmit }) => {
  const { t } = useTranslation();
  const [demographics, setDemographics] = useState(nothingChosen);
  const [isLoading, setIsLoading] = useState(false);
  const change = (changes: Partial<Demographics>) => setDemographics((current) => ({ ...current, ...changes }));

  const genders = [
    { label: t('all', 'All'), value: 'all' },
    { label: t('males', 'Male'), value: 'males' },
    { label: t('females', 'Female'), value: 'females' },
  ];

  const livingStatuses = [
    { label: t('alive', 'Alive'), value: 'alive' },
    { label: t('dead', 'Dead'), value: 'dead' },
  ];

  const submit = async () => {
    setIsLoading(true);
    await onSubmit(getQueryDetails(demographics), getDescription(demographics, t));
    setIsLoading(false);
  };

  return (
    <>
      <Column>
        <p className={classNames(styles.text, styles.genderTitle)}>{t('gender', 'Gender')}</p>
        <div className={styles.genderContainer}>
          <div className={styles.switch}>
            <ContentSwitcher
              selectedIndex={genders.findIndex(({ value }) => value === demographics.gender)}
              className={styles.contentSwitcher}
              size="lg"
              onChange={({ index }) => change({ gender: genders[index].value })}
            >
              {genders.map(({ label, value }) => (
                <Switch data-testid={label} key={value} name={value} text={label} />
              ))}
            </ContentSwitcher>
          </div>
          <div className={styles.switch}>
            <ContentSwitcher
              selectedIndex={livingStatuses.findIndex(({ value }) => value === demographics.livingStatus)}
              className={styles.contentSwitcher}
              size="lg"
              onChange={({ index }) => change({ livingStatus: livingStatuses[index].value })}
            >
              {livingStatuses.map(({ label, value }) => (
                <Switch key={value} name={value} text={label} />
              ))}
            </ContentSwitcher>
          </div>
        </div>
      </Column>
      <FieldPair>
        <NumberField
          id="minAge"
          invalidText={t('minAgeIsNotValid', 'The age must be 0 or more')}
          label={t('ageBetween', 'Age between')}
          min={0}
          onChange={(minAge) => change({ minAge })}
          value={demographics.minAge}
        />
        <NumberField
          id="maxAge"
          invalidText={t('maxAgeIsNotValid', 'The age must be between 0 and 200')}
          label={t('and', 'and')}
          max={200}
          min={0}
          onChange={(maxAge) => change({ maxAge })}
          value={demographics.maxAge}
        />
      </FieldPair>
      <DatesField
        from={demographics.bornFrom}
        fromLabel={t('birthDate', 'Birth date between')}
        id="birthdate"
        onChangeFrom={(bornFrom) => change({ bornFrom })}
        onChangeTo={(bornTo) => change({ bornTo })}
        to={demographics.bornTo}
        toLabel={t('and', 'and')}
      />
      <SearchButtonSet
        isLoading={isLoading}
        onHandleSubmit={submit}
        onHandleReset={() => setDemographics(nothingChosen)}
      />
    </>
  );
};

export default SearchByDemographics;
