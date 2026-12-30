import { restBaseUrl } from '@openmrs/esm-framework';
import { type MotherAndChild } from '../types';
import { useEmrapiList } from './useEmrapiList';

export interface MothersAndChildrenSearchCriteria {
  mothers?: Array<string>;
  children?: Array<string>;
  requireMotherHasActiveVisit?: boolean;
  requireChildHasActiveVisit?: boolean;
  requireChildBornDuringMothersActiveVisit?: boolean;
}

export function useMotherAndChildren(
  {
    children = [],
    mothers = [],
    requireChildBornDuringMothersActiveVisit = false,
    requireChildHasActiveVisit = false,
    requireMotherHasActiveVisit = false,
  }: MothersAndChildrenSearchCriteria,
  fetch: boolean = true,
  rep: string = null,
) {
  const params = new URLSearchParams([
    ...mothers.map((uuid) => ['mother', uuid]),
    ...children.map((uuid) => ['child', uuid]),
    ['requireMotherHasActiveVisit', String(requireMotherHasActiveVisit)],
    ['requireChildHasActiveVisit', String(requireChildHasActiveVisit)],
    ['requireChildBornDuringMothersActiveVisit', String(requireChildBornDuringMothersActiveVisit)],
    ...(rep ? [['v', rep]] : []),
  ]);

  return useEmrapiList<MotherAndChild>(fetch ? `${restBaseUrl}/emrapi/maternal/mothersAndChildren?${params}` : null);
}
