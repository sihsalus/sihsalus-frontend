import {
  collectOrderableConcepts,
  type OrderableConceptNode,
  type SearchEquivalence,
  searchOrderableConcepts,
} from './orderable-concept-matching';

// Names/UUID verified read-only in SIHSALUS/laboratorio/1300 on 2026-09-07.
// Metadata only: no patient fixture and no assumption of deployed orderability.
const hematocrit: OrderableConceptNode = {
  uuid: '9a9c73d0-76e6-4b84-b20c-dfe8efea9542',
  display: 'Prueba de hematocrito',
  names: ['Hct', 'Hematocrit', 'Prueba de hematocrito', 'PCV', 'Packed cell volume', 'Crit', 'Hto'].map((display) => ({
    display,
  })),
};

const catalog = collectOrderableConcepts([hematocrit], {});

describe('catalog concept name matching', () => {
  it.each(['hematocrito', ' HÉMATOCRITO ', 'hemato', 'Hct', 'Hto', 'PCV', 'packed cell', 'volume cell packed'])(
    'finds the original hematocrit concept using %s',
    (query) => {
      expect(searchOrderableConcepts(catalog, query)).toEqual([
        expect.objectContaining({
          conceptUuid: hematocrit.uuid,
          label: hematocrit.display,
        }),
      ]);
      expect(searchOrderableConcepts(catalog, query)[0].approximateMatch).toBeUndefined();
    },
  );

  it.each(['hematocrtio', 'hematocito', 'hematocritoo', 'hematocryto'])(
    'labels a single spelling error (%s) as approximate',
    (query) => {
      expect(searchOrderableConcepts(catalog, query)[0]).toEqual(
        expect.objectContaining({
          conceptUuid: hematocrit.uuid,
          approximateMatch: true,
        }),
      );
    },
  );

  it('does not invent a recuento synonym or mix words from different names', () => {
    expect(searchOrderableConcepts(catalog, 'recuento de hematocrito')).toEqual([]);
    expect(searchOrderableConcepts(catalog, 'packed hematocrito')).toEqual([]);
  });

  it.each([
    ['hepatitis C', 'Hepatitis B anticuerpos'],
    ['test tipo I', 'Test tipo II'],
    ['test tipo VIII', 'Test tipo XVIII'],
    ['alanina con piridoxal', 'Alanina IFCC sin piridoxal concentracion'],
    ['bilirrubina directa', 'Bilirrubina indirecta'],
    ['alanina IFCC', 'Alanina IFCC2'],
  ])('does not substitute a qualifier or code: %s / %s', (query, display) => {
    expect(
      searchOrderableConcepts(collectOrderableConcepts([{ uuid: 'synthetic-distinct-test', display }], {}), query),
    ).toEqual([]);
  });

  it('uses a recuento synonym when explicitly supplied by the configured catalog', () => {
    const configuredCatalog = collectOrderableConcepts(
      [
        {
          ...hematocrit,
          names: [...(hematocrit.names ?? []), { display: 'Recuento de hematocrito' }],
        },
      ],
      {},
    );
    expect(searchOrderableConcepts(configuredCatalog, 'hematocrito recuento')[0].conceptUuid).toBe(hematocrit.uuid);
  });

  it('prefers direct names over approximate matches', () => {
    const tests = collectOrderableConcepts(
      [
        hematocrit,
        {
          uuid: 'synthetic-spelling-test',
          display: 'Hematocrito X',
          names: [{ display: 'Hematocryto' }],
        },
      ],
      {},
    );
    expect(searchOrderableConcepts(tests, 'hematocryto').map((test) => test.conceptUuid)).toEqual([
      'synthetic-spelling-test',
    ]);
  });

  it('keeps similarly named methods as separate concepts', () => {
    const tests = collectOrderableConcepts(
      [
        { uuid: 'synthetic-method-one', display: 'Alanina IFCC con piridoxal' },
        { uuid: 'synthetic-method-two', display: 'Alanina IFCC sin piridoxal' },
      ],
      {},
    );
    expect(searchOrderableConcepts(tests, 'IFCC alanina')).toHaveLength(2);
    expect(searchOrderableConcepts(tests, 'alanina con piridoxal').map((test) => test.conceptUuid)).toEqual([
      'synthetic-method-one',
    ]);
  });

  it.each(['Htc', 'IgM', 'hepatitis C', 'glucosa 124 horas', 'glucosa 2 horas'])(
    'does not approximately substitute short codes or numbers: %s',
    (query) => {
      const tests = collectOrderableConcepts(
        [
          hematocrit,
          { uuid: 'synthetic-igg', display: 'Hepatitis B IgG' },
          { uuid: 'synthetic-24', display: 'Glucosa 24 horas' },
        ],
        {},
      );
      expect(searchOrderableConcepts(tests, query)).toEqual([]);
    },
  );

  it('merges names of non-adjacent duplicate UUIDs, not different tests or retired concepts', () => {
    const tests = collectOrderableConcepts(
      [
        { uuid: 'synthetic-group-a', display: 'A', setMembers: [hematocrit] },
        { uuid: 'synthetic-other', display: 'Hemograma' },
        {
          uuid: 'synthetic-group-b',
          display: 'B',
          setMembers: [{ ...hematocrit, names: [{ name: 'Otra etiqueta' }] }],
        },
        { uuid: 'synthetic-retired', display: 'Retirado', retired: true },
      ],
      { [hematocrit.uuid]: ['Alias configurado'] },
    );
    expect(tests).toHaveLength(2);
    const test = tests.find((test) => test.conceptUuid === hematocrit.uuid);
    expect(test?.synonyms).toEqual(expect.arrayContaining(['Hct', 'Otra etiqueta', 'Alias configurado']));
    expect(test?.groupLabel).toBe('A');
  });

  it('searches both concept names and provided synonyms, excluding voided names', () => {
    const tests = collectOrderableConcepts(
      [
        {
          ...hematocrit,
          synonyms: ['Nombre adicional'],
          names: [{ display: 'Nombre anulado', voided: true }, { name: 'Nombre activo' }],
        },
      ],
      {},
    );
    expect(searchOrderableConcepts(tests, 'adicional')).toHaveLength(1);
    expect(searchOrderableConcepts(tests, 'activo')).toHaveLength(1);
    expect(searchOrderableConcepts(tests, 'anulado')).toHaveLength(0);
  });

  it('handles empty inputs without making a grammatical word match everything', () => {
    expect(searchOrderableConcepts(catalog, '  ')).toEqual(catalog);
    expect(searchOrderableConcepts(catalog, 'de la')).toEqual([]);
    expect(searchOrderableConcepts([], 'hematocrito')).toEqual([]);
  });

  it('still finds an explicitly supplied short alias that is also a connecting word', () => {
    const tests = collectOrderableConcepts(
      [{ uuid: 'synthetic-la', display: 'Catalog test', names: [{ display: 'LA' }] }],
      {},
    );
    expect(searchOrderableConcepts(tests, 'LA').map((test) => test.conceptUuid)).toEqual(['synthetic-la']);
    expect(searchOrderableConcepts(tests, 'de la')).toEqual([]);
  });

  it('ranks a complete catalog name before partial names without discarding the other tests', () => {
    const tests = collectOrderableConcepts(
      [
        { uuid: 'synthetic-panel', display: 'A panel hematocrito' },
        { uuid: 'synthetic-individual', display: 'Hematocrito' },
      ],
      {},
    );
    expect(searchOrderableConcepts(tests, 'hematocrito').map((test) => test.conceptUuid)).toEqual([
      'synthetic-individual',
      'synthetic-panel',
    ]);
  });
});

