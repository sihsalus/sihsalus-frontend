import { Type } from '@openmrs/esm-framework';

export const configSchema = {
  savedCohortTypeUuid: {
    _type: Type.UUID,
    _description:
      'Type of the patient lists that saved cohorts become. It is the one that the patient lists give to the lists that a user creates.',
    _default: 'e71857cb-33af-4f2c-86ab-7223bcfa37ad',
  },
};

export interface ConfigObject {
  savedCohortTypeUuid: string;
}
