import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type Concept } from '../../types';
import SearchByConcepts from './search-by-concepts.component';
import { getConcepts } from './search-concept/search-concept.resource';

const mockGetConcepts = vi.mocked(getConcepts);

vi.mock('./search-concept/search-concept.resource.ts', () => ({
  getConcepts: vi.fn().mockImplementation((searchTerm) => {
    if (searchTerm === 'blood sugar') {
      return Promise.resolve(concepts);
    }
    return Promise.resolve([]);
  }),
}));

const concepts: Concept[] = [
  {
    uuid: '1000AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    units: '',
    answers: [],
    hl7Abbrev: 'ZZ',
    name: 'Whole blood sample',
    description: 'Blood samples not seperated into subtypes',
    datatype: {
      uuid: '8d4a4c94-c2cc-11de-8d13-0010c6dffd0f',
      name: 'N/A',
      description: 'Not associated with a datatype (e.g., term answers, sets)',
      hl7Abbreviation: 'ZZ',
    },
  },
  {
    uuid: '2a08da66-f326-4cac-b4cc-6efd68333847',
    units: 'mg/dl',
    answers: [],
    hl7Abbrev: 'NM',
    name: 'BLOOD SUGAR',
    description: 'Laboratory measurement of the glucose level in the blood.',
    datatype: {
      uuid: '8d4a4488-c2cc-11de-8d13-0010c6dffd0f',
      name: 'Numeric',
      description: 'Numeric value, including integer or float (e.g., creatinine, weight)',
      hl7Abbreviation: 'NM',
    },
  },
];

const search = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.type(screen.getByRole('searchbox', { name: 'Search Concepts' }), 'blood sugar');
  await user.click(await screen.findByRole('button', { name }));
};

describe('Test the search by concept component', () => {
  it('searches the last months and days, up to today', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    const since = dayjs().subtract(4, 'months').subtract(15, 'days');

    render(<SearchByConcepts onSubmit={mockSubmit} />);

    await search(user, 'BLOOD SUGAR');
    expect(mockGetConcepts).toHaveBeenCalledWith('blood sugar');
    await user.type(screen.getByTestId('last-days'), '15');
    await user.type(screen.getByTestId('last-months'), '4');
    await user.click(screen.getByTestId('search-btn'));

    const [{ query }, description] = mockSubmit.mock.calls[0];
    expect(query.customRowFilterCombination).toBe('1');
    expect(query.rowFilters).toEqual([
      {
        key: 'reporting.library.cohortDefinition.builtIn.numericObsSearchAdvanced',
        parameterValues: {
          onOrAfter: since.startOf('day').format(),
          question: concepts[1].uuid,
          timeModifier: 'ANY',
        },
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      },
    ]);
    expect(description).toBe(`BLOOD SUGAR: Any; Dates: from ${since.format('DD/MM/YYYY')}`);
  });

  it('compares a number, also with zero', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();

    render(<SearchByConcepts onSubmit={mockSubmit} />);

    await search(user, 'BLOOD SUGAR');
    await user.click(screen.getByText('>='));
    await user.type(screen.getByLabelText('Value (mg/dl)'), '0');
    await user.click(screen.getByTestId('search-btn'));

    const [{ query }, description] = mockSubmit.mock.calls[0];
    expect(query.rowFilters[0].parameterValues).toEqual({
      operator1: 'GREATER_EQUAL',
      question: concepts[1].uuid,
      timeModifier: 'ANY',
      value1: 0,
    });
    expect(description).toBe('BLOOD SUGAR: Any, >= 0 mg/dl');
  });

  it('finds who has a concept without values and forgets it when it is reset', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();

    render(<SearchByConcepts onSubmit={mockSubmit} />);

    await search(user, 'Whole blood sample');
    expect(screen.queryByText('>=')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('search-btn'));

    const [{ query }, description] = mockSubmit.mock.calls[0];
    expect(query.rowFilters[0].key).toBe('reporting.library.cohortDefinition.builtIn.codedObsSearchAdvanced');
    expect(query.rowFilters[0].parameterValues).toEqual({ question: concepts[0].uuid, timeModifier: 'ANY' });
    expect(description).toBe('Whole blood sample: Patients who have these observations');

    await user.click(screen.getByTestId('reset-btn'));
    await user.click(screen.getByTestId('search-btn'));
    expect(mockSubmit.mock.calls[1][0].query.rowFilters).toEqual([]);
  });
});
