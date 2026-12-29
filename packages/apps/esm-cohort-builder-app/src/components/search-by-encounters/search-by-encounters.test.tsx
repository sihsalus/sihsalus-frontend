import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocations } from '../../cohort-builder.resources';
import SearchByEncounters from './search-by-encounters.component';
import { useEncounterTypes, useForms } from './search-by-encounters.resources';

const mockUseEncounterTypes = vi.mocked(useEncounterTypes);
const mockUseForms = vi.mocked(useForms);
const mockUseLocations = vi.mocked(useLocations);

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

const mockEncounterTypes = [
  {
    id: 0,
    value: '0cd5d4cb-204e-419a-9dd7-1e18e939ce4c',
    label: 'Patient Tracing Form',
  },
  {
    id: 1,
    value: '3044916a-7e5f-478b-9091-803233f27f91',
    label: 'Transfer Out',
  },
  {
    id: 2,
    value: '41af1931-184e-45f8-86ca-d42e0db0b8a1',
    label: 'Viral Load results',
  },
  {
    id: 3,
    value: 'd7151f82-c1f3-4152-a605-2f9ea7414a79',
    label: 'Visit Note',
  },
  {
    id: 4,
    value: '67a71486-1a54-468f-ac3e-7091a9a79584',
    label: 'Vitals',
  },
];

const mockForms = [
  {
    id: 0,
    value: 'bb826dc9-8c1a-4b19-83c9-b59e5e128a7b',
    label: 'POC Patient Consent',
  },
  {
    id: 1,
    value: '9326eb32-d0fd-40c3-8c30-69d5774af06d',
    label: 'POC Patient Consent v1.2',
  },
  {
    id: 2,
    value: '7f5ce1d4-a42e-4b59-840e-f239d844cf9b',
    label: 'POC Test Form',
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
          atLeastCount: 10,
          atMostCount: 20,
          encounterTypeList: [mockEncounterTypes[4].value],
          formList: [mockForms[1].value],
          locationList: [mockLocations[2].value],
        },
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      },
    ],
    type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
  },
};

vi.mock('./search-by-encounters.resources', async () => {
  const original = await vi.importActual('./search-by-encounters.resources');
  return {
    ...original,
    useForms: vi.fn(),
    useEncounterTypes: vi.fn(),
  };
});

vi.mock('../../cohort-builder.resources', async () => {
  const original = await vi.importActual('../../cohort-builder.resources');
  return {
    ...original,
    useLocations: vi.fn(),
  };
});

describe('Test the search by encounters component', () => {
  beforeEach(() => {
    mockUseForms.mockReturnValue(mockForms);
    mockUseEncounterTypes.mockReturnValue(mockEncounterTypes);
    mockUseLocations.mockReturnValue(mockLocations);
  });

  it('should be able to select input values', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();

    render(<SearchByEncounters onSubmit={mockSubmit} />);

    for (const [field, option] of [
      ['Encounters', 'Vitals'],
      ['Forms', 'POC Patient Consent v1.2'],
      ['Location', 'Pharmacy'],
    ]) {
      await user.click(screen.getByRole('combobox', { name: new RegExp(`^${field}`) }));
      await user.click(screen.getByRole('option', { name: option }));
      expect(await screen.findByText(option, { selector: 'p' })).toBeInTheDocument();
    }

    await user.type(screen.getByRole('spinbutton', { name: /at least/i }), '10');
    await user.type(screen.getByRole('spinbutton', { name: /upto this many/i }), '20');

    await user.click(screen.getByRole('button', { name: /search/i }));

    expect(mockSubmit).toHaveBeenCalledWith(
      expectedQuery,
      'Encounters: Vitals; Forms: POC Patient Consent v1.2; Location: Pharmacy; Times: 10 - 20',
    );
  });

  it('leaves the lists and the numbers empty when it is reset', async () => {
    const user = userEvent.setup();
    const mockSubmit = vi.fn();

    render(<SearchByEncounters onSubmit={mockSubmit} />);

    await user.click(screen.getByRole('combobox', { name: /^Encounters/ }));
    await user.click(screen.getByRole('option', { name: 'Vitals' }));
    expect(await screen.findByText('Vitals', { selector: 'p' })).toBeInTheDocument();
    await user.type(screen.getByTestId('atLeastCount'), '2');
    await user.click(screen.getByTestId('reset-btn'));

    expect(screen.queryByText('Vitals', { selector: 'p' })).not.toBeInTheDocument();
    expect(screen.getByTestId('atLeastCount')).toHaveValue(null);
    await user.click(screen.getByTestId('search-btn'));
    expect(mockSubmit.mock.calls[0][0].query.rowFilters).toEqual([]);
  });
});
