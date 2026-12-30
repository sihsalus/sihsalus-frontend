import { useOpenmrsFetchAll } from '@openmrs/esm-framework';
import { useRef } from 'react';

// EMRAPI answers its own failures with HTTP 200 and the exception as the body: what is missing is the list.
const missingList = new Error('The answer of EMRAPI does not have its list');

const areSameRows = (before: Array<unknown>, now: Array<unknown>) =>
  before.length === now.length && before.every((row, index) => row === now[index]);

/**
 * Every row of an EMRAPI list. When a later refresh fails the rows stay, together with the error, so that a ward
 * does not lose its patients; and they are the same array for as long as nothing changes in them.
 */
export function useEmrapiList<Row>(url: string | null) {
  const { data, error, hasMore, mutate } = useOpenmrsFetchAll<Row | undefined>(url, { partialData: true });
  const lastList = useRef<{ rows: Array<Row>; url: string | null }>(null);
  const lacksList = Boolean(data?.some((row) => !row));

  if (data && !hasMore && !lacksList) {
    const rows = data as Array<Row>;
    if (lastList.current?.url !== url || !areSameRows(lastList.current.rows, rows)) {
      lastList.current = { rows, url };
    }
  }

  const rows = url && lastList.current?.url === url ? lastList.current.rows : undefined;
  const failure: Error | undefined = error ?? (lacksList ? missingList : undefined);

  return { data: rows, error: failure, isLoading: Boolean(url) && !rows && !failure, mutate };
}
