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

const providerRepresentation =
  'custom:(uuid,display,identifier,attributes:(uuid,display,value,voided,attributeType:(uuid,display)),person:(uuid,display))';

/** What a document needs to say about the professional who signs it. */
export function useProviderSignatureDetails(providerUuid?: string, professionalRegistrationAttributeTypeUuid?: string) {
  const { data, error, isLoading } = useSWR<{ data: RestProvider }, Error>(
    providerUuid ? `${restBaseUrl}/provider/${providerUuid}?v=${providerRepresentation}` : null,
    openmrsFetch,
  );

  return {
    providerSignatureDetails: getSignatureDetails(data?.data, professionalRegistrationAttributeTypeUuid, providerUuid),
    error,
    isLoading,
  };
}

/**
 * The same data for the person who wrote a record. It looks the professional up by name, because a
 * search by user needs the privilege "Get Users", which clinical roles do not have.
 */
export function usePersonSignatureDetails(
  person?: { uuid: string; display?: string },
  professionalRegistrationAttributeTypeUuid?: string,
) {
  const { data, error, isLoading } = useSWR<{ data: { results: Array<RestProvider> } }, Error>(
    person?.display
      ? `${restBaseUrl}/provider?q=${encodeURIComponent(person.display)}&v=${providerRepresentation}`
      : null,
    openmrsFetch,
  );
  const provider = data?.data?.results?.find((candidate) => candidate.person?.uuid === person?.uuid);

  return {
    providerSignatureDetails: {
      ...getSignatureDetails(provider, professionalRegistrationAttributeTypeUuid),
      name: person?.display,
    },
    error,
    isLoading,
  };
}

function getSignatureDetails(
  provider: RestProvider | undefined,
  professionalRegistrationAttributeTypeUuid?: string,
  providerUuid?: string,
): ProviderSignatureDetails {
  return {
    uuid: provider?.uuid ?? providerUuid,
    name: provider?.person?.display ?? provider?.display,
    identifier: provider?.identifier,
    professionalRegistration: getProviderProfessionalRegistration(provider, professionalRegistrationAttributeTypeUuid),
  };
}