// Names copied from the MINSA procedure catalog (sections 1.4.1 and 1.4.2): capitals and no accents.
describe('everyday words for catalog names', () => {
  const equivalences: Array<SearchEquivalence> = [
    { terms: ['radiografía', 'rx', 'rayos x'], catalogTerms: ['examen radiológico'] },
    { terms: ['ecografía', 'eco'], catalogTerms: ['ecografía', 'ultrasonido'] },
    { terms: ['obstétrica'], catalogTerms: ['útero grávido'] },
  ];
  const imaging = collectOrderableConcepts([
    { uuid: 'chest', display: 'EXAMEN RADIOLOGICO DE TORAX; INCIDENCIA FRONTAL', names: [{ display: '71010' }] },
    { uuid: 'ribs', display: 'EXAMEN RADIOLOGICO, COSTILLAS, BILATERAL; INCLUYENDO EL TORAX POSTEROANTERIOR' },
    { uuid: 'chest-ultrasound', display: 'ECOGRAFIA DE TORAX (INCLUYENDO MEDIASTINO)' },
    { uuid: 'pelvic', display: 'ECOGRAFIA PELVICA (NO OBSTETRICA)' },
    { uuid: 'pregnancy', display: 'ECOGRAFIA, UTERO GRAVIDO, VIA TRANSVAGINAL' },
    { uuid: 'nuchal', display: 'ULTRASONIDO, UTERO GRAVIDO, MEDICION DE LA TRANSLUCENCIA DE NUCA' },
    { uuid: 'breast', display: 'ECOGRAFIA DE MAMA, UNILATERAL' },
    { uuid: 'kidney', display: 'ECOGRAFIA RENAL' },
  ]);
  const search = (term: string) =>
    searchOrderableConcepts(imaging, term, equivalences).map(({ conceptUuid }) => conceptUuid);

  it.each(['radiografía de tórax', 'Rx torax', 'rayos X de tórax', 'tórax radiogr', 'examen radiologico torax'])(
    'finds the chest examinations with "%s"',
    (term) => {
      expect(search(term).sort()).toEqual(['chest', 'ribs']);
    },
  );

  it('finds nothing with everyday words when the catalog has no equivalences', () => {
    expect(searchOrderableConcepts(imaging, 'radiografía de tórax')).toEqual([]);
  });

  it('accepts any of the catalog words and leaves out the opposite examination', () => {
    expect(search('ecografía obstétrica')).toEqual(['pregnancy', 'nuchal']);
  });

  it('finds the singular of the catalog when a plural is typed', () => {
    expect(search('ecografía de mamas')).toEqual(['breast']);
    expect(search('ecografías renales')).toEqual(['kidney']);
  });

  it('still finds an examination by its code', () => {
    expect(search('71010')).toEqual(['chest']);
  });

  it('tells how close each name is to what was typed', () => {
    const results = searchOrderableConcepts(imaging, 'rx tórax', equivalences);
    const positionOf = (uuid: string) => results.find(({ conceptUuid }) => conceptUuid === uuid)?.matchPosition ?? -1;

    expect(positionOf('chest')).toBeGreaterThanOrEqual(0);
    expect(positionOf('chest')).toBeLessThan(positionOf('ribs'));
  });
});
