import { type FetchResponse, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { SWRConfig } from 'swr';
import { type Concept } from '../core/api/types/concept/Concept';
import { useConcept, useOptionNames } from './stock-lookups.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const tablet = { uuid: 'tablet-uuid', display: 'Tableta' } as Concept;
const unit = { uuid: 'unit-uuid', display: 'Unidad' } as Concept;
const box = {
  uuid: 'box-uuid',
  display: 'Inventory packaging unit: Box',
  names: [
    { conceptNameType: 'FULLY_SPECIFIED', locale: 'es', name: 'Unidad de empaque de inventario: Caja' },
    { conceptNameType: 'FULLY_SPECIFIED', locale: 'en', name: 'Inventory packaging unit: Box' },
    { conceptNameType: 'SHORT', locale: 'es', name: 'Caja' },
    { conceptNameType: 'SHORT', locale: 'en', name: 'Box' },
  ],
} as Concept;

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

  it('names each option with its short name in the language of the person', async () => {
    const options = await readOptions({ setMembers: [box, tablet] });
    expect(options.map(({ display }) => display)).toEqual(['Box', 'Tableta']);
  });
});

describe('useOptionNames', () => {
  it('recognizes an option by any of its names and leaves the rest as they are', async () => {
    vi.mocked(useConfig).mockReturnValue({ packingUnitsUUID: 'packaging-units' });
    mockOpenmrsFetch.mockResolvedValue({ data: { uuid: 'packaging-units', setMembers: [box] } } as FetchResponse);
    const { result } = renderHook(() => useOptionNames(), { wrapper });

    await waitFor(() => expect(result.current('Unidad de empaque de inventario: Caja')).toBe('Box'));
    expect(result.current('Inventory packaging unit: Box')).toBe('Box');
    expect(result.current('mL')).toBe('mL');
    expect(result.current(null)).toBe('');
  });
});
