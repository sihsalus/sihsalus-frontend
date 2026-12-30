import { Type } from '@openmrs/esm-framework';
import type { FormEncountersEntry } from '@openmrs/esm-patient-common-lib';

export const configSchema = {
  forms: {
    _type: Type.Array,
    _description:
      'Forms whose records are listed in the page of screenings. `formUuid` accepts the name of the published form, ' +
      'which is preferred because each version has another UUID. `sex`, `minAgeYears` and `maxAgeYears` limit who is ' +
      'offered the form. `listedOnly` is for the forms that are filled in from the page of their own programme.',
    _default: [
      { title: 'Cáncer de cuello uterino', formUuid: 'CANCER-001-TAMIZAJE CERVICAL', sex: 'female' },
      { title: 'Cáncer de mama', formUuid: 'CANCER-002-TAMIZAJE MAMA', sex: 'female' },
      { title: 'Salud mental', formUuid: 'PSIC-004-TAMIZAJE DE SALUD MENTAL' },
      { title: 'VIH, sífilis y hepatitis B en gestantes', formUuid: 'OBST-013-TAMIZAJE PRENATAL', listedOnly: true },
      { title: 'Salud mental perinatal', formUuid: 'OBST-014-SALUD MENTAL PERINATAL', listedOnly: true },
      { title: 'Violencia en gestantes', formUuid: 'OBST-015-TAMIZAJE VIOLENCIA GESTANTE', listedOnly: true },
      { title: 'Anemia infantil', formUuid: 'CRED-001-TAMIZAJE DE ANEMIA', listedOnly: true },
      { title: 'Autismo (M-CHAT-R/F)', formUuid: 'CRED-010-TAMIZAJE TEA', listedOnly: true },
      { title: 'Salud mental infantil', formUuid: 'CRED-011-SALUD MENTAL NIÑO Y CUIDADOR', listedOnly: true },
      { title: 'Agudeza visual infantil', formUuid: 'CRED-017-TAMIZAJE VISUAL', listedOnly: true },
      { title: 'Metales pesados', formUuid: 'CRED-020-EXPOSICIÓN A METALES PESADOS', listedOnly: true },
      {
        title: 'Violencia y castigo físico infantil',
        formUuid: 'CRED-021-VIOLENCIA DISCIPLINA Y CASTIGO FÍSICO',
        listedOnly: true,
      },
      {
        title: 'Violencia y maltrato infantil',
        formUuid: '(Página 37) Ficha de Tamizaje Violencia y maltrato infantil',
        listedOnly: true,
      },
    ],
  },
};

export interface ConfigObject {
  forms: Array<FormEncountersEntry>;
}
