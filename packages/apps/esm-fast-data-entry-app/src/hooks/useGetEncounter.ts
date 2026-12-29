import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';

const encounterUrl = `${restBaseUrl}/encounter/`;
const observation = 'uuid,display,concept:(uuid,display),value';
const representation = `custom:(uuid,obs:(${observation},groupMembers:(${observation})))`;

const useGetEncounter = (encounterUuid) => {
  const url = encounterUuid ? `${encounterUrl}${encounterUuid}?v=${representation}` : null;
  const { data, error } = useSWR(url, async () => {
    const res = await openmrsFetch(url);
    const encounter = res.data || null;
    return encounter;
  });

  return {
    encounter: data,
    isLoading: !error && data,
    error,
  };
};

export default useGetEncounter;
