import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SearchByPersonAttributes from './search-by-person-attributes.component';
import { usePersonAttributes } from './search-by-person-attributes.resource';

const mockUsePersonAttributes = vi.mocked(usePersonAttributes);

vi.mock('./search-by-person-attributes.resource.ts', () => ({
  usePersonAttributes: vi.fn(),
}));

const personAttributes = [
  {
    id: 0,
    label: 'email',
    value: 'ac7d7773-fe9f-11ec-8b9b-0242ac1b0002',
  },
  {
    id: 1,
    label: 'Birthplace',
    value: '8d8718c2-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 2,
    label: 'Citizenship',
    value: '8d871afc-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 3,
    label: 'Civil Status',
    value: '8d871f2a-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 4,
    label: 'Health Center',
    value: '8d87236c-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 5,
    label: 'Health District',
    value: '8d872150-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 6,
    label: "Mother's Name",
    value: '8d871d18-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 7,
    label: 'Race',
    value: '8d871386-c2cc-11de-8d13-0010c6dffd0f',
  },
  {
    id: 8,
    label: 'Telephone Number',
    value: '14d4f066-15f5-102d-96e4-000c29c2a5d7',
  },
  {
    id: 9,
    label: 'Unknown patient',
    value: '8b56eac7-5c76-4b9c-8c6f-1deab8d3fc47',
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
        key: 'reporting.library.cohortDefinition.builtIn.personWithAttribute',
        parameterValues: {
          attributeType: '8d871d18-c2cc-11de-8d13-0010c6dffd0f',
          values: ['janet', 'irina'],
        },
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      },
    ],
    type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
  },
};

describe('Test the search by person attributes component', () => {
  beforeEach(() => {
    mockUsePersonAttributes.mockReturnValue(personAttributes);
  });

  it('should be able to select input values', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    render(<SearchByPersonAttributes onSubmit={mockSubmit} />);

    await user.click(screen.getByRole('combobox', { name: /person attributes/i }));
    await user.click(screen.getByRole('option', { name: "Mother's Name" }));
    await user.type(screen.getByTestId('selectedAttributeValues'), 'janet, irina,');
    await user.click(screen.getByTestId('search-btn'));

    expect(mockSubmit).toHaveBeenCalledWith(expectedQuery, "Mother's Name: janet, irina");
  });

  it('finds whoever has the attribute when no value is written', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    render(<SearchByPersonAttributes onSubmit={mockSubmit} />);

    await user.click(screen.getByRole('combobox', { name: /person attributes/i }));
    await user.click(screen.getByRole('option', { name: 'email' }));
    await user.click(screen.getByTestId('search-btn'));

    const [{ query }, description] = mockSubmit.mock.calls[0];
    expect(query.rowFilters[0].parameterValues).toEqual({ attributeType: personAttributes[0].value });
    expect(description).toBe('email: Any');
  });

  it('leaves both fields empty when it is reset', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();
    render(<SearchByPersonAttributes onSubmit={mockSubmit} />);

    await user.click(screen.getByRole('combobox', { name: /person attributes/i }));
    await user.click(screen.getByRole('option', { name: 'email' }));
    await user.type(screen.getByTestId('selectedAttributeValues'), 'a');
    await user.click(screen.getByTestId('reset-btn'));

    expect(screen.getByTestId('selectedAttributeValues')).toHaveValue('');
    await user.click(screen.getByTestId('search-btn'));
    expect(mockSubmit.mock.calls[0][0].query.rowFilters).toEqual([]);
  });
});
