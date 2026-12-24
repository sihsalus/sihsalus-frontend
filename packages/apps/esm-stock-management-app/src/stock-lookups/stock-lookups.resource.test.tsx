import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { SWRConfig } from 'swr';
import { type Concept } from '../core/api/types/concept/Concept';
import { useConcept } from './stock-lookups.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const tablet = { uuid: 'tablet-uuid', display: 'Tableta' } as Concept;
const unit = { uuid: 'unit-uuid', display: 'Unidad' } as Concept;

const wrapper: React.FC<React.PropsWithChildren> = ({ children }) => (
  <SWRConfig value={{ dedupingInterval: 0, provider: () => new Map() }}>{children}</SWRConfig>
);

describe('useConcept', () => {
  const readOptions = async (catalog: Partial<Concept>) => {
    mockOpenmrsFetch.mockResolvedValue({ data: { uuid: 'catalog-uuid', ...catalog } } as FetchResponse);
    const { result } = renderHook(() => useConcept('catalog-uuid'), { wrapper });
    await waitFor(() => expect(result.current.items.uuid).toBe('catalog-uuid'));
    return result.current.items.answers;
  };

  it('offers the members of a set, which is how the content of SIH.SALUS defines its catalogs', async () => {
    await expect(readOptions({ answers: [], setMembers: [tablet, unit] })).resolves.toEqual([tablet, unit]);
  });

  it('offers the answers of the concept when it has them', async () => {
    await expect(readOptions({ answers: [tablet], setMembers: [unit] })).resolves.toEqual([tablet]);
  });

  it('offers nothing when the concept has no options', async () => {
    await expect(readOptions({})).resolves.toEqual([]);
  });
});
