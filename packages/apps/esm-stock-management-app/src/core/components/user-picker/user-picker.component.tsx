import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { type User } from '../../api/types/identity/User';
import { type PageableResult } from '../../api/types/PageableResult';
import { inOneLine } from '../../utils/one-line';
import {
  type PickerOption,
  type PickerProps,
  SearchPicker,
  usePickerSearch,
} from '../search-picker/search-picker.component';

/** Somebody with a user account, whose name is the detail. */
export type PersonOption = PickerOption;

/** Stands for somebody who has no user account. */
export const otherPersonUuid = 'other';

interface UserPickerProps extends Omit<PickerProps, 'helperText'> {
  /** Whether the list ends with a choice for somebody who has no user account. */
  withOtherPerson?: boolean;
}

/** Finds a person among the users of the system by typing part of their name. */
export const UserPicker = React.forwardRef<HTMLInputElement, UserPickerProps>(function UserPicker(
  { withOtherPerson, ...pickerProps },
  ref,
) {
  const { t } = useTranslation();
  const { onSearch, search } = usePickerSearch(pickerProps.value);
  const { data, error: hasFailed } = useSWR<FetchResponse<PageableResult<User>>, Error>(
    `${restBaseUrl}/user?v=custom:(uuid,display,person:(display))&limit=20${search ? `&q=${encodeURIComponent(search)}` : ''}`,
    openmrsFetch,
    { keepPreviousData: true },
  );

  const people = useMemo(() => {
    const users: Array<PersonOption> = (data?.data?.results ?? []).map(({ display, person, uuid }) => ({
      detail: display,
      name: inOneLine(person?.display || display),
      uuid,
    }));
    return withOtherPerson ? [...users, { name: t('otherPerson', 'Another person'), uuid: otherPersonUuid }] : users;
  }, [data, t, withOtherPerson]);

  return (
    <SearchPicker
      {...pickerProps}
      onSearch={onSearch}
      options={people}
      ref={ref}
      warnText={hasFailed ? t('peopleNotLoaded', 'The list of people could not be loaded.') : undefined}
    />
  );
});
