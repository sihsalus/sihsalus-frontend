import type { TFunction } from 'i18next';
import { composeJson } from '../../cohort-builder.utils';
import { describeSearch, inWords, toValues } from '../../search-criteria';
import { type DropdownValue } from '../../types';

export const getQueryDetails = (method: string, selectedLocations: DropdownValue[]) =>
  composeJson(
    selectedLocations.length
      ? {
          encounterSearchAdvanced: [
            { name: 'locationList', value: toValues(selectedLocations) },
            { name: 'timeQualifier', value: method },
          ],
        }
      : {},
  );

export const getDescription = (method: string, selectedLocations: DropdownValue[], t: TFunction) =>
  describeSearch([
    [t('location', 'Location'), inWords.options(selectedLocations)],
    [t('encounters', 'Encounters'), method],
  ]);
