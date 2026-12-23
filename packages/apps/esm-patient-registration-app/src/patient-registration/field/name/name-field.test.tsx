import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, Formik } from 'formik';

import { esmPatientRegistrationSchema, type RegistrationConfig } from '../../../config-schema';
import { type Resources, ResourcesContext } from '../../../offline.resources';
import {
  admissionIdentificationStatusAttributeTypeUuid,
  admissionIdentificationStatusConceptUuids,
  documentTypeConceptUuids,
  personDocumentTypeAttributeTypeUuid,
} from '../../identity/identity-documents';
import type { FormValues } from '../../patient-registration.types';
import { PatientRegistrationContext, type PatientRegistrationContextProps } from '../../patient-registration-context';
import { createInitialFormValues } from '../../patient-registration-hooks';
import { peruDniPatientIdentifierTypeUuid } from '../../peru-registration-config';
import { initializeIdentifier } from '../id/identifier-utils';
import { NameField } from './name-field.component';

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);

const dniType = {
  uuid: peruDniPatientIdentifierTypeUuid,
  name: 'DNI',
  fieldName: 'dni',
  format: '',
  identifierSources: [],
  isPrimary: false,
  required: false,
  uniquenessBehavior: 'UNIQUE' as const,
};

function renderNameField(identifierValue = '') {
  const initialFormValues: FormValues = {
    ...createInitialFormValues(),
    identifiers: { dni: initializeIdentifier(dniType, { identifierValue }) },
  };
  let currentValues = initialFormValues;

  render(
    <ResourcesContext.Provider value={{ identifierTypes: [dniType] } as unknown as Resources}>
      <Formik initialValues={initialFormValues} onSubmit={vi.fn()}>
        {({ setFieldTouched, setFieldValue, values }) => {
          currentValues = values;
          const context = { initialFormValues, setFieldTouched, setFieldValue, values };

          return (
            <Form>
              <PatientRegistrationContext.Provider value={context as unknown as PatientRegistrationContextProps}>
                <NameField />
              </PatientRegistrationContext.Provider>
            </Form>
          );
        }}
      </Formik>
    </ResourcesContext.Provider>,
  );

  return { getValues: () => currentValues };
}

describe('NameField', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(esmPatientRegistrationSchema));
  });

  it('marks the patient as unidentified the way sihsalus-content expects, without asking for a document', async () => {
    const { getValues } = renderNameField();

    fireEvent.click(screen.getByRole('tab', { name: 'No' }));

    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'First Name' })).not.toBeInTheDocument());
    expect(getValues()).toMatchObject({ givenName: 'DESCONOCIDO', middleName: '' });
    expect(getValues().identifiers).toEqual({});
    expect(getValues().attributes).toMatchObject({
      [admissionIdentificationStatusAttributeTypeUuid]: admissionIdentificationStatusConceptUuids.pending,
      [personDocumentTypeAttributeTypeUuid]: documentTypeConceptUuids.undocumented,
    });
    expect(screen.getByRole('link', { name: 'Record the responsible person or institution' })).toBeInTheDocument();
  });

  it('gives back the typed names and the document when "No" was tapped by mistake', async () => {
    const user = userEvent.setup();
    const { getValues } = renderNameField();
    await user.type(screen.getByRole('textbox', { name: 'First Name' }), 'Rosa');
    await user.type(screen.getByRole('textbox', { name: 'Family Name' }), 'Quispe');

    fireEvent.click(screen.getByRole('tab', { name: 'No' }));
    await waitFor(() => expect(getValues().givenName).toBe('DESCONOCIDO'));
    fireEvent.click(screen.getByRole('tab', { name: 'Yes' }));

    expect(await screen.findByRole('textbox', { name: 'First Name' })).toHaveValue('Rosa');
    expect(screen.getByRole('textbox', { name: 'Family Name' })).toHaveValue('Quispe');
    expect(getValues().identifiers.dni.identifierTypeUuid).toBe(peruDniPatientIdentifierTypeUuid);
    expect(Object.values(getValues().attributes ?? {}).filter(Boolean)).toEqual([]);
  });

  it('keeps a document number that was already typed for an unidentified patient', async () => {
    const { getValues } = renderNameField('12345678');

    fireEvent.click(screen.getByRole('tab', { name: 'No' }));

    await waitFor(() => expect(getValues().givenName).toBe('DESCONOCIDO'));
    expect(getValues().identifiers.dni.identifierValue).toBe('12345678');
    expect(getValues().attributes).toEqual({
      [admissionIdentificationStatusAttributeTypeUuid]: admissionIdentificationStatusConceptUuids.pending,
    });
  });
});
