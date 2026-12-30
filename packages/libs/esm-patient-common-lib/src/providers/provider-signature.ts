import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';

interface RestProvider {
  uuid?: string;
  display?: string;
  identifier?: string;
  attributes?: Array<{
    value?: unknown;
    voided?: boolean;
    attributeType?: { uuid?: string };
  }>;
  person?: { uuid?: string; display?: string };
}

export interface ProviderSignatureDetails {
  uuid?: string;
  name?: string;
  identifier?: string;
  professionalRegistration?: string;
}

/** The registration number ("colegiatura") recorded in the profile of the professional. */
export function getProviderProfessionalRegistration(
  provider: Pick<RestProvider, 'attributes'> | null | undefined,
  attributeTypeUuid?: string,
): string | undefined {
  if (!attributeTypeUuid) return undefined;
  const value = provider?.attributes?.find(
    (attribute) =>
      !attribute.voided && attribute.attributeType?.uuid?.toLowerCase() === attributeTypeUuid.toLowerCase(),
  )?.value;

  return value == null ? undefined : String(value).trim() || undefined;
}

/** What a document needs to say about the professional who signs it. */
export function useProviderSignatureDetails(
  providerUuid?: string,
  professionalRegistrationAttributeTypeUuid?: string,
): {
  providerSignatureDetails: ProviderSignatureDetails;
  error: Error | undefined;
  isLoading: boolean;
} {
  const customRepresentation =
    'custom:(uuid,display,identifier,attributes:(uuid,display,value,voided,attributeType:(uuid,display)),person:(uuid,display))';
  const providerUrl = providerUuid ? `${restBaseUrl}/provider/${providerUuid}?v=${customRepresentation}` : null;
  const { data, error, isLoading } = useSWR<{ data: RestProvider }, Error>(providerUrl, openmrsFetch);
  const provider = data?.data;

  return {
    providerSignatureDetails: {
      uuid: provider?.uuid ?? providerUuid,
      name: provider?.person?.display ?? provider?.display,
      identifier: provider?.identifier,
      professionalRegistration: getProviderProfessionalRegistration(
        provider,
        professionalRegistrationAttributeTypeUuid,
      ),
    },
    error,
    isLoading,
  };
}
