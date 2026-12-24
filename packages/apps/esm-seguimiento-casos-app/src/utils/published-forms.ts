import { restBaseUrl, useOpenmrsFetchAll } from '@openmrs/esm-framework';
import { useCallback } from 'react';

export interface PublishedForm {
  uuid: string;
  name: string;
  published: boolean;
}

const normalizeName = (name = '') => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** Each version of a form has its own UUID, so the name is what joins the records of all of them. */
export function isSameForm(form: { uuid: string; name: string } | null | undefined, nameOrUuid: string | undefined) {
  if (!form || !nameOrUuid?.trim()) {
    return false;
  }
  return form.uuid === nameOrUuid.trim() || normalizeName(form.name) === normalizeName(nameOrUuid);
}

/** Finds configured forms among the ones the server publishes, so that a missing one is never offered. */
export function usePublishedForms() {
  const { data, error, isLoading } = useOpenmrsFetchAll<PublishedForm>(
    `${restBaseUrl}/form?v=custom:(uuid,name,published)`,
    { immutable: true },
  );

  const findForm = useCallback(
    (nameOrUuid: string) => {
      const matches = (data ?? []).filter((form) => form.published && isSameForm(form, nameOrUuid));
      return matches.length === 1 ? matches[0] : undefined;
    },
    [data],
  );

  return { findForm, error, isLoading };
}
