import type { TFunction } from 'i18next';
import { composeJson } from '../../cohort-builder.utils';
import { describeSearch } from '../../search-criteria';
import { type DropdownValue } from '../../types';

/** The values of a text with commas. Without any, the attribute is found with whatever it has. */
export const splitValues = (text: string) =>
  text
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

export const getQueryDetails = (attribute: DropdownValue | null, values: Array<string>) =>
  composeJson(
    attribute
      ? {
          personWithAttribute: [
            { name: 'attributeType', value: attribute.value },
            { name: 'values', value: values },
          ],
        }
      : {},
  );

export const getDescription = (attribute: DropdownValue | null, values: Array<string>, t: TFunction) =>
  attribute ? describeSearch([[attribute.label, values.join(', ') || t('any', 'Any')]]) : '';
