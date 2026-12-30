import { labGroupFilterUuids } from '@openmrs/esm-patient-common-lib';
import { Type, validators } from '@openmrs/esm-framework';

const allowedLabTableColumns = [
  'name',
  'age',
  'dob',
  'sex',
  'sisCoverage',
  'totalOrders',
  'action',
  'patientId',
] as const;
type LabTableColumnName = (typeof allowedLabTableColumns)[number];

export const configSchema = {
  laboratoryOrderTypeUuid: {
    _type: Type.String,
    _default: '52a447d3-a64a-11e3-9aeb-50e549534c5e',
    _description: 'UUID for orderType',
  },
  labTableColumns: {
    _type: Type.Array,
    _default: ['name', 'age', 'sex', 'sisCoverage', 'totalOrders', 'action'] as Array<LabTableColumnName>,
    _description: 'The columns to display in the lab table. Allowed values: ' + allowedLabTableColumns.join(', '),
    _elements: {
      _type: Type.String,
      _validators: [validators.oneOf(allowedLabTableColumns)],
    },
  },
  patientIdIdentifierTypeUuid: {
    _type: Type.UUID,
    _default: '05a29f94-c0ed-11e2-94be-8c13b969e334',
    _description:
      'Medical record number: printed on the report and shown in the "patientId" column of "labTableColumns". Is the OpenMRS ID by default.',
  },
  professionalRegistrationProviderAttributeTypeUuid: {
    _type: Type.UUID,
    _default: '0da4d3db-4385-40de-a4b0-fd8d89c4ec10',
    _description:
      'Provider attribute type with the professional registration number printed on the report. Without it, the space is left to be filled in by hand.',
  },
  enableReviewingLabResultsBeforeApproval: {
    _type: Type.Boolean,
    _default: false,
    _description:
      'Enable reviewing lab results before final approval. When enabled, lab results will be submitted for review before being approved and finalized.',
  },
  enableRealtimeLabResultNotifications: {
    _type: Type.Boolean,
    _default: false,
    _description:
      'Refresh the laboratory dashboard and show an in-app notice when a compatible SIHSALUS notifications OMOD is deployed. Enable explicitly after validating the backend transport.',
  },
  resultsViewerConcepts: {
    _type: Type.Array,
    _description: 'Conceptos de sets de laboratorio utilizados para filtrar las órdenes por grupo.',
    _default: labGroupFilterUuids.map((conceptUuid) => ({ conceptUuid })),
  },
};

export type Config = {
  enableRealtimeLabResultNotifications: boolean;
  enableReviewingLabResultsBeforeApproval: boolean;
  laboratoryOrderTypeUuid: string;
  labTableColumns: Array<LabTableColumnName>;
  patientIdIdentifierTypeUuid: string;
  professionalRegistrationProviderAttributeTypeUuid: string;
  resultsViewerConcepts: Array<{ conceptUuid: string }>;
};
