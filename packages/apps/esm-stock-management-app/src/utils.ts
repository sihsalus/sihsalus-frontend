import { restBaseUrl } from '@openmrs/esm-framework';
import { mutate } from 'swr';

/** Asks the server again for every list whose address starts like this one. What is on screen stays until it answers. */
export const handleMutate = (url: string) => {
  mutate((key) => typeof key === 'string' && key.startsWith(url));
};

/** Asks again for whatever an operation may change: the operations, what there is of each item and the summary. */
export const refreshStock = () => {
  handleMutate(`${restBaseUrl}/stockmanagement/stock`);
  mutate((key) => String(Array.isArray(key) ? key[0] : key).startsWith('stock-summary'));
};
