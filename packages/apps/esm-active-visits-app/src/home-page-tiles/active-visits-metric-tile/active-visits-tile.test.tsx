import { render, screen } from '@testing-library/react';

import useActiveVisits from './active-visits.resource';
import ActiveVisitsTile from './active-visits-tile.component';

vi.mock('./active-visits.resource', () => ({ default: vi.fn() }));

const mockUseActiveVisits = vi.mocked(useActiveVisits);

describe('ActiveVisitsTile', () => {
  it('shows the number of active visits of the facility', () => {
    mockUseActiveVisits.mockReturnValue({ count: 4, error: undefined, isLoading: false });

    render(<ActiveVisitsTile />);

    expect(screen.getByText('4')).toBeInTheDocument();
  });

  it.each([
    ['while loading', { count: 0, error: undefined, isLoading: true }],
    ['after an error', { count: 0, error: new Error('request failed'), isLoading: false }],
  ])('does not present a false zero %s', (_situation, state) => {
    mockUseActiveVisits.mockReturnValue(state);

    render(<ActiveVisitsTile />);

    expect(screen.getByText('--')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});
