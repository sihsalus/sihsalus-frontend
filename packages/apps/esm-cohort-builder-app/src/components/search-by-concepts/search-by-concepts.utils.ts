import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import { composeJson } from '../../cohort-builder.utils';
import { describeSearch, endOfDay, inWords, isBlank, startOfDay } from '../../search-criteria';
import type { Concept } from '../../types';

export interface ConceptSearch {
  concept: Concept | null;
  from: Date | null;
  lastDays: number | '';
  lastMonths: number | '';
  operator: string;
  timeModifier: string;
  to: Date | null;
  value: number | '';
}

// The other kinds of concept have no values to compare: it is enough to know whether they were registered.
const searches = {
  DT: 'dateObsSearchAdvanced',
  NM: 'numericObsSearchAdvanced',
  ST: 'textObsSearchAdvanced',
  TM: 'dateObsSearchAdvanced',
  TS: 'dateObsSearchAdvanced',
};

export const operators = [
  { label: '<', value: 'LESS_THAN' },
  { label: '<=', value: 'LESS_EQUAL' },
  { label: '=', value: 'EQUAL' },
  { label: '>=', value: 'GREATER_EQUAL' },
  { label: '>', value: 'GREATER_THAN' },
];

/** The last months and days end today, so they say since when, whatever the first date says. */
const getFrom = ({ from, lastDays, lastMonths }: ConceptSearch) =>
  lastDays || lastMonths
    ? dayjs().subtract(Number(lastMonths), 'month').subtract(Number(lastDays), 'day').toDate()
    : from;

export const getQueryDetails = (search: ConceptSearch) => {
  const { concept, operator, timeModifier, to, value } = search;
  if (!concept) {
    return composeJson({});
  }
  const hasValue = concept.hl7Abbrev === 'NM' && !isBlank(value);

  return composeJson({
    [searches[concept.hl7Abbrev] ?? 'codedObsSearchAdvanced']: [
      { name: 'operator1', value: hasValue ? operator : '' },
      { name: 'value1', value: hasValue ? value : '' },
      { name: 'question', value: concept.uuid },
      { name: 'onOrBefore', value: endOfDay(to) },
      { name: 'onOrAfter', value: startOfDay(getFrom(search)) },
      { name: 'timeModifier', value: timeModifier },
    ],
  });
};

export const getDescription = (search: ConceptSearch, modifierInWords: string, t: TFunction) => {
  const { concept, operator, to, value } = search;
  if (!concept) {
    return '';
  }
  const sign = operators.find((one) => one.value === operator)?.label;

  return describeSearch([
    [
      concept.name,
      [
        modifierInWords,
        concept.hl7Abbrev === 'NM' && !isBlank(value) ? `${sign} ${value} ${concept.units ?? ''}`.trim() : '',
      ]
        .filter(Boolean)
        .join(', '),
    ],
    [t('dates', 'Dates'), inWords.days(getFrom(search), to, t)],
  ]);
};
