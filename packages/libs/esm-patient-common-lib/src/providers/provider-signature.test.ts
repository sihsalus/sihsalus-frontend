import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import { getProviderProfessionalRegistration, useUserSignatureDetails } from './provider-signature';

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

  it('finds the professional behind the user who wrote it', async () => {
    vi.mocked(openmrsFetch).mockResolvedValue({
      data: {
        results: [
          {
            uuid: 'provider-uuid',
            display: 'GDeLaCruz - Test Radiologist',
            person: { display: 'Test Radiologist' },
            attributes: [{ value: 'CMP 12345', attributeType: { uuid: attributeTypeUuid } }],
          },
        ],
      },
    } as FetchResponse);

    const { result } = renderHook(() => useUserSignatureDetails('user-uuid', attributeTypeUuid));

    await waitFor(() => expect(result.current.providerSignatureDetails.name).toBe('Test Radiologist'));
    expect(result.current.providerSignatureDetails.professionalRegistration).toBe('CMP 12345');
    expect(vi.mocked(openmrsFetch).mock.lastCall?.[0]).toContain('/provider?user=user-uuid&v=');
  });

  it('asks nothing while the author is unknown', () => {
    const { result } = renderHook(() => useUserSignatureDetails(undefined, attributeTypeUuid));

    expect(result.current).toMatchObject({ isLoading: false, providerSignatureDetails: { name: undefined } });
  });
});
