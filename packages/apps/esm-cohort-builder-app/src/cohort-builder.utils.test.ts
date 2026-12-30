import { composeJson, downloadCSV } from './cohort-builder.utils';

describe('composeJson', () => {
  it('sends only what was filled in, and zero is an answer', () => {
    const { query } = composeJson({
      ageRangeOnDate: [
        { name: 'minAge', value: 0 },
        { name: 'maxAge', value: '' },
      ],
      encounterSearchAdvanced: [
        { name: 'formList', value: [] },
        { name: 'onOrAfter', value: undefined },
      ],
      gender: 'all',
    });

    expect(query.rowFilters).toEqual([
      {
        key: 'reporting.library.cohortDefinition.builtIn.ageRangeOnDate',
        parameterValues: { minAge: 0 },
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      },
    ]);
    expect(query.customRowFilterCombination).toBe('1');
  });

  it('leaves out who died when the search is of living people', () => {
    const { query } = composeJson({
      diedDuringPeriod: [{ livingStatus: 'alive', name: 'endDate', value: '2026-12-29' }],
      gender: 'males',
    });

    expect(query.customRowFilterCombination).toBe('NOT 1 AND 2');
    expect(query.rowFilters[0]).not.toHaveProperty('livingStatus');
  });
});

it('names the file with what was searched, without the signs that a file does not accept', () => {
  const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:synthetic');
  const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
  const link = document.createElement('a');
  vi.spyOn(link, 'click').mockReturnValue(undefined);
  const createElement = vi.spyOn(document, 'createElement').mockReturnValue(link);

  downloadCSV([], 'Fechas: desde 01/12/2026');

  expect(link.getAttribute('download')).toBe('Fechas- desde 01-12-2026.csv');
  createElement.mockRestore();
  createObjectURL.mockRestore();
  revokeObjectURL.mockRestore();
});
