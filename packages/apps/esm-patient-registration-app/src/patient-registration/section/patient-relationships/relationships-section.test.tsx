import { useConfig } from '@openmrs/esm-framework';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, Formik } from 'formik';
import * as reactI18next from 'react-i18next';
import { SWRConfig } from 'swr';
import es from '../../../../translations/es.json';

import { type RegistrationConfig } from '../../../config-schema';
import { type Resources, ResourcesContext } from '../../../offline.resources';
import {
  admissionInformantAttributeTypeUuid,
  documentTypeConceptUuids,
  impersonalInformantConceptUuids,
} from '../../identity/identity-documents';
import { fetchPerson, savePerson } from '../../patient-registration.resource';
import { type FormValues, type PatientIdentifierType, type RelationshipValue } from '../../patient-registration.types';
import { PatientRegistrationContext } from '../../patient-registration-context';
import { peruDniPatientIdentifierTypeUuid } from '../../peru-registration-config';

import { RelationshipsSection } from './relationships-section.component';

vi.mock('../../patient-registration.resource', () => ({
  fetchPerson: vi.fn().mockResolvedValue([
    { uuid: '42ae5ce0-d64b-11ea-9064-5adc43bbdd24', display: 'Person 1' },
    { uuid: '691eed12-c0f1-11e2-94be-8c13b969e334', display: 'Person 2' },
  ]),
  savePerson: vi.fn(),
}));

let mockResourcesContextValue = {
  addressTemplate: null,
  currentSession: {
    authenticated: true,
    sessionId: 'JSESSION',
    currentProvider: { uuid: '45ce6c2e-dd5a-11e6-9d9c-0242ac150002', identifier: 'PRO-123' },
  },
  identifierTypes: [],
  relationshipTypes: null,
} as Resources;

const initialContextValues = {
  currentPhoto: 'data:image/png;base64,1234567890',
  identifierTypes: [],
  inEditMode: false,
  initialFormValues: {} as FormValues,
  isOffline: false,
  setCapturePhotoProps: vi.fn(),
  setFieldValue: vi.fn(),
  setFieldTouched: vi.fn(),
  setInitialFormValues: vi.fn(),
  validationSchema: null,
  values: {} as FormValues,
};

const mockFetchPerson = vi.mocked(fetchPerson);
const mockSavePerson = vi.mocked(savePerson);
const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);

const minorPatientValues = {
  birthdateEstimated: true,
  yearsEstimated: 12,
  relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
} as FormValues;

const relationshipTypes = {
  results: [
    {
      displayAIsToB: 'Mother',
      aIsToB: 'Mother',
      bIsToA: 'Child',
      displayBIsToA: 'Child',
      uuid: '42ae5ce0-d64b-11ea-9064-5adc43bbdd34',
    },
    {
      displayAIsToB: 'Guardian',
      aIsToB: 'Guardian',
      bIsToA: 'Ward',
      displayBIsToA: 'Ward',
      uuid: '057de23f-3d9c-4314-9391-4452970739c6',
    },
  ],
};

const duplicateSpanishRelationshipTypes = {
  results: [
    {
      displayAIsToB: 'Padre',
      aIsToB: 'Padre',
      bIsToA: 'Hijo',
      displayBIsToA: 'Hijo',
      uuid: 'parent-child-relationship-type',
    },
    {
      displayAIsToB: 'Abuelo',
      aIsToB: 'Abuelo',
      bIsToA: 'Nieto',
      displayBIsToA: 'Nieto',
      uuid: 'grandparent-grandchild-relationship-type',
    },
    {
      displayAIsToB: 'Sobrino',
      aIsToB: 'Sobrino',
      bIsToA: 'Tío',
      displayBIsToA: 'Tío',
      uuid: 'uncle-nephew-relationship-type',
    },
    {
      displayAIsToB: 'Sobrino',
      aIsToB: 'Sobrino',
      bIsToA: 'Tío',
      displayBIsToA: 'Tío',
      uuid: 'duplicate-uncle-nephew-relationship-type',
    },
    {
      displayAIsToB: 'Niece/Nephew',
      aIsToB: 'Niece/Nephew',
      bIsToA: 'Aunt/Uncle',
      displayBIsToA: 'Aunt/Uncle',
      uuid: 'english-uncle-nephew-relationship-type',
    },
  ],
};

