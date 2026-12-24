import { Type } from '@openmrs/esm-framework';

// Orthanc connection and public proxy mappings belong to the imaging backend.
// Do not add a competing frontend server selection or inferred fallback.
export const configSchema = {
  imagingOrderTypeUuid: {
    _type: Type.UUID,
    _description: 'Order type of the imaging examinations that clinicians request',
    _default: 'f9c5d0b8-8b5a-11e5-8e9b-12345678a01a',
  },
  findingsConceptUuid: {
    _type: Type.UUID,
    _description: 'Text concept that stores the findings of the imaging report',
    _default: 'f91ae141-2324-467c-968d-87f6a0b517df',
  },
  diagnosisConceptUuid: {
    _type: Type.UUID,
    _description: 'Text concept that stores the diagnosis of the imaging report',
    _default: 'c093c0ec-d1fd-406f-8c65-eeb079665853',
  },
  medicalRecordIdentifierTypeUuid: {
    _type: Type.UUID,
    _description: 'Identifier type of the medical record number shown in the worklist and in the printed report',
    _default: '05a29f94-c0ed-11e2-94be-8c13b969e334',
  },
  professionalRegistrationProviderAttributeTypeUuid: {
    _type: Type.UUID,
    _description: 'Provider attribute with the registration number ("colegiatura") printed in the report',
    _default: '0da4d3db-4385-40de-a4b0-fd8d89c4ec10',
  },
};

export interface ImagingConfig {
  imagingOrderTypeUuid: string;
  findingsConceptUuid: string;
  diagnosisConceptUuid: string;
  medicalRecordIdentifierTypeUuid: string;
  professionalRegistrationProviderAttributeTypeUuid: string;
}
