import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';

export interface RelatedPerson {
  age: number | null;
  display: string;
  gender: string;
  uuid: string;
}

export interface StoredRelationship {
  endDate: string | null;
  personA: RelatedPerson;
  personB: RelatedPerson;
  relationshipType: { aIsToB: string; bIsToA: string; uuid: string };
  startDate: string | null;
  uuid: string;
}

const person = '(uuid,display,gender,age)';

const useRelationship = (relationshipUuid?: string) => {
  const { data, error } = useSWR<FetchResponse<StoredRelationship>, Error>(
    relationshipUuid
      ? `${restBaseUrl}/relationship/${relationshipUuid}?v=custom:(uuid,startDate,endDate,relationshipType:(uuid,aIsToB,bIsToA),personA:${person},personB:${person})`
      : null,
    openmrsFetch,
    // What is being changed must not start again while somebody writes.
    { revalidateOnFocus: false },
  );

  return { error, relationship: data?.data };
};

export default useRelationship;
