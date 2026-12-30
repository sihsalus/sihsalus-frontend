import { getUserFacingErrorMessage, restBaseUrl, showSnackbar, useOpenmrsFetchAll } from '@openmrs/esm-framework';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { DropdownValue, Response } from './types';

/** All the rows of a catalogue, as the options of a list. The server gives them in pages. */
export const useOptions = (resource: string): Array<DropdownValue> => {
  const { t } = useTranslation();
  const { data, error } = useOpenmrsFetchAll<Response>(`${restBaseUrl}/${resource}?v=custom:(uuid,display)`, {
    immutable: true,
  });

  useEffect(() => {
    if (error) {
      showSnackbar({
        title: t('optionsNotLoaded', 'A list could not be loaded'),
        kind: 'error',
        subtitle: getUserFacingErrorMessage(error, t('tryAgainInAMoment', 'Try again in a moment.')),
      });
    }
  }, [error, t]);

  return useMemo(() => (data ?? []).map(({ display, uuid }, id) => ({ id, label: display, value: uuid })), [data]);
};
