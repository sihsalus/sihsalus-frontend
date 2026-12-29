import { Type } from '@openmrs/esm-framework';
import type { FormEncountersEntry } from '@openmrs/esm-patient-common-lib';

export const configSchema = {
  forms: {
    _type: Type.Array,
    _description:
      'Forms offered and listed in the physical therapy page. `formUuid` accepts the name of the published form, which is ' +
      'preferred because each version has another UUID. `minAgeYears` and `maxAgeYears` limit who is offered the form.' +
      ' Empty until sihsalus-content has a form of physical therapy: the page explains it.',
    _default: [],
  },
};

export interface ConfigObject {
  forms: Array<FormEncountersEntry>;
}