describe('RelationshipsSection', () => {
  beforeEach(() => {
    mockFetchPerson.mockReset();
    mockFetchPerson.mockResolvedValue([
      { uuid: '42ae5ce0-d64b-11ea-9064-5adc43bbdd24', display: 'Person 1', age: 35 },
      { uuid: '691eed12-c0f1-11e2-94be-8c13b969e334', display: 'Person 2', age: 40 },
    ]);
    mockSavePerson.mockReset();
    mockSavePerson.mockResolvedValue({
      data: { uuid: 'created-person-uuid', display: 'María Quispe' },
    } as Awaited<ReturnType<typeof savePerson>>);
    mockUseConfig.mockReturnValue({
      fieldConfigurations: {
        address: {
          useAddressHierarchy: {
            enabled: false,
          },
        },
        phone: {
          personAttributeUuid: '14d4f066-15f5-102d-96e4-000c29c2a5d7',
        },
      },
      relationshipOptions: {
        minorResponsibleRelationshipTypes: ['057de23f-3d9c-4314-9391-4452970739c6/aIsToB'],
      },
    } as RegistrationConfig);
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: null,
      relationshipTypesError: undefined,
      isLoadingRelationshipTypes: false,
    };
  });

  it('renders a loader when relationshipTypes are not available', () => {
    render(
      <ResourcesContext.Provider value={{ ...mockResourcesContextValue, isLoadingRelationshipTypes: true }}>
        <Formik initialValues={{}} onSubmit={null}>
          <Form>
            <RelationshipsSection />
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByLabelText(/loading relationships section/i)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText(/add family member or companion/i)).not.toBeInTheDocument();
  });

  it('renders a non-loading message when relationshipTypes are unavailable', () => {
    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={{}} onSubmit={null}>
          <Form>
            <RelationshipsSection />
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText('Relationship types unavailable')).toBeInTheDocument();
    expect(screen.queryByText(/add family member or companion/i)).not.toBeInTheDocument();
  });

  it('does not show relationship controls in edit mode until relationshipTypes are available', () => {
    render(
      <ResourcesContext.Provider
        value={{ ...mockResourcesContextValue, relationshipTypesError: new Error('relationship types unavailable') }}
      >
        <Formik
          initialValues={{
            relationships: [
              {
                action: undefined,
                relatedPersonName: 'Jane Doe',
                relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
                relationshipType: '42ae5ce0-d64b-11ea-9064-5adc43bbdd34/aIsToB',
                uuid: 'relationship-uuid',
              },
            ],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider
              value={{
                ...initialContextValues,
                inEditMode: true,
                values: {
                  ...initialContextValues.values,
                  relationships: [
                    {
                      action: undefined,
                      relatedPersonName: 'Jane Doe',
                      relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
                      relationshipType: '42ae5ce0-d64b-11ea-9064-5adc43bbdd34/aIsToB',
                      uuid: 'relationship-uuid',
                    },
                  ],
                },
              }}
            >
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText('Relationship types unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add family member or companion/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /relationship/i })).not.toBeInTheDocument();
  });

  it('renders relationships when relationshipTypes are available', () => {
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider value={initialContextValues}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByLabelText(/relationships section/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /family link/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add family link/i })).toBeDisabled();
    expect(screen.getByRole('option', { name: /mother/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /guardian/i })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Search existing person',
      'Register new person',
    ]);
    expect(screen.getByRole('tab', { name: /search existing person/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /register new person/i })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('searchbox', { name: /full name/i })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /first name/i })).not.toBeInTheDocument();
  });

  it('shows the persisted relationship instead of falling back to the first option', () => {
    const fatherRelationshipType = 'father/aIsToB';
    const relationships = [
      {
        isCompanion: true,
        relatedPersonName: 'Francisco PRUEBA Castillo Lima',
        relatedPersonUuid: 'francisco-uuid',
        relatedPersonAge: 40,
        relation: 'Padre',
        relationshipType: fatherRelationshipType,
        initialrelationshipTypeValue: fatherRelationshipType,
        uuid: 'father-relationship-uuid',
      },
    ] as FormValues['relationships'];
    const formValues = {
      birthdateEstimated: true,
      yearsEstimated: 12,
      relationships,
    } as FormValues;
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: {
        results: [
          {
            displayAIsToB: 'Madre',
            displayBIsToA: 'Hijo',
            uuid: 'mother',
          },
          {
            displayAIsToB: 'Padre',
            displayBIsToA: 'Hijo',
            uuid: 'father',
          },
        ],
      },
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={formValues} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: formValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByRole('combobox', { name: /relationship/i })).toHaveValue(fatherRelationshipType);
    expect(screen.getByRole('checkbox', { name: /Francisco PRUEBA Castillo Lima.*Padre/i })).toBeChecked();
  });

  it('marks an existing relationship for update when changing father to mother', async () => {
    const user = userEvent.setup();
    const setFieldValue = vi.fn();
    const fatherRelationshipType = 'father/aIsToB';
    const motherRelationshipType = 'mother/aIsToB';
    const relationships = [
      {
        relatedPersonName: 'Francisco PRUEBA Castillo Lima',
        relatedPersonUuid: 'francisco-uuid',
        relation: 'Padre',
        relationshipType: fatherRelationshipType,
        initialrelationshipTypeValue: fatherRelationshipType,
        uuid: 'father-relationship-uuid',
      },
    ] as FormValues['relationships'];
    const formValues = { relationships } as FormValues;
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: {
        results: [
          {
            displayAIsToB: 'Madre',
            displayBIsToA: 'Hijo',
            uuid: 'mother',
          },
          {
            displayAIsToB: 'Padre',
            displayBIsToA: 'Hijo',
            uuid: 'father',
          },
        ],
      },
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={formValues} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, setFieldValue, values: formValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.selectOptions(screen.getByRole('combobox', { name: /relationship/i }), motherRelationshipType);

    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].relationshipType', motherRelationshipType);
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].relation', 'Madre');
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].action', 'UPDATE');
  });

  it('submits father to mother through the real Formik context', async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();
    const fatherRelationshipType = 'father/aIsToB';
    const motherRelationshipType = 'mother/aIsToB';
    const formValues = {
      relationships: [
        {
          relatedPersonName: 'Francisco PRUEBA Castillo Lima',
          relatedPersonUuid: 'francisco-uuid',
          relation: 'Padre',
          relationshipType: fatherRelationshipType,
          initialrelationshipTypeValue: fatherRelationshipType,
          uuid: 'father-relationship-uuid',
        },
      ],
    } as FormValues;
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: {
        results: [
          {
            displayAIsToB: 'Madre',
            displayBIsToA: 'Hijo',
            uuid: 'mother',
          },
          {
            displayAIsToB: 'Padre',
            displayBIsToA: 'Hijo',
            uuid: 'father',
          },
        ],
      },
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={formValues} onSubmit={handleSubmit}>
          {(formik) => (
            <Form>
              <PatientRegistrationContext.Provider
                value={{
                  ...initialContextValues,
                  setFieldTouched: formik.setFieldTouched,
                  setFieldValue: formik.setFieldValue,
                  values: formik.values,
                }}
              >
                <RelationshipsSection />
              </PatientRegistrationContext.Provider>
              <button type="submit">Submit</button>
            </Form>
          )}
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.selectOptions(screen.getByRole('combobox', { name: /relationship/i }), motherRelationshipType);
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(handleSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          relationships: [
            expect.objectContaining({
              action: 'UPDATE',
              initialrelationshipTypeValue: fatherRelationshipType,
              relation: 'Madre',
              relationshipType: motherRelationshipType,
              uuid: 'father-relationship-uuid',
            }),
          ],
        }),
        expect.anything(),
      ),
    );
  });

  it('explains why another family link cannot be added yet', () => {
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes,
    };
    const formValues = {
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: '',
          relationshipType: '42ae5ce0-d64b-11ea-9064-5adc43bbdd34/aIsToB',
        },
      ],
    } as FormValues;

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={formValues} onSubmit={vi.fn()}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: formValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByText('Complete the family link above before adding another one.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add family link/i })).toBeDisabled();
  });

  it('orders family links by weight, hides operational roles, and keeps Other last', () => {
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: {
        results: [
          { displayAIsToB: 'Other', displayBIsToA: 'Other', uuid: 'other', weight: 999 },
          { displayAIsToB: 'Mother', displayBIsToA: 'Mother', uuid: 'mother', weight: 20 },
          { displayAIsToB: 'Doctor', displayBIsToA: 'Patient', uuid: 'doctor', weight: 1 },
          { displayAIsToB: 'Aunt/Uncle', displayBIsToA: 'Aunt/Uncle', uuid: 'aunt-uncle' },
          { displayAIsToB: 'Father', displayBIsToA: 'Father', uuid: 'father', weight: 10 },
        ],
      },
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={{ relationships: [{ action: 'ADD', relatedPersonUuid: '' }] }} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider value={initialContextValues}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    const optionLabels = screen
      .getAllByRole('option')
      .filter((option) => !option.hasAttribute('disabled'))
      .map((option) => option.textContent);

    expect(optionLabels).toEqual(['Father', 'Mother', 'Aunt/uncle', 'Other']);
    expect(screen.queryByRole('option', { name: /doctor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /patient/i })).not.toBeInTheDocument();
  });

  it('allows adding another relationship after the current one is complete', () => {
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes,
    };
    const formValues = {
      relationships: [
        {
          action: 'ADD',
          relatedPersonName: 'Jane Doe',
          relatedPersonUuid: 'related-person-uuid',
          relationshipType: '42ae5ce0-d64b-11ea-9064-5adc43bbdd34/aIsToB',
        },
      ],
    } as FormValues;

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={formValues} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: formValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByRole('button', { name: /add family link/i })).toBeEnabled();
  });

  it('moves the primary responsible flag and marks existing relationships for update', async () => {
    const user = userEvent.setup();
    const setFieldValue = vi.fn();
    const relationships = [
      {
        isCompanion: true,
        relatedPersonName: 'Maria Quispe',
        relatedPersonUuid: 'person-one',
        relation: 'Madre',
        relationshipType: 'mother/aIsToB',
        uuid: 'relationship-one',
      },
      {
        relatedPersonName: 'Juan Quispe',
        relatedPersonUuid: 'person-two',
        relation: 'Padre',
        relationshipType: 'father/aIsToB',
        uuid: 'relationship-two',
      },
    ] as FormValues['relationships'];
    mockResourcesContextValue = { ...mockResourcesContextValue, relationshipTypes };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={{ relationships }} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider
              value={{ ...initialContextValues, setFieldValue, values: { relationships } as FormValues }}
            >
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.click(screen.getByRole('checkbox', { name: /Juan Quispe.*Padre/i }));

    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].isCompanion', false);
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].action', 'UPDATE');
    expect(setFieldValue).toHaveBeenCalledWith('relationships[1].isCompanion', true);
    expect(setFieldValue).toHaveBeenCalledWith('relationships[1].action', 'UPDATE');
  });

  it.each([false, true])(
    'handles an underage relative with responsible selection %s and translates validation errors',
    (isCompanion) => {
      const translation = vi.spyOn(reactI18next, 'useTranslation').mockReturnValue({
        t: (key: string) => es[key as keyof typeof es] ?? key,
      } as unknown as ReturnType<typeof reactI18next.useTranslation>);
      const formValues = {
        ...minorPatientValues,
        yearsEstimated: 30,
        relationships: [
          {
            action: 'ADD',
            isCompanion,
            relatedPersonUuid: 'synthetic-minor',
            relatedPersonName: 'Persona sintética',
            relatedPersonAge: 1,
            relationshipType: 'synthetic-relative/aIsToB',
          },
        ],
      } as FormValues;
      mockResourcesContextValue = { ...mockResourcesContextValue, relationshipTypes };
      try {
        render(
          <ResourcesContext.Provider value={mockResourcesContextValue}>
            <Formik
              initialValues={formValues}
              initialErrors={isCompanion ? { relationships: 'responsiblePersonMustBeAdult' } : {}}
              initialTouched={{ relationships: true }}
              onSubmit={vi.fn()}
            >
              <Form>
                <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: formValues }}>
                  <RelationshipsSection />
                </PatientRegistrationContext.Provider>
              </Form>
            </Formik>
          </ResourcesContext.Provider>,
        );
        const checkbox = screen.getByRole('checkbox', { name: /Persona sintética/i });
        if (isCompanion) {
          expect(checkbox).toBeEnabled(); // Existing invalid assignments can be cleared.
          expect(screen.getAllByText(es.responsiblePersonMustBeAdult).length).toBeGreaterThan(0);
          expect(screen.queryByText('responsiblePersonMustBeAdult')).not.toBeInTheDocument();
        } else {
          expect(checkbox).toBeDisabled();
        }
      } finally {
        translation.mockRestore();
      }
    },
  );

  it('shows an error when the patient has more than one active mother', () => {
    const relationships = [
      {
        action: 'ADD',
        relatedPersonName: 'Maria Quispe',
        relatedPersonUuid: 'mother-one',
        relation: 'Madre',
        relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
      },
      {
        action: 'ADD',
        relatedPersonName: 'Ana Quispe',
        relatedPersonUuid: 'mother-two',
        relation: 'Madre',
        relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
      },
    ] as FormValues['relationships'];
    const formValues = { relationships } as FormValues;
    mockResourcesContextValue = { ...mockResourcesContextValue, relationshipTypes };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={formValues} onSubmit={vi.fn()}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: formValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByText('The patient can only have one mother')).toBeInTheDocument();
  });

  it('deduplicates relationship options and hides child/grandchild options for minor patients', () => {
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: duplicateSpanishRelationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={minorPatientValues} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: minorPatientValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByRole('option', { name: /padre/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /abuelo/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /hijo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /nieto/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('option', { name: /sobrino/i })).toHaveLength(1);
    expect(screen.getAllByRole('option', { name: /tío/i })).toHaveLength(1);
  });

  it('keeps the existing person search flow as the default', async () => {
    const user = userEvent.setup();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider value={initialContextValues}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByRole('searchbox', { name: /full name/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /register new person/i }));
    expect(screen.getByRole('textbox', { name: /first name/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /search existing person/i }));
    expect(screen.getByRole('searchbox', { name: /full name/i })).toBeInTheDocument();
  });

  it('shows an inline error when an existing person is required but none is selected', async () => {
    const user = userEvent.setup();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };
    const formValues = {
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: '',
          relationshipType: '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
        },
      ],
    } as FormValues;

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={formValues} onSubmit={vi.fn()}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: formValues }}>
              <RelationshipsSection />
              <button type="submit">Register patient</button>
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Choose somebody from the search or register a new person')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /search existing person/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /register new person/i })).toHaveAttribute('aria-selected', 'false');
  });

  it('shows the required responsible person error after the seeded relationship row is touched', () => {
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };
    const formValues = {
      ...minorPatientValues,
      relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
    } as FormValues;

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={formValues}
          initialErrors={{
            relationships: [{ relationshipType: 'relationshipTypeRequired' }],
          }}
          initialTouched={{ relationships: [{ relationshipType: true }] }}
          onSubmit={vi.fn()}
        >
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: formValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'For minors, record a responsible family member, guardian, or legal representative.',
    );
    expect(screen.getByRole('combobox', { name: /relationship/i })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Choose somebody from the search or register a new person')).toBeInTheDocument();
  });

  it('limits responsible person name inputs when creating a new person', async () => {
    const user = userEvent.setup();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider value={initialContextValues}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.click(screen.getByRole('tab', { name: /register new person/i }));

    expect(screen.getByRole('textbox', { name: /first name/i })).toHaveAttribute('maxLength', '150');
    expect(screen.getByRole('textbox', { name: /middle name/i })).toHaveAttribute('maxLength', '150');
    expect(screen.getByRole('textbox', { name: /^family name$/i })).toHaveAttribute('maxLength', '100');
    expect(screen.getByRole('textbox', { name: /second family name/i })).toHaveAttribute('maxLength', '100');
    await user.click(screen.getByRole('tab', { name: /^no$/i }));
    expect(screen.getByRole('spinbutton', { name: /approximate age/i })).toHaveAttribute('min', '0');
    expect(screen.getByRole('spinbutton', { name: /approximate age/i })).toHaveAttribute('max', '140');
  });

  it('keeps the selected existing person name after search selection', async () => {
    const user = userEvent.setup();
    const setFieldValue = vi.fn();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, setFieldValue }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.type(screen.getByRole('searchbox', { name: /full name/i }), 'Person');
    await user.click(await screen.findByText('Person 1'));

    expect(setFieldValue).toHaveBeenCalledWith(
      'relationships[0].relatedPersonUuid',
      '42ae5ce0-d64b-11ea-9064-5adc43bbdd24',
    );
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].relatedPersonName', 'Person 1');
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].relatedPersonAge', 35);
  });

  it('rejects selecting an underage existing person as the responsible person for a minor patient', async () => {
    const user = userEvent.setup();
    const setFieldValue = vi.fn();
    mockFetchPerson.mockResolvedValue([{ uuid: 'minor-person-uuid', display: 'Minor Person', age: 16 }]);
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={minorPatientValues} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider
              value={{ ...initialContextValues, setFieldValue, values: minorPatientValues }}
            >
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.selectOptions(
      screen.getByRole('combobox', { name: /relationship/i }),
      '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
    );
    await user.type(screen.getByRole('searchbox', { name: /full name/i }), 'Minor');
    await user.click(await screen.findByText('Minor Person'));

    expect(screen.getByText('Responsible person must be an adult')).toBeInTheDocument();
    expect(setFieldValue).not.toHaveBeenCalledWith('relationships[0].relatedPersonUuid', 'minor-person-uuid');
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].relatedPersonUuid', '');
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].relatedPersonName', '');
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].relatedPersonAge', undefined);
  });

  it('seeds one empty relationship row for sections that request a default responsible person form', async () => {
    const setFieldValue = vi.fn();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            birthdateEstimated: true,
            yearsEstimated: 12,
            relationships: [],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider
              value={{
                ...initialContextValues,
                setFieldValue,
                values: { birthdateEstimated: true, yearsEstimated: 12, relationships: [] } as FormValues,
              }}
            >
              <RelationshipsSection defaultNewRelationship />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await waitFor(() => expect(setFieldValue).toHaveBeenCalledWith('relationships', expect.any(Array)));
    expect(setFieldValue.mock.calls[0][1]).toMatchObject([{ relatedPersonUuid: '', action: 'ADD' }]);
  });

  it('removes an untouched automatic relationship when the patient changes from minor to adult', async () => {
    const setFieldValue = vi.fn();
    const emptyRelationship = {
      clientId: 'automatic-relationship',
      action: 'ADD' as const,
      relatedPersonUuid: '',
    };
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes,
    };

    const renderSection = (values: FormValues) => (
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={{ relationships: values.relationships }} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, setFieldValue, values }}>
              <RelationshipsSection defaultNewRelationship />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>
    );

    const { rerender } = render(
      renderSection({
        birthdateEstimated: true,
        yearsEstimated: 12,
        relationships: [emptyRelationship],
      } as FormValues),
    );

    setFieldValue.mockClear();
    rerender(
      renderSection({
        birthdateEstimated: true,
        yearsEstimated: 40,
        relationships: [emptyRelationship],
      } as FormValues),
    );

    await waitFor(() => expect(setFieldValue).toHaveBeenCalledWith('relationships', [], true));
  });

  it('stores the new responsible person on the relationship row without creating it before submit', async () => {
    const user = userEvent.setup();
    const setFieldValue = vi.fn();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, setFieldValue }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.click(screen.getByRole('tab', { name: /register new person/i }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: /relationship/i }),
      '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
    );
    await user.type(screen.getByRole('textbox', { name: /first name/i }), 'María');
    await user.type(screen.getByRole('textbox', { name: /^family name/i }), 'Quispe');
    await user.type(screen.getByRole('textbox', { name: /second family name/i }), 'Paredes');
    await user.click(screen.getByRole('radio', { name: /female/i }));
    await user.click(screen.getByRole('tab', { name: /^no$/i }));
    await user.type(screen.getByRole('spinbutton', { name: /approximate age/i }), '35');
    await user.type(screen.getByRole('textbox', { name: /^phone number/i }), '066 123-456');
    await user.type(screen.getByRole('textbox', { name: /mobile phone number/i }), '+51 987-654-321');
    await user.click(screen.getByRole('button', { name: /save companion or responsible person/i }));

    // The person must NOT be created here: it is persisted at form submit, right before
    // its relationship, so abandoning the registration leaves no orphaned person.
    expect(mockSavePerson).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(setFieldValue).toHaveBeenCalledWith('relationships[0].newPerson', {
        givenName: 'María',
        middleName: '',
        familyName: 'Quispe',
        familyName2: 'Paredes',
        gender: 'female',
        birthdate: '',
        birthdateEstimated: true,
        estimatedAge: '35',
        phone: '066123456',
        mobilePhone: '+51987654321',
        address: {},
        relationshipType: '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
        documentTypeConceptUuid: documentTypeConceptUuids.dni,
        documentNumber: '',
      }),
    );
    expect(setFieldValue).toHaveBeenCalledWith(
      'relationships[0].relationshipType',
      '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
    );
    expect(setFieldValue).toHaveBeenCalledWith('relationships[0].action', 'ADD');
  });

  it('does not create an underage responsible person for a minor patient', async () => {
    const user = userEvent.setup();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik initialValues={minorPatientValues} onSubmit={null}>
          <Form>
            <PatientRegistrationContext.Provider value={{ ...initialContextValues, values: minorPatientValues }}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.click(screen.getByRole('tab', { name: /register new person/i }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: /relationship/i }),
      '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
    );
    await user.type(screen.getByRole('textbox', { name: /first name/i }), 'Luis');
    await user.type(screen.getByRole('textbox', { name: /^family name/i }), 'Quispe');
    await user.click(screen.getByRole('radio', { name: /^male$/i }));
    await user.click(screen.getByRole('tab', { name: /^no$/i }));
    const estimatedAgeInput = screen.getByRole('spinbutton', { name: /^approximate age$/i });
    expect(estimatedAgeInput).toHaveAttribute('min', '18');
    await user.type(estimatedAgeInput, '16');
    await user.click(screen.getByRole('button', { name: /save companion or responsible person/i }));

    expect(mockSavePerson).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('spinbutton', { name: /^approximate age$/i })).toHaveAttribute('aria-invalid', 'true'),
    );
  });

  it('filters non-numeric characters from the new responsible person approximate age', async () => {
    const user = userEvent.setup();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider value={initialContextValues}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.click(screen.getByRole('tab', { name: /register new person/i }));
    await user.click(screen.getByRole('tab', { name: /^no$/i }));
    await user.type(screen.getByRole('spinbutton', { name: /approximate age/i }), 'abc12');

    expect(screen.getByRole('spinbutton', { name: /approximate age/i })).toHaveValue(12);
  });

  it('does not create a person until the minimum responsible person data is valid', async () => {
    const user = userEvent.setup();
    mockResourcesContextValue = {
      ...mockResourcesContextValue,
      relationshipTypes: relationshipTypes,
    };

    render(
      <ResourcesContext.Provider value={mockResourcesContextValue}>
        <Formik
          initialValues={{
            relationships: [{ action: 'ADD', relatedPersonUuid: '' }],
          }}
          onSubmit={null}
        >
          <Form>
            <PatientRegistrationContext.Provider value={initialContextValues}>
              <RelationshipsSection />
            </PatientRegistrationContext.Provider>
          </Form>
        </Formik>
      </ResourcesContext.Provider>,
    );

    await user.click(screen.getByRole('tab', { name: /register new person/i }));
    await user.click(screen.getByRole('button', { name: /save companion or responsible person/i }));

    expect(mockSavePerson).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: /relationship/i })).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(screen.getByRole('textbox', { name: /first name/i })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: /^family name$/i })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('genderRequired')).toBeInTheDocument();
  });

  describe('with the values of the form', () => {
    const motherType = 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB';
    const guardianType = '057de23f-3d9c-4314-9391-4452970739c6/aIsToB';
    const siblingType = 'synthetic-sibling/aIsToB';
    const unidentifiedMarker = 'unidentified-patient-attribute';
    const dniType = { uuid: peruDniPatientIdentifierTypeUuid, fieldName: 'dni', name: 'DNI' } as PatientIdentifierType;
    const newborn = { birthdateEstimated: true, yearsEstimated: 0 };

    let formValues: FormValues;

    function renderForm(values: Partial<FormValues>, identifierTypes: Array<PatientIdentifierType> = []) {
      const resources = {
        ...mockResourcesContextValue,
        identifierTypes,
        relationshipTypes: {
          results: [
            { displayAIsToB: 'Mother', displayBIsToA: 'Child', uuid: motherType.split('/')[0] },
            { displayAIsToB: 'Guardian', displayBIsToA: 'Ward', uuid: guardianType.split('/')[0] },
            { displayAIsToB: 'Sibling', displayBIsToA: 'Sibling', uuid: siblingType.split('/')[0] },
          ],
        },
      } as Resources;

      render(
        <SWRConfig value={{ provider: () => new Map() }}>
          <ResourcesContext.Provider value={resources}>
            <Formik initialValues={values as FormValues} onSubmit={vi.fn()}>
              {(formik) => {
                formValues = formik.values;
                return (
                  <PatientRegistrationContext.Provider
                    value={{
                      ...initialContextValues,
                      setFieldTouched: formik.setFieldTouched,
                      setFieldValue: formik.setFieldValue,
                      values: formik.values,
                    }}
                  >
                    <RelationshipsSection defaultNewRelationship />
                  </PatientRegistrationContext.Provider>
                );
              }}
            </Formik>
          </ResourcesContext.Provider>
        </SWRConfig>,
      );
    }

    const getRelationshipSelect = () => screen.getByRole('combobox', { name: /relationship/i });

    async function fillNewPerson(user: ReturnType<typeof userEvent.setup>, age: string) {
      await user.type(screen.getByRole('textbox', { name: /first name/i }), 'Rosa');
      await user.type(screen.getByRole('textbox', { name: /^family name/i }), 'Quispe');
      await user.type(screen.getByRole('textbox', { name: /second family name/i }), 'Paredes');
      await user.click(screen.getByRole('radio', { name: /female/i }));
      await user.click(screen.getByRole('tab', { name: /^no$/i }));
      await user.type(screen.getByRole('spinbutton', { name: /approximate age/i }), age);
    }

    beforeEach(() => {
      const config = mockUseConfig();
      mockUseConfig.mockReturnValue({
        ...config,
        fieldConfigurations: {
          ...config.fieldConfigurations,
          name: { unidentifiedPatientAttributeTypeUuid: unidentifiedMarker },
        },
        relationshipOptions: { minorResponsibleRelationshipTypes: [motherType, guardianType] },
      } as RegistrationConfig);
    });

    it('keeps an adolescent mother as the responsible person without asking to save her first', async () => {
      const user = userEvent.setup();
      renderForm(newborn);

      await user.selectOptions(await screen.findByRole('combobox', { name: /relationship/i }), motherType);
      await user.click(screen.getByRole('tab', { name: /register new person/i }));
      await fillNewPerson(user, '16');

      expect(await screen.findByRole('checkbox', { name: /Rosa Quispe Paredes.*Mother/ })).toBeChecked();
      expect(formValues.relationships[0]).toMatchObject({
        isCompanion: true,
        newPerson: { givenName: 'Rosa', estimatedAge: '16' },
        relationshipType: motherType,
      });
    });

    it('does not keep a person whose data is no longer complete', async () => {
      const user = userEvent.setup();
      renderForm(newborn);

      await user.selectOptions(await screen.findByRole('combobox', { name: /relationship/i }), motherType);
      await user.click(screen.getByRole('tab', { name: /register new person/i }));
      await fillNewPerson(user, '16');
      await user.click(screen.getByRole('button', { name: /save companion or responsible person/i }));
      expect(screen.queryByRole('textbox', { name: /first name/i })).not.toBeInTheDocument();

      // A guardian must be an adult, so the form opens again to correct the age.
      await user.selectOptions(getRelationshipSelect(), guardianType);

      expect(screen.getByRole('spinbutton', { name: /approximate age/i })).toBeInvalid();
      expect(screen.getByRole('textbox', { name: /first name/i })).toHaveValue('Rosa');
      expect(formValues.relationships[0].newPerson).toBeUndefined();
    });

    it('leaves the last word to whoever unmarks the responsible person', async () => {
      const user = userEvent.setup();
      const mother: RelationshipValue = {
        action: 'ADD',
        relatedPersonAge: 30,
        relatedPersonName: 'Rosa Quispe',
        relatedPersonUuid: 'synthetic-mother',
        relation: 'Mother',
        relationshipType: motherType,
      };
      renderForm({ ...newborn, relationships: [mother] });

      const responsible = await screen.findByRole('checkbox', { name: /Rosa Quispe/ });
      await waitFor(() => expect(responsible).toBeChecked());

      await user.click(responsible);
      expect(responsible).not.toBeChecked();
      expect(formValues.relationships[0].isCompanion).toBe(false);
    });

    it('explains why a young relative cannot be the responsible person and unmarks them', async () => {
      renderForm({
        ...newborn,
        relationships: [
          {
            action: 'ADD',
            isCompanion: true,
            relatedPersonAge: 12,
            relatedPersonName: 'Luis Quispe',
            relatedPersonUuid: 'synthetic-brother',
            relationshipType: siblingType,
          },
        ],
      });

      const brother = await screen.findByRole('checkbox', { name: /Luis Quispe/ });
      await waitFor(() => expect(brother).not.toBeChecked());
      expect(brother).toBeDisabled();
      expect(screen.getByText('Responsible person must be an adult')).toBeInTheDocument();
    });

    it('takes the document that found nobody to the new person', async () => {
      const user = userEvent.setup();
      mockFetchPerson.mockResolvedValue([]);
      renderForm(newborn, [dniType]);

      await user.type(await screen.findByRole('searchbox', { name: 'Full name or document number' }), '45678912');
      expect(await screen.findByText('Nobody registered matches this search.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Register new person' }));

      expect(screen.getByRole('textbox', { name: /document number/i })).toHaveValue('45678912');
      expect(screen.getByRole('textbox', { name: /first name/i })).toHaveFocus();
    });

    it('requires the document of a parent, or to say that there is none', async () => {
      const user = userEvent.setup();
      mockFetchPerson.mockResolvedValue([]);
      renderForm(newborn, [dniType]);

      await user.selectOptions(await screen.findByRole('combobox', { name: /relationship/i }), motherType);
      await user.click(screen.getByRole('tab', { name: /register new person/i }));
      await fillNewPerson(user, '30');
      await user.click(screen.getByRole('button', { name: /save companion or responsible person/i }));

      expect(screen.getByRole('textbox', { name: 'Document number' })).toBeInvalid();
      expect(formValues.relationships[0].newPerson).toBeUndefined();

      await user.selectOptions(
        screen.getByRole('combobox', { name: 'Document type' }),
        documentTypeConceptUuids.undocumented,
      );

      expect(screen.queryByRole('textbox', { name: /document number/i })).not.toBeInTheDocument();
      expect(formValues.relationships[0].newPerson).toMatchObject({
        documentTypeConceptUuid: documentTypeConceptUuids.undocumented,
      });
    });

    it('does not take the document of the patient as the one of their mother', async () => {
      const user = userEvent.setup();
      mockFetchPerson.mockResolvedValue([]);
      const identifiers = { dni: { identifierValue: '45678912' } } as unknown as FormValues['identifiers'];
      renderForm({ ...newborn, identifiers }, [dniType]);

      await user.click(await screen.findByRole('tab', { name: /register new person/i }));
      await user.type(screen.getByRole('textbox', { name: /document number/i }), '45678912');
      await user.tab();

      expect(screen.getByRole('textbox', { name: /document number/i })).toBeInvalid();
      expect(screen.getByText('responsibleDocumentIsFromPatient')).toBeInTheDocument();
    });

    it('offers the person already registered with the document instead of creating them again', async () => {
      const user = userEvent.setup();
      mockFetchPerson.mockResolvedValue([
        { uuid: 'other-person', display: 'Rosa Quispe', age: 50, documentNumber: '99999999' },
        {
          uuid: 'registered-mother',
          display: 'ROSA QUISPE',
          age: 30,
          documentNumber: '45678912',
          documentTypeConceptUuid: documentTypeConceptUuids.dni,
        },
      ]);
      renderForm(newborn, [dniType]);

      await user.selectOptions(await screen.findByRole('combobox', { name: /relationship/i }), motherType);
      await user.click(screen.getByRole('tab', { name: /register new person/i }));
      await user.type(screen.getByRole('textbox', { name: 'Document number' }), '45678912');
      await user.click(await screen.findByRole('button', { name: 'Use this person' }));

      expect(formValues.relationships[0]).toMatchObject({ relatedPersonUuid: 'registered-mother' });
      expect(await screen.findByRole('checkbox', { name: /Rosa Quispe.*Mother/ })).toBeChecked();

      await user.click(screen.getByRole('button', { name: 'Choose another person' }));
      expect(screen.getByRole('searchbox', { name: 'Full name or document number' })).toHaveFocus();
      expect(formValues.relationships[0].relatedPersonUuid).toBe('');
    });

    it('asks who comes with an unidentified adult, unless nobody or an authority brought them', async () => {
      const attributes = { [unidentifiedMarker]: 'true' };
      renderForm({ attributes, birthdateEstimated: true, yearsEstimated: 40, relationships: [] });

      expect(await screen.findByRole('combobox', { name: /relationship/i })).toBeInTheDocument();

      cleanup();
      renderForm({
        attributes: { ...attributes, [admissionInformantAttributeTypeUuid]: impersonalInformantConceptUuids.nobody },
        birthdateEstimated: true,
        yearsEstimated: 40,
        relationships: [],
      });

      expect(screen.getByRole('button', { name: /add family link/i })).toBeEnabled();
      expect(screen.queryByRole('combobox', { name: /relationship/i })).not.toBeInTheDocument();
    });
  });
});
