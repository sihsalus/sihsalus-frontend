import type { FieldOption } from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { RelationShipType } from '../types';
import type { RelationshipDirection } from './relationship.resources';

export interface RelationshipOption extends FieldOption {
  direction: RelationshipDirection;
  typeUuid: string;
}

/**
 * What a relative can be to the patient, in alphabetical order.
 *
 * Two kinds of relationship can give the relative the same name: the son of a mother and the son of a father. Those say
 * also what the patient is.
 *
 * @param side The side where the relative already is, as the server does not let it change afterwards.
 */
export function getRelationshipOptions(
  types: Array<RelationShipType>,
  describe: (relativeIs: string, patientIs: string) => string,
  side?: RelationshipDirection,
): Array<RelationshipOption> {
  const options = types.flatMap(({ displayAIsToB, displayBIsToA, uuid }) => {
    const nameA = displayAIsToB || displayBIsToA;
    const nameB = displayBIsToA || displayAIsToB;
    const sides = [
      { direction: 'aIsToB' as const, label: nameA, patientIs: nameB },
      { direction: 'bIsToA' as const, label: nameB, patientIs: nameA },
    ];
    const offered = side
      ? sides.filter(({ direction }) => direction === side)
      : nameA === nameB
        ? sides.slice(0, 1)
        : sides;
    return offered.map((option) => ({ ...option, typeUuid: uuid, value: `${uuid}:${option.direction}` }));
  });
  const isRepeated = (name: string) => options.filter(({ label }) => label === name).length > 1;

  return options
    .map(({ patientIs, ...option }) => ({
      ...option,
      label: isRepeated(option.label) ? describe(option.label, patientIs) : option.label,
    }))
    .sort((one, other) => one.label.localeCompare(other.label));
}

/** What a relative can be to the patient, in the words of the page. Without types, there is nothing to choose yet. */
export function useRelationshipOptions(types: Array<RelationShipType> | undefined, side?: RelationshipDirection) {
  const { t } = useTranslation();

  return useMemo(
    () =>
      getRelationshipOptions(
        types ?? [],
        (relativeIs, patientIs) =>
          t('relationshipOfTwo', '{{relativeIs}} (this patient is {{patientIs}})', {
            interpolation: { escapeValue: false },
            patientIs,
            relativeIs,
          }),
        side,
      ),
    [side, t, types],
  );
}
