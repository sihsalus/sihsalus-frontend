import { Type } from '@openmrs/esm-framework';
import type { FormEncountersEntry } from '@openmrs/esm-patient-common-lib';

export const configSchema = {
  forms: {
    _type: Type.Array,
    _description:
      'Forms offered and listed in the psychology page. `formUuid` accepts the name of the published form, which is ' +
      'preferred because each version has another UUID. `minAgeYears` and `maxAgeYears` limit who is offered the form.',
    _default: [
      { title: 'Evaluación psicológica integral', formUuid: 'PSIC-001-EVALUACION PSICOLOGICA INTEGRAL' },
      { title: 'Plan de atención individualizado', formUuid: 'PSIC-002-PLAN DE ATENCION INDIVIDUALIZADO' },
      { title: 'Sesión de intervención psicológica', formUuid: 'PSIC-003-SESION DE INTERVENCION PSICOLOGICA' },
      { title: 'Tamizaje de salud mental', formUuid: 'PSIC-004-TAMIZAJE DE SALUD MENTAL' },
    ],
  },
};

export interface ConfigObject {
  forms: Array<FormEncountersEntry>;
}
