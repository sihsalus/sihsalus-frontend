import { collectOrderableConcepts, searchOrderableConcepts } from '@openmrs/esm-patient-common-lib';
import { imagingSearchEquivalences } from './medical-imaging-orders';

// Names and codes as sihsalus-content publishes them.
const catalog = collectOrderableConcepts(
  [
    ['71010', 'EXAMEN RADIOLOGICO DE TORAX; INCIDENCIA FRONTAL'],
    ['71020', 'EXAMEN RADIOLOGICO DE TORAX, 2 INCIDENCIAS, FRONTAL Y LATERAL'],
    ['71100', 'EXAMEN RADIOLOGICO, COSTILLAS, UNILATERAL; 2 INCIDENCIAS'],
    ['73560', 'EXAMEN RADIOLOGICO DE RODILLA, 1 O 2 INCIDENCIAS'],
    ['73564', 'EXAMEN RADIOLOGICO, RODILLA; COMPLETO, CUATRO O MAS VISTAS'],
    ['73590', 'EXAMEN RADIOLOGICO, TIBIA Y PERONE, 2 VISTAS'],
    ['70355', 'ORTOPANTOGRAMA (P. EJ.RADIOGRAFIA PANORAMICA)'],
    ['70450.01', 'TOMOGRAFIA AXIAL COMPUTARIZADA DE CABEZA Y CUELLO; SIN MATERIAL DE CONTRASTE'],
    ['76506', 'ECOENCEFALOGRAFIA, TIEMPO REAL CON DOCUMENTACION DE IMAGENES'],
    ['76801', 'ECOGRAFIA, UTERO GRAVIDO, TIEMPO REAL, EVALUACION FETAL Y MATERNA, PRIMER TRIMESTRE'],
    ['76830', 'ECOGRAFIA TRANSVAGINAL'],
    ['76856', 'ECOGRAFIA PELVICA (NO OBSTETRICA), TIEMPO REAL CON DOCUMENTACION DE IMAGENES'],
    ['76870', 'ECOGRAFIA, ESCROTO Y CONTENIDO'],
    ['76820.01', 'ECOGRAFIA DOPPLER FETAL'],
    ['93882.01', 'ESTUDIO DOPPLER CAROTIDEO'],
    ['93970.02', 'ECOGRAFIA DOPPLER (DUPLEX) DE LAS VENAS DE LAS EXTREMIDADES INFERIORES'],
  ].map(([code, display]) => ({ uuid: code, display, names: [{ display }, { display: code }] })),
);

describe('medical imaging search', () => {
  it.each([
    ['radiografía de tórax', ['71010', '71020']],
    ['rx tórax pa y lateral', ['71020']],
    ['rx de rodilla ap y lateral', ['73560']],
    ['radiografía de parrilla costal', ['71100']],
    ['rayos x de pierna', ['73590']],
    ['radiografía panorámica', ['70355']],
    ['tac cerebral', ['70450.01']],
    ['ecografía transfontanelar', ['76506']],
    ['ecografía obstétrica', ['76801']],
    ['ecografía ginecológica', ['76830', '76856']],
    ['ecografía testicular', ['76870']],
    ['ecografía doppler obstétrica', ['76820.01']],
    ['eco doppler carotídeo', ['93882.01']],
    ['eco doppler venoso de miembros inferiores', ['93970.02']],
    ['71020', ['71020']],
  ])('finds what professionals call "%s"', (request, codes) => {
    const found = searchOrderableConcepts(catalog, request, imagingSearchEquivalences);

    expect(found.map(({ conceptUuid }) => conceptUuid).sort()).toEqual(codes);
    expect(found.some(({ approximateMatch }) => approximateMatch)).toBe(false);
  });
});
