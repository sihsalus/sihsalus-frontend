import { openmrsFetch } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';

import TotalVisitsTile from './total-visits-tile.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

describe('TotalVisitsTile', () => {
  it('shows the total counted by the server, not the length of the first page', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: { results: [{ uuid: 'visit-1' }], totalCount: 263 },
    } as unknown as Awaited<ReturnType<typeof openmrsFetch>>);

    renderWithSwr(<TotalVisitsTile />);

    expect(await screen.findByText('263')).toBeInTheDocument();

    const [requested] = mockOpenmrsFetch.mock.calls[0];
    const { pathname, searchParams } = new URL(String(requested), 'https://sihsalus.test');
    expect(pathname).toMatch(/\/visit$/);
    expect(searchParams.get('totalCount')).toBe('true');
    expect(searchParams.get('limit')).toBe('1');
    expect(searchParams.get('includeInactive')).toBe('true');
    expect(searchParams.get('fromStartDate')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('does not present a false zero after an error', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('request failed'));

    renderWithSwr(<TotalVisitsTile />);

    expect(await screen.findByText('--')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});
