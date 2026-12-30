import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWRImmutable from 'swr/immutable';

import type { RelationShipType } from '../types';

const useRelationshipTypes = () => {
  const { data, error } = useSWRImmutable<FetchResponse<{ results: Array<RelationShipType> }>, Error>(
    `${restBaseUrl}/relationshiptype?v=custom:(uuid,displayAIsToB,displayBIsToA,weight)&limit=100`,
    openmrsFetch,
  );

  return { error, relationshipTypes: data?.data?.results };
};

export default useRelationshipTypes;
