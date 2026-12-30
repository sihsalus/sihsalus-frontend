import type { TFunction } from 'i18next';
import { composeJson } from '../../cohort-builder.utils';
import { describeSearch, endOfDay, inWords, startOfDay, toValues } from '../../search-criteria';
import { type DropdownValue } from '../../types';

export interface EnrollmentsSearchParams {
  completedFrom: Date | null;
  completedTo: Date | null;
  enrolledFrom: Date | null;
  enrolledTo: Date | null;
  selectedLocations: DropdownValue[];
  selectedPrograms: DropdownValue[];
}

export const getQueryDetails = ({
  completedFrom,
  completedTo,
  enrolledFrom,
  enrolledTo,
  selectedLocations,
  selectedPrograms,
}: EnrollmentsSearchParams) =>
  composeJson({
    patientsWithEnrollment: [
      { name: 'programs', value: toValues(selectedPrograms) },
      { name: 'enrolledOnOrAfter', value: startOfDay(enrolledFrom) },
      { name: 'enrolledOnOrBefore', value: endOfDay(enrolledTo) },
      { name: 'completedOnOrAfter', value: startOfDay(completedFrom) },
      { name: 'completedOnOrBefore', value: endOfDay(completedTo) },
      // Only this search calls them so. With the name that they have in the others, the server left them out.
      { name: 'locations', value: toValues(selectedLocations) },
    ],
  });

export const getDescription = (
  {
    completedFrom,
    completedTo,
    enrolledFrom,
    enrolledTo,
    selectedLocations,
    selectedPrograms,
  }: EnrollmentsSearchParams,
  t: TFunction,
) =>
  describeSearch([
    [t('programs', 'Programs'), inWords.options(selectedPrograms)],
    [t('location', 'Location'), inWords.options(selectedLocations)],
    [t('enrolled', 'Enrolled'), inWords.days(enrolledFrom, enrolledTo, t)],
    [t('completed', 'Completed'), inWords.days(completedFrom, completedTo, t)],
  ]);
