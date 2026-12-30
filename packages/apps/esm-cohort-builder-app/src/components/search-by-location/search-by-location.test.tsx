import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocations } from '../../cohort-builder.resources';
import SearchByLocation from './search-by-location.component';

const mockLocations = [
  {
    id: 0,
    label: 'Isolation Ward',
    value: 'ac7d7773-fe9f-11ec-8b9b-0242ac1b0002',
  },
  {
    id: 1,
    label: 'Armani Hospital',
    value: '8d8718c2-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 2,
    label: 'Pharmacy',
    value: '8d871afc-c2cc-11de-8d13-0010c6dffd0f',
  },
];

const expectedQuery = {
  query: {
    columns: [
      {
        key: 'reporting.library.patientDataDefinition.builtIn.preferredName.givenName',
        name: 'firstname',
        type: 'org.openmrs.module.reporting.data.patient.definition.PatientDataDefinition',
      },
      {
        key: 'reporting.library.patientDataDefinition.builtIn.preferredName.familyName',
        name: 'lastname',
        type: 'org.openmrs.module.reporting.data.patient.definition.PatientDataDefinition',
      },
      {
        key: 'reporting.library.patientDataDefinition.builtIn.gender',
        name: 'gender',
        type: 'org.openmrs.module.reporting.data.patient.definition.PatientDataDefinition',
      },
      {
        key: 'reporting.library.patientDataDefinition.builtIn.ageOnDate.fullYears',
        name: 'age',
        type: 'org.openmrs.module.reporting.data.patient.definition.PatientDataDefinition',
      },
      {
        key: 'reporting.library.patientDataDefinition.builtIn.patientId',
        name: 'patientId',
        type: 'org.openmrs.module.reporting.data.patient.definition.PatientDataDefinition',
      },
      {
        key: 'reporting.library.patientDataDefinition.builtIn.preferredIdentifier.identifier',
        name: 'identifier',
        type: 'org.openmrs.module.reporting.data.patient.definition.PatientDataDefinition',
      },
    ],
    customRowFilterCombination: '1',
    rowFilters: [
      {
        key: 'reporting.library.cohortDefinition.builtIn.encounterSearchAdvanced',
        parameterValues: {
          locationList: [mockLocations[2].value],
          timeQualifier: 'LAST',
        },
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      },
    ],
    type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
  },
};

vi.mock('../../cohort-builder.resources', async () => {
  const original = await vi.importActual('../../cohort-builder.resources');
  return {
    ...original,
    useLocations: vi.fn(),
  };
});

const mockUseLocations = vi.mocked(useLocations);

describe('Test the search by location component', () => {
  beforeEach(() => {
    mockUseLocations.mockReturnValue(mockLocations);
  });

  it('should be able to select input values', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    render(<SearchByLocation onSubmit={mockSubmit} />);

    await user.click(screen.getByRole('combobox', { name: /^Location/ }));
    await user.click(screen.getByRole('option', { name: mockLocations[2].label }));
    expect(await screen.findByText(mockLocations[2].label, { selector: 'p' })).toBeInTheDocument();
    await user.click(screen.getByTitle('Any Encounter'));
    await user.click(screen.getByText('Most Recent Encounter'));
    await user.click(screen.getByTestId('search-btn'));

    expect(mockSubmit).toHaveBeenCalledWith(expectedQuery, 'Location: Pharmacy; Encounters: Most Recent Encounter');
  });

  it('searches again after clearing what was chosen', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    render(<SearchByLocation onSubmit={mockSubmit} />);

    await user.click(screen.getByRole('combobox', { name: /^Location/ }));
    await user.click(screen.getByRole('option', { name: mockLocations[2].label }));
    expect(await screen.findByText(mockLocations[2].label, { selector: 'p' })).toBeInTheDocument();
    await user.click(screen.getByTestId('reset-btn'));

    expect(screen.queryByText(mockLocations[2].label, { selector: 'p' })).not.toBeInTheDocument();
    await user.click(screen.getByTestId('search-btn'));
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].query.rowFilters).toEqual([]);
  });
});
