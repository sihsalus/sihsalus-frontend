import { restBaseUrl, useOpenmrsFetchAll } from '@openmrs/esm-framework';
import { useMemo } from 'react';

/** What the server can keep about a person. It refuses the whole person when something else is sent. */
export const usePersonAttributeTypes = () => {
  const { data, error } = useOpenmrsFetchAll<{ uuid: string }>(`${restBaseUrl}/personattributetype?v=custom:(uuid)`, {
    immutable: true,
  });
  const attributeTypes = useMemo(() => data && new Set(data.map(({ uuid }) => uuid)), [data]);

  return { attributeTypes, error };
};
