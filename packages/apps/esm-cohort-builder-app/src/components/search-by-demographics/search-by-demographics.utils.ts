import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import { composeJson } from '../../cohort-builder.utils';
import { describeSearch, inWords, isBlank, type SearchValue } from '../../search-criteria';

export interface Demographics {
  bornFrom: Date | null;
  bornTo: Date | null;
  gender: string;
  livingStatus: string;
  maxAge: number | '';
  minAge: number | '';
}

export const getDescription = (
  { bornFrom, bornTo, gender, livingStatus, maxAge, minAge }: Demographics,
  t: TFunction,
) =>
  describeSearch([
    [t('gender', 'Gender'), { females: t('females', 'Female'), males: t('males', 'Male') }[gender] ?? t('all', 'All')],
    [t('age', 'Age'), inWords.numbers(minAge, maxAge, t)],
    [t('born', 'Born'), inWords.days(bornFrom, bornTo, t)],
    [t('condition', 'Condition'), livingStatus === 'dead' ? t('dead', 'Dead') : t('alive', 'Alive')],
  ]);

const getAgeCriterion = (minAge: number | '', maxAge: number | '') => {
  if (isBlank(minAge)) {
    return 'upToAgeOnDate';
  }
  return isBlank(maxAge) ? 'atLeastAgeOnDate' : 'ageRangeOnDate';
};

// A date of birth has no time, and with one the server left out who was born on the first day.
const toBirthdate = (date: Date | null) => (date ? dayjs(date).format('YYYY-MM-DD') : '');

export const getQueryDetails = ({ bornFrom, bornTo, gender, livingStatus, maxAge, minAge }: Demographics) => {
  const criteria: Record<string, string | Array<SearchValue>> = {
    gender,
    [getAgeCriterion(minAge, maxAge)]: [
      { name: 'minAge', value: minAge },
      { name: 'maxAge', value: maxAge },
    ],
    bornDuringPeriod: [
      { name: 'startDate', value: toBirthdate(bornFrom) },
      { name: 'endDate', value: toBirthdate(bornTo) },
    ],
    diedDuringPeriod: [{ name: 'endDate', value: dayjs().format(), livingStatus }],
  };

  const queryDetails = composeJson(criteria);

  if (gender === 'all') {
    const rowFilterWithAllGenders = ['males', 'females', 'unknownGender'].map((gender) => {
      return {
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
        key: `reporting.library.cohortDefinition.builtIn.${gender}`,
      };
    });
    const {
      query: { rowFilters, customRowFilterCombination },
    } = queryDetails;
    const filters = [...rowFilters, ...rowFilterWithAllGenders];

    queryDetails.query.rowFilters = filters;
    queryDetails.query.customRowFilterCombination = `(${filters.length - 2} OR ${filters.length - 1} OR ${
      filters.length
    }) AND ${customRowFilterCombination}`;
  }

  return queryDetails;
};
