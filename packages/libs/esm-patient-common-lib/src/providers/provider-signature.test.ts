import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import { getProviderProfessionalRegistration, usePersonSignatureDetails } from './provider-signature';

vi.mock('@openmrs/esm-framework', () => ({ openmrsFetch: vi.fn(), restBaseUrl: '/ws/rest/v1' }));

describe('provider professional registration', () => {
  const attributeTypeUuid = '0da4d3db-4385-40de-a4b0-fd8d89c4ec10';

  it('reads only the configured active Provider attribute and never treats the login identifier as CMP', () => {
    const provider = {
      uuid: 'provider-uuid',
      identifier: 'GDeLaCruz',
      attributes: [
        {
          uuid: 'other-attribute',
          value: 'not-a-registration',
          attributeType: { uuid: 'other-type', display: 'CMP' },
        },
        {
          uuid: 'voided-registration',
          voided: true,
          value: 'CMP-OLD',
          attributeType: { uuid: attributeTypeUuid, display: 'Número de Colegiatura' },
        },
        {
          uuid: 'active-registration',
          value: ' CMP-12345 ',
          attributeType: { uuid: attributeTypeUuid.toUpperCase(), display: 'Número de Colegiatura' },
        },
      ],
    };

    expect(getProviderProfessionalRegistration(provider, attributeTypeUuid)).toBe('CMP-12345');
    expect(getProviderProfessionalRegistration({ ...provider, attributes: [] }, attributeTypeUuid)).toBeUndefined();
  });
});

describe('author of a record', () => {
  const attributeTypeUuid = '0da4d3db-4385-40de-a4b0-fd8d89c4ec10';

  const author = { uuid: 'person-uuid', display: 'Test Radiologist' };
  const buildProvider = (personUuid: string, registration: string) => ({
    uuid: `provider-of-${personUuid}`,
    person: { uuid: personUuid, display: 'Test Radiologist' },
    attributes: [{ value: registration, attributeType: { uuid: attributeTypeUuid } }],
  });

  it('finds the registration number of the author, not of somebody with the same name', async () => {
    vi.mocked(openmrsFetch).mockResolvedValue({
      data: { results: [buildProvider('namesake', 'CMP 99999'), buildProvider(author.uuid, 'CMP 12345')] },
    } as FetchResponse);

    const { result } = renderHook(() => usePersonSignatureDetails(author, attributeTypeUuid));

    await waitFor(() => expect(result.current.providerSignatureDetails.professionalRegistration).toBe('CMP 12345'));
    expect(result.current.providerSignatureDetails.name).toBe('Test Radiologist');
    expect(vi.mocked(openmrsFetch).mock.lastCall?.[0]).toContain('/provider?q=Test%20Radiologist&v=');
  });

  it('keeps the name when the author has no professional profile', async () => {
    vi.mocked(openmrsFetch).mockResolvedValue({ data: { results: [] } } as FetchResponse);

    const { result } = renderHook(() =>
      usePersonSignatureDetails({ uuid: 'without-profile', display: 'Test Support' }, attributeTypeUuid),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.providerSignatureDetails).toMatchObject({ name: 'Test Support' });
    expect(result.current.providerSignatureDetails.professionalRegistration).toBeUndefined();
  });

  it('asks nothing while the author is unknown', () => {
    const { result } = renderHook(() => usePersonSignatureDetails(undefined, attributeTypeUuid));

    expect(result.current).toMatchObject({ isLoading: false, providerSignatureDetails: { name: undefined } });
  });
});
