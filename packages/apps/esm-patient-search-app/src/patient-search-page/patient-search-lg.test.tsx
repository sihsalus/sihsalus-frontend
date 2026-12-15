import { logError, usePagination } from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockAdvancedSearchResults } from 'test-utils';

import PatientSearchComponent from './patient-search-lg.component';

vi.mock('./patient-search-views.component', async () => ({
  ...(await vi.importActual('./patient-search-views.component')),
  PatientSearchResults: () => <div>Patient results</div>,
}));

const mockUsePagination = vi.mocked(usePagination);
const mockLogError = vi.mocked(logError);
const goTo = vi.fn();

const defaultProps = {
  fetchError: null,
  hasMore: false,
  isLoading: false,
  isValidating: false,
  query: 'Juan',
  searchResults: [],
};

describe('PatientSearchComponent', () => {
  beforeEach(() => {
    goTo.mockReset();
    mockLogError.mockClear();
    mockUsePagination.mockReturnValue({
      currentPage: 1,
      goTo,
      goToNext: vi.fn(),
      goToPrevious: vi.fn(),
      paginated: false,
      results: [],
      showNextButton: false,
      showPreviousButton: false,
      totalPages: 1,
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['more server pages remain', { hasMore: true }],
    ['another page is validating', { isValidating: true }],
  ])('does not expose the empty or registration state while %s', (_description, state) => {
    render(<PatientSearchComponent {...defaultProps} {...state} />);

    expect(screen.getByText('Searching...')).toBeInTheDocument();
    expect(screen.queryByText(/no patient charts were found/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add patient/i })).not.toBeInTheDocument();
  });

  it('hides patient registration for an embedded selection flow after search completes', () => {
    render(<PatientSearchComponent {...defaultProps} showAddPatient={false} />);

    expect(screen.getByText(/no patient charts were found/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add patient/i })).not.toBeInTheDocument();
  });

  it('shows an error instead of an indefinite loading state when a later page fails', () => {
    const error = new Error('SQL timeout');
    render(<PatientSearchComponent {...defaultProps} fetchError={error} hasMore />);

    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.queryByText('SQL timeout')).not.toBeInTheDocument();
    expect(screen.queryByText(/no patient charts were found/i)).not.toBeInTheDocument();
    expect(mockLogError).toHaveBeenCalledWith(error, 'Patient search request failed');
  });

  it('resets client pagination only when the query changes', async () => {
    const { rerender } = render(<PatientSearchComponent {...defaultProps} />);
    goTo.mockClear();

    rerender(<PatientSearchComponent {...defaultProps} query="Pedro" />);

    await waitFor(() => expect(goTo).toHaveBeenCalledWith(1));
    goTo.mockClear();

    rerender(<PatientSearchComponent {...defaultProps} query="Pedro" isValidating />);

    expect(goTo).not.toHaveBeenCalled();
  });

  it('paginates ten patients at a time', () => {
    render(<PatientSearchComponent {...defaultProps} />);

    expect(mockUsePagination).toHaveBeenCalledWith([], 10);
  });

  it.each([
    [false, 'smooth'],
    [true, 'instant'],
  ])('respects reduced motion = %s when scrolling after changing page', async (reduceMotion, behavior) => {
    const user = userEvent.setup();
    const scrollIntoView = vi.mocked(HTMLElement.prototype.scrollIntoView);
    scrollIntoView.mockClear();
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reduceMotion } as MediaQueryList);
    mockUsePagination.mockReturnValue({
      currentPage: 1,
      goTo,
      goToNext: vi.fn(),
      goToPrevious: vi.fn(),
      paginated: true,
      results: [mockAdvancedSearchResults[0] as never],
      showNextButton: true,
      showPreviousButton: false,
      totalPages: 2,
    });

    render(
      <PatientSearchComponent
        {...defaultProps}
        searchResults={[mockAdvancedSearchResults[0], mockAdvancedSearchResults[1]] as never}
      />,
    );
    await user.click(screen.getByRole('button', { name: /next page/i }));

    expect(goTo).toHaveBeenCalledWith(2);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior, block: 'start' });
  });

  it.each([
    ['the filtered result set has fewer pages', 1, 1],
    ['the pagination source temporarily reports zero pages', 0, 1],
  ])('clamps an obsolete current page when %s', async (_description, totalPages, expectedPage) => {
    mockUsePagination.mockReturnValue({
      currentPage: 3,
      goTo,
      goToNext: vi.fn(),
      goToPrevious: vi.fn(),
      paginated: false,
      results: [],
      showNextButton: false,
      showPreviousButton: true,
      totalPages,
    });

    render(<PatientSearchComponent {...defaultProps} searchResults={[{} as never]} />);

    expect(screen.getByText('Searching...')).toBeInTheDocument();
    expect(screen.queryByText(/no patient charts were found/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add patient/i })).not.toBeInTheDocument();
    await waitFor(() => expect(goTo).toHaveBeenCalledWith(expectedPage));
  });
});
