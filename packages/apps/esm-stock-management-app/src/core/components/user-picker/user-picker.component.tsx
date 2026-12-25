import { ComboBox } from '@carbon/react';
import {
  type FetchResponse,
  isDesktop,
  openmrsFetch,
  restBaseUrl,
  useDebounce,
  useLayoutType,
} from '@openmrs/esm-framework';
import React, { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { type User } from '../../api/types/identity/User';
import { type PageableResult } from '../../api/types/PageableResult';
import { inOneLine } from '../../utils/one-line';
import styles from './user-picker.scss';

export interface PersonOption {
  /** The name of the user account, to tell two people with the same name apart. */
  account?: string;
  name: string;
  uuid: string;
}

/** Stands for somebody who has no user account. */
export const otherPersonUuid = 'other';

const renderPerson = ({ account, name }: PersonOption) => (
  <>
    {name}
    {account && account !== name ? <span className={styles.account}>{account}</span> : null}
  </>
);

interface UserPickerProps {
  invalidText?: string;
  label: string;
  onChange: (person: PersonOption | null) => void;
  /** Must stay the same object while the person is the same. */
  value: PersonOption | null;
  /** Whether the list ends with a choice for somebody who has no user account. */
  withOtherPerson?: boolean;
}

/** Finds a person among the users of the system by typing part of their name. */
export const UserPicker = React.forwardRef<HTMLInputElement, UserPickerProps>(function UserPicker(
  { invalidText, label, onChange, value, withOtherPerson },
  ref,
) {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const [typed, setTyped] = useState('');
  const search = useDebounce(typed.trim());
  // Once somebody is chosen the field says their name, and opening the list must offer everybody else.
  const query = search && search !== value?.name ? `&q=${encodeURIComponent(search)}` : '';
  const { data, error: hasFailed } = useSWR<FetchResponse<PageableResult<User>>, Error>(
    `${restBaseUrl}/user?v=custom:(uuid,display,person:(display))&limit=20${query}`,
    openmrsFetch,
    { keepPreviousData: true },
  );

  const people = useMemo(() => {
    const users: Array<PersonOption> = (data?.data?.results ?? []).map(({ display, person, uuid }) => ({
      account: display,
      name: inOneLine(person?.display || display),
      uuid,
    }));
    return withOtherPerson ? [...users, { name: t('otherPerson', 'Another person'), uuid: otherPersonUuid }] : users;
  }, [data, t, withOtherPerson]);

  const carbonTexts: Record<string, string> = {
    'clear.selection': t('clearSelection', 'Clear the selection'),
    'close.menu': t('closeList', 'Close the list'),
    'open.menu': t('openList', 'Open the list'),
  };

  return (
    <ComboBox<PersonOption>
      id={useId()}
      invalid={Boolean(invalidText)}
      invalidText={invalidText}
      itemToElement={renderPerson}
      items={people}
      itemToString={(person) => person?.name ?? ''}
      onChange={({ selectedItem }) => onChange(selectedItem ?? null)}
      onInputChange={setTyped}
      placeholder={t('searchByName', 'Search by name')}
      ref={ref}
      selectedItem={value}
      size={size}
      titleText={label}
      translateWithId={(messageId) => carbonTexts[messageId]}
      warn={Boolean(hasFailed)}
      warnText={t('peopleNotLoaded', 'The list of people could not be loaded.')}
    />
  );
});
