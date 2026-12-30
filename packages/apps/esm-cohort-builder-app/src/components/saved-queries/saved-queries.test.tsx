import { openmrsFetch } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';
import SavedQueries from './saved-queries.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const mockQueries = [
  { uuid: '1', name: 'male alive[AdHocDataExport]', description: 'male patients that are alive' },
  { uuid: '2', name: 'Female ages between 10 and 30', description: 'female patients between 10 and 30 years' },
];

describe('Test the saved queries component', () => {
  it('should list the saved queries', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: { results: mockQueries } } as never);

    renderWithSwr(<SavedQueries onViewQuery={vi.fn()} />);

    expect(await screen.findByText('male alive')).toBeInTheDocument();
    expect(screen.getByText('Female ages between 10 and 30')).toBeInTheDocument();
    for (const { description } of mockQueries) {
      expect(screen.getByText(description)).toBeInTheDocument();
    }
  });
});
