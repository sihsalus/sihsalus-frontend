import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { type Concept } from '../../../types';
import { SearchConcept } from './search-concept.component';
import { getConcepts } from './search-concept.resource';

const mockGetConcepts = vi.mocked(getConcepts);

vi.mock('./search-concept.resource.ts', () => ({ getConcepts: vi.fn() }));

const concepts: Concept[] = [
  {
    uuid: '1000AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    units: '',
    answers: [],
    hl7Abbrev: 'ZZ',
    name: 'Whole blood sample',
    description: 'Blood samples not separated into subtypes',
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

const ConceptField = ({ onChoose }: { onChoose?: (concept: Concept | null) => void }) => {
  const [concept, setConcept] = useState<Concept | null>(null);
  const [searchText, setSearchText] = useState('');
  return (
    <SearchConcept
      concept={concept}
      searchText={searchText}
      setConcept={(chosen) => {
        setConcept(chosen);
        onChoose?.(chosen);
      }}
      setSearchText={setSearchText}
    />
  );
};

describe('Test the concept search component', () => {
  beforeEach(() => {
    mockGetConcepts.mockResolvedValue(concepts);
  });

  it('should be able to search for a concept and choose it', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    render(<ConceptField onChoose={onChoose} />);

    await user.type(screen.getByRole('searchbox', { name: 'Search Concepts' }), 'blood s');
    expect(await screen.findByRole('button', { name: concepts[0].name })).toBeInTheDocument();
    expect(mockGetConcepts).toHaveBeenLastCalledWith('blood s');
    await user.click(screen.getByRole('button', { name: concepts[1].name }));

    expect(onChoose).toHaveBeenLastCalledWith(concepts[1]);
    expect(screen.getByRole('searchbox', { name: 'Search Concepts' })).toHaveValue(concepts[1].name);
    expect(screen.queryByRole('button', { name: concepts[0].name })).not.toBeInTheDocument();
  });

  it('should be able to clear the current search value', async () => {
    const user = userEvent.setup();
    render(<ConceptField />);

    const searchInput = screen.getByRole('searchbox', { name: 'Search Concepts' });
    await user.type(searchInput, 'blood');
    await user.click(screen.getByLabelText('Clear search'));

    expect(searchInput).toHaveValue('');
    expect(screen.queryByRole('button', { name: concepts[0].name })).not.toBeInTheDocument();
  });

  it('says so when nothing matches and when the search fails', async () => {
    const user = userEvent.setup();
    render(<ConceptField />);
    const searchInput = screen.getByRole('searchbox', { name: 'Search Concepts' });

    mockGetConcepts.mockResolvedValue([]);
    await user.type(searchInput, 'x');
    expect(await screen.findByText(/No concepts were found that match/)).toBeInTheDocument();

    mockGetConcepts.mockRejectedValue(new Error('500'));
    await user.type(searchInput, 'y');
    expect(await screen.findByText('The concepts could not be searched.')).toBeInTheDocument();
  });
});
