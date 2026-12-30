import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocations } from '../../cohort-builder.resources';
import SearchByEnrollments from './search-by-enrollments.component';
import { usePrograms } from './search-by-enrollments.resources';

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

const mockPrograms = [
  {
    id: 0,
    value: '64f950e6-1b07-4ac0-8e7e-f3e148f3463f',
    label: 'HIV Care and Treatment',
  },
  {
    id: 1,
    value: 'ac1bbc45-8c35-49ff-a574-9553ff789527',
    label: 'HIV Preventative Services (PEP/PrEP)',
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
        key: 'reporting.library.cohortDefinition.builtIn.patientsWithEnrollment',
        parameterValues: {
          programs: [mockPrograms[0].value],
          locations: [mockLocations[2].value],
        },
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      },
    ],
    type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
  },
};

const mockUseLocations = vi.mocked(useLocations);
const mockUsePrograms = vi.mocked(usePrograms);

vi.mock('./search-by-enrollments.resources', async () => {
  const original = await vi.importActual('./search-by-enrollments.resources');
  return {
    ...original,
    usePrograms: vi.fn(),
  };
});

vi.mock('../../cohort-builder.resources', async () => {
  const original = await vi.importActual('../../cohort-builder.resources');
  return {
    ...original,
    useLocations: vi.fn(),
  };
});

describe('Test the search by enrollments component', () => {
  beforeEach(() => {
    mockUseLocations.mockReturnValue(mockLocations);
    mockUsePrograms.mockReturnValue(mockPrograms);
  });

  it('should be able to select input values', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    render(<SearchByEnrollments onSubmit={mockSubmit} />);

    await user.click(screen.getByRole('combobox', { name: /^Location/ }));
    await user.click(screen.getByRole('option', { name: mockLocations[2].label }));
    expect(await screen.findByText(mockLocations[2].label, { selector: 'p' })).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /^Programs/ }));
    await user.click(screen.getByRole('option', { name: mockPrograms[0].label }));
    expect(await screen.findByText(mockPrograms[0].label, { selector: 'p' })).toBeInTheDocument();
    await user.click(screen.getByTestId('search-btn'));

    expect(mockSubmit).toHaveBeenCalledWith(expectedQuery, 'Programs: HIV Care and Treatment; Location: Pharmacy');
  });

  it('searches with only one of the two dates, up to the end of that day', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    render(<SearchByEnrollments onSubmit={mockSubmit} />);

    fireEvent.change(screen.getAllByLabelText('and')[0], { target: { value: '2026-11-15' } });
    await user.click(screen.getByTestId('search-btn'));

    const [{ query }, description] = mockSubmit.mock.calls[0];
    expect(query.rowFilters).toHaveLength(1);
    expect(Object.keys(query.rowFilters[0].parameterValues)).toEqual(['enrolledOnOrBefore']);
    expect(query.rowFilters[0].parameterValues.enrolledOnOrBefore).toMatch(/^2026-11-15T23:59:59/);
    expect(description).toBe('Enrolled: up to 15/11/2026');
  });
});
