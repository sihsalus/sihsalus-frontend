import { openmrsFetch } from '@openmrs/esm-framework';
import { screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithSwr } from 'test-utils';
import { startBedServer } from '../../test-utils/bed-server';
import Summary from './summary.component';

const renderPage = () =>
  renderWithSwr(
    <MemoryRouter>
      <Summary />
    </MemoryRouter>,
  );

describe('Summary', () => {
  it('counts the beds of each ward by status, and opens the list with them', async () => {
    startBedServer();
    renderPage();

    const men = (await screen.findByRole('link', { name: 'Men' })).closest('li');
    expect(screen.getByText('1 of 4 beds available')).toBeInTheDocument();
    expect(men).toHaveTextContent('1 available of 3');
    expect(
      within(men)
        .getAllByRole('listitem')
        .map(({ textContent }) => textContent),
    ).toEqual(['1 occupied', '1 in cleaning']);
    expect(screen.getByRole('link', { name: 'Men' })).toHaveAttribute('href', '/bed-administration?ward=men');
  });

  it('shows a ward without beds, and the way to add them', async () => {
    startBedServer();
    renderPage();

    const babies = await screen.findByRole('link', { name: 'Newborns' });
    expect(babies.closest('li')).toHaveTextContent(/^NewbornsWithout beds$/);
    expect(babies).toHaveAttribute('href', '/bed-administration?ward=babies');
  });

  it('explains what is missing when the hospital has no wards', async () => {
    startBedServer({ beds: [], wards: [] });
    renderPage();

    expect(await screen.findByText(/there are no wards for inpatients/i)).toBeInTheDocument();
  });

  it('says that the beds could not be read', async () => {
    vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic failure'));
    renderPage();

    expect(await screen.findByText(/error state/i)).toBeInTheDocument();
  });
});
