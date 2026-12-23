import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockResults } from 'test-utils';

import { type ConfigObject, configSchema } from '../../config-schema';
import RoutedResultsViewer from './results-viewer.extension';

const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUseGetManyObstreeData = vi.fn();

vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useParams: vi.fn(() => ({})),
}));

vi.mock('../grouped-timeline', async () => ({
  ...(await vi.importActual('../grouped-timeline')),
  useGetManyObstreeData: (conceptUuids: string[]) => mockUseGetManyObstreeData(conceptUuids),
}));

const testProps = {
  basePath: '/spa/patient/some-uuid/chart/Results',
  patientUuid: 'some-uuid',
};

mockUseConfig.mockReturnValue({
  ...getDefaultsFromConfigSchema(configSchema),
});

global.IntersectionObserver = vi.fn(function (callback, options) {
  this.observe = vi.fn();
  this.unobserve = vi.fn();
  this.disconnect = vi.fn();
  this.trigger = (entries) => callback(entries, this);
  this.options = options;
}) as unknown as typeof IntersectionObserver;

describe('ResultsViewer', () => {
  it('loads the default filters when only the published laboratory catalog is available', () => {
    // Laboratory groups that sihsalus-content publishes and the tree uses as roots.
    const publishedConcepts = new Set([
      '24305e8e-f3dc-4ac6-bf87-e4f11f3b970e',
      '968c8a41-ab1b-426c-86ee-761b88c26e40',
      '339febfd-699e-4a26-927f-1f9a7780bb5e',
      '1bcb541a-55e8-4c5d-83fb-d121a9d54d9d',
      '7e750f3a-8d5c-45b1-8e94-ebf850208e35',
      'df144cc2-6718-4005-9881-f39eafd73315',
      'bb3af485-89b6-4c04-848c-8d024a6b4a7a',
      '654b11a8-a326-45c9-885e-2fae6143404a',
      'ef0a9d25-658b-466b-9b7e-4571673b28b0',
      '656df17d-fcb7-4e72-a7cd-8748df435ed4',
      '7969c932-60db-4a38-8723-2f3a5bba8c16',
      '241eb982-1fdd-4183-a2b5-763f5ce2d528',
    ]);
    mockUseGetManyObstreeData.mockImplementation((conceptUuids: string[]) => ({
      roots: [],
      isLoading: false,
      error: conceptUuids.some((uuid) => !publishedConcepts.has(uuid)) ? new Error('Concept not found') : null,
    }));

    render(<RoutedResultsViewer {...testProps} />);

    expect(screen.getByRole('heading', { name: /test results/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /data load error/i })).not.toBeInTheDocument();
    expect(mockUseGetManyObstreeData).toHaveBeenCalledWith(
      expect.arrayContaining(['7e750f3a-8d5c-45b1-8e94-ebf850208e35']),
    );
  });

  it('should return an empty state when there is no data', async () => {
    mockUseGetManyObstreeData.mockReturnValue({
      roots: [],
      isLoading: false,
      error: null,
    });
    render(<RoutedResultsViewer {...testProps} />);

    const testResultsText = screen.getByRole('heading', { name: /test results/i });
    expect(testResultsText).toBeInTheDocument();
    expect(screen.getByText(/empty data illustration/i)).toBeInTheDocument();
    expect(screen.getByText(/There are no test results data to display for this patient/i)).toBeInTheDocument();
  });

  it('should return an error state when there is an error', async () => {
    mockUseGetManyObstreeData.mockReturnValue({
      roots: [],
      isLoading: false,
      error: new Error('An error occurred'),
    });
    render(<RoutedResultsViewer {...testProps} />);

    const testResultsText = screen.getByRole('heading', { name: /data load error/i });
    expect(testResultsText).toBeInTheDocument();
    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  });

  it('should render the Tree wrapper component component', async () => {
    mockUseGetManyObstreeData.mockReturnValue({
      roots: mockResults,
      isLoading: false,
      error: null,
    });
    render(<RoutedResultsViewer {...testProps} />);

    expect(screen.getAllByText(/complete blood count/i).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/platelets/i)).toHaveLength(2);

    expect(screen.queryByText(/hematocrit/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/hemoglobin/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Serum chemistry panel/i)).not.toBeInTheDocument();

    const checkboxesWithoutData = [
      'Serum glucose',
      'Fasting blood glucose measurement (mg/dL)',
      'Post-prandial blood glucose measurement (mg/dL)',
      'Blood urea nitrogen',
      'Serum creatinine (umol/L)',
      'Total bilirubin',
      'Serum glutamic-pyruvic transaminase',
      'Serum glutamic-oxaloacetic transaminase',
      'Alkaline phosphatase',
      'uric acid, serum',
      'Total protein',
      'Serum albumin',
      'Total cholesterol (mmol/L)',
      'Triglycerides (mmol/L)',
      'Amylase',
      'Serum sodium',
      'Serum potassium',
      'Serum calcium',
    ];

    checkboxesWithoutData.forEach((label) => {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Comprehensive metabolic panel/i })).not.toBeInTheDocument();

    const cbcButtons = screen.getAllByRole('button', { name: /Complete blood count/i });
    expect(cbcButtons.length).toBeGreaterThan(0);

    await userEvent.click(cbcButtons[0]);
    expect(screen.getAllByLabelText(/platelets/i)[0]).toBeVisible();
  });
});
