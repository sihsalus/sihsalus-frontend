import { Type, validators } from '@openmrs/esm-framework';
import {
  FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';

export const configSchema = {
  logo: {
    src: {
      _type: Type.String,
      _default: '',
      _description: 'The path or URL to the logo image of the printed document. Without it, the document has no logo.',
      _validators: [validators.isUrl],
    },
    alt: {
      _type: Type.String,
      _default: '',
      _description: 'The alternative text for the logo image, displayed when the image cannot be loaded or on hover.',
    },
  },
  country: {
    _type: Type.String,
    _description: 'The text that gets printed under the name of the facility, typically the name of the country',
    _default: 'Perú',
  },
  patientCategory: {
    _type: Type.Object,
    _description:
      'Visit Attribute Type UUIDs - These are custom attribute types that can be attached to patient visits. Each UUID represents a Visit Attribute Type in OpenMRS that stores payment-related information for the visit.',
    _default: {
      // Insurance policy number attribute type
      policyNumber: INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
      // Insurance scheme name attribute type
      insuranceScheme: FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
    },
  },
  serviceTypes: {
    _type: Type.Object,
    _description:
      'Service Type Concept Set UUID - This is an OpenMRS Concept Set UUID. The set members of this concept represent the different types of services that can be billed (e.g., Consultation, Lab Test, Procedure). Without it, services have no type.',
    _default: {
      // Concept Set UUID - The concept set whose members represent the different service types that can be billed
      billableService: '',
    },
  },
  defaultCurrency: {
    _type: Type.String,
    _description: 'The default currency for the application. Specify the currency code (e.g., KES, UGX, GBP).',
    _default: 'PEN',
  },
};

/**
 * Configuration interface for the Billing module.
 * All UUIDs represent OpenMRS resources that must exist in the system.
 * See the configSchema above for detailed descriptions of each property.
 */
export interface BillingConfig {
  logo: {
    src: string;
    alt: string;
  };
  country: string;
  patientCategory: {
    policyNumber: string;
    insuranceScheme: string;
  };
  serviceTypes: {
    billableService: string;
  };
  defaultCurrency: string;
}
