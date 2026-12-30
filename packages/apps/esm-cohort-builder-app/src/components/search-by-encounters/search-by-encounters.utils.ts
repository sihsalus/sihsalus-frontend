import type { TFunction } from 'i18next';
import { composeJson } from '../../cohort-builder.utils';
import { describeSearch, endOfDay, inWords, startOfDay, toValues } from '../../search-criteria';
import { type EncounterDetails } from '../../types';

export const getQueryDetails = ({
  atLeastCount,
  atMostCount,
  encounterForms,
  encounterLocations,
  from,
  selectedEncounterTypes,
  to,
}: EncounterDetails) => {
  const values = [
    { name: 'onOrAfter', value: startOfDay(from) },
    { name: 'atLeastCount', value: atLeastCount },
    { name: 'atMostCount', value: atMostCount },
    { name: 'formList', value: toValues(encounterForms) },
    { name: 'locationList', value: toValues(encounterLocations) },
    { name: 'onOrBefore', value: endOfDay(to) },
    { name: 'encounterTypeList', value: toValues(selectedEncounterTypes) },
  ];

  return composeJson({ encounterSearchAdvanced: values });
};

export const getDescription = (
  { atLeastCount, atMostCount, encounterForms, encounterLocations, from, selectedEncounterTypes, to }: EncounterDetails,
  t: TFunction,
) =>
  describeSearch([
    [t('encounters', 'Encounters'), inWords.options(selectedEncounterTypes)],
    [t('forms', 'Forms'), inWords.options(encounterForms)],
    [t('location', 'Location'), inWords.options(encounterLocations)],
    [t('times', 'Times'), inWords.numbers(atLeastCount, atMostCount, t)],
    [t('dates', 'Dates'), inWords.days(from, to, t)],
  ]);
