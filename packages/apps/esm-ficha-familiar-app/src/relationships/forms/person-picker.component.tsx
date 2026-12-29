import { type PickerOption, type PickerProps, SearchPicker, usePickerSearch } from '@openmrs/esm-patient-common-lib';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { type PersonSearchResult, usePeople } from '../relationship.resources';

interface PersonPickerProps extends Pick<PickerProps, 'invalidText' | 'onChange' | 'value'> {
  /** The patient, who is not a relative of themselves. */
  patientUuid: string;
}

const nobody: Array<PersonSearchResult> = [];

/** Finds somebody who is already registered, by name or by document. */
export const PersonPicker = React.forwardRef<HTMLInputElement, PersonPickerProps>(function PersonPicker(
  { patientUuid, value, ...pickerProps },
  ref,
) {
  const { t } = useTranslation();
  const { onSearch, search } = usePickerSearch(value);
  const { data, error: searchFailed, isLoading } = usePeople(search);
  const found = (search && data) || nobody;

  const options = useMemo(
    (): Array<PickerOption> =>
      found
        .filter(({ uuid }) => uuid !== patientUuid)
        .map(({ age, display, gender, identifiers, isPatient, uuid }) => {
          const document = identifiers.find(({ preferred }) => preferred) ?? identifiers[0];
          return {
            detail: [
              gender === 'M' ? t('male', 'Male') : gender === 'F' ? t('female', 'Female') : null,
              typeof age === 'number' ? t('years', '{{count}} years', { count: age }) : null,
              document ? `${document.identifierType.display}: ${document.identifier}` : null,
              isPatient ? null : t('personWithoutRecord', 'No clinical record'),
            ]
              .filter(Boolean)
              .join(' · '),
            name: display,
            uuid,
          };
        }),
    [found, patientUuid, t],
  );

  const getWarning = () => {
    if (searchFailed) {
      return t('peopleNotLoaded', 'The search could not be done. Try again.');
    }
    return search.length > 1 && !isLoading && !options.length
      ? t('personNotFound', 'Nobody was found. Choose “Somebody new” to register them.')
      : undefined;
  };

  return (
    <SearchPicker
      {...pickerProps}
      label={t('person', 'Person')}
      onSearch={onSearch}
      options={options}
      placeholder={t('personPlaceHolder', 'Name or document')}
      ref={ref}
      value={value}
      warnText={getWarning()}
    />
  );
});
