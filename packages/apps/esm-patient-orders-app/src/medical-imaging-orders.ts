import { type SearchEquivalence } from '@openmrs/esm-patient-common-lib';

/** Sections of the MINSA procedure catalog, published by sihsalus-content, with the examinations to request. */
export const imagingConceptSets = [
  '1ac7b421-f14e-49bd-b93a-70c1162b0eea', // 1.4.1 Diagnostic radiology, tomography and magnetic resonance
  'c4817ec6-96ae-40b1-93bb-7bcfddbc04e8', // 1.4.2 Diagnostic ultrasound
  'b57266f0-f88d-4708-8b78-67b9aa9a011b', // 1.4.5 Mammography
  'd007a46d-72af-412b-bac0-9d3dadb8bfcc', // 1.4.6 Bones and joints
  'f173b44a-3674-4c20-81e9-81a08a8c72a9', // 1.6.12 Vascular studies, with the Doppler ultrasounds
];

/**
 * The catalog has no synonyms: it writes "examen radiológico" where everyone says "radiografía" or
 * "rayos X". Remove an entry when the terminology service publishes it as a synonym.
 */
export const imagingSearchEquivalences: Array<SearchEquivalence> = [
  { terms: ['radiografía', 'rx', 'rayos x', 'placa'], catalogTerms: ['examen radiológico'] },
  { terms: ['radiografía panorámica', 'ortopantomografía'], catalogTerms: ['ortopantograma'] },
  {
    terms: ['ap y lateral', 'pa y lateral'],
    catalogTerms: [
      'frontal lateral',
      'anteroposterior lateral',
      '2 incidencias',
      'dos incidencias',
      '2 vistas',
      'dos vistas',
    ],
  },
  { terms: ['pa'], catalogTerms: ['frontal', 'posteroanterior'] },
  { terms: ['ap'], catalogTerms: ['frontal', 'anteroposterior'] },
  { terms: ['tomografía', 'tac', 'tc', 'tem'], catalogTerms: ['tomografía', 'tem'] },
  { terms: ['angiotac', 'angiotem', 'angiotomografía'], catalogTerms: ['angiotem', 'angiografía tomografía'] },
  { terms: ['resonancia', 'rm', 'rmn'], catalogTerms: ['resonancia magnética'] },
  { terms: ['ecografía', 'eco', 'ultrasonido'], catalogTerms: ['ecografía', 'ultrasonido'] },
  { terms: ['ecocardiograma'], catalogTerms: ['ecocardiografía'] },
  { terms: ['densitometría'], catalogTerms: ['densidad ósea'] },
  { terms: ['serie ósea'], catalogTerms: ['survey óseo'] },
  { terms: ['tránsito intestinal'], catalogTerms: ['intestino delgado'] },
  { terms: ['obstétrica', 'embarazo', 'gestante'], catalogTerms: ['útero grávido'] },
  { terms: ['morfológica'], catalogTerms: ['anatómico detallado'] },
  { terms: ['genética', 'translucencia nucal'], catalogTerms: ['translucencia nuca'] },
  { terms: ['eco doppler', 'ecografía doppler', 'doppler'], catalogTerms: ['doppler', 'duplex'] },
  {
    terms: [
      'doppler obstétrico',
      'doppler obstétrica',
      'obstétrica doppler',
      'eco doppler obstétrico',
      'ecografía doppler obstétrica',
      'ecografía obstétrica doppler',
    ],
    catalogTerms: ['doppler fetal'],
  },
  { terms: ['venoso', 'venosa'], catalogTerms: ['venas', 'venosa'] },
  { terms: ['arterial'], catalogTerms: ['arterias', 'arterial'] },
  { terms: ['carotídeo', 'carotídea', 'carótidas'], catalogTerms: ['carotídeo', 'extracraneales'] },
  { terms: ['miembros inferiores', 'mmii'], catalogTerms: ['extremidad inferior'] },
  { terms: ['miembros superiores', 'mmss'], catalogTerms: ['extremidad superior'] },
  { terms: ['ginecológica'], catalogTerms: ['pélvica', 'transvaginal'] },
  { terms: ['próstata', 'prostática'], catalogTerms: ['pélvica', 'vesical', 'transrectal'] },
  { terms: ['testicular', 'testículo'], catalogTerms: ['escroto', 'testicular'] },
  { terms: ['vías urinarias'], catalogTerms: ['renal', 'vesical'] },
  { terms: ['mamaria'], catalogTerms: ['mama'] },
  { terms: ['ocular'], catalogTerms: ['oftálmica', 'oftálmico'] },
  { terms: ['transfontanelar', 'ecografía transfontanelar'], catalogTerms: ['ecoencefalografía'] },
  { terms: ['cerebro', 'cerebral', 'encéfalo'], catalogTerms: ['cerebro', 'cerebral', 'encéfalo', 'cabeza'] },
  {
    terms: ['hígado', 'hepática', 'hepatobiliar', 'vesícula', 'vías biliares'],
    catalogTerms: ['abdominal completa superior', 'abdominal regional', 'abdomen superior'],
  },
  { terms: ['abdomen', 'abdominal', 'abdomen simple'], catalogTerms: ['abdomen', 'abdominal'] },
  { terms: ['nariz'], catalogTerms: ['huesos nasales'] },
  { terms: ['mandíbula'], catalogTerms: ['maxilar inferior'] },
  { terms: ['parrilla costal', 'reja costal'], catalogTerms: ['costillas'] },
  { terms: ['columna'], catalogTerms: ['columna', 'canal espinal'] },
  { terms: ['columna dorsal'], catalogTerms: ['columna torácica', 'canal espinal torácica'] },
  { terms: ['coxis', 'cóccix'], catalogTerms: ['coxis', 'cóccix'] },
  { terms: ['pies'], catalogTerms: ['pie'] },
  { terms: ['brazo'], catalogTerms: ['brazo', 'húmero'] },
  { terms: ['muslo'], catalogTerms: ['muslo', 'fémur'] },
  { terms: ['pierna'], catalogTerms: ['pierna', 'tibia'] },
  { terms: ['talón'], catalogTerms: ['calcáneo'] },
];
