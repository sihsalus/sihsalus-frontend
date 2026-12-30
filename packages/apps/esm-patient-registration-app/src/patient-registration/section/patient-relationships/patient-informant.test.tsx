import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { esmPatientRegistrationSchema, type RegistrationConfig } from '../../../config-schema';
import {
  admissionInformantAttributeTypeUuid,
  impersonalInformantConceptUuids,
} from '../../identity/identity-documents';
import type { FormValues, PatientIdentifierType } from '../../patient-registration.types';
import { PatientRegistrationContext, type PatientRegistrationContextProps } from '../../patient-registration-context';
import { getEffectiveRegistrationConfig, peruDniPatientIdentifierTypeUuid } from '../../peru-registration-config';
import { getUnidentifiedPatientMarker } from '../../validation/patient-registration-validation';
import { PatientInformant } from './patient-informant.component';

const config = getDefaultsFromConfigSchema(esmPatientRegistrationSchema) as RegistrationConfig;
const marker = getUnidentifiedPatientMarker(getEffectiveRegistrationConfig(config));
const unidentified = { [marker.attributeTypeUuid]: marker.value };
const dniType = { uuid: peruDniPatientIdentifierTypeUuid, fieldName: 'dni', name: 'DNI' } as PatientIdentifierType;
const setFieldValue = vi.fn();

function renderInformant(attributes: FormValues['attributes'], identifierTypes = [dniType]) {
  render(
    <PatientRegistrationContext.Provider
      value={{ identifierTypes, setFieldValue, values: { attributes } } as unknown as PatientRegistrationContextProps}
    >
      <PatientInformant />
    </PatientRegistrationContext.Provider>,
  );
}

describe('PatientInformant', () => {
  beforeEach(() => {
    vi.mocked(useConfig<RegistrationConfig>).mockReturnValue(config);
  });

  it('records who brought an unidentified patient without a relative', async () => {
    const user = userEvent.setup();
    renderInformant(unidentified);

    const informant = screen.getByRole('combobox', { name: 'Who brought the patient?' });
    expect(informant).toHaveDisplayValue('A relative or companion (add them below)');
    await user.selectOptions(informant, 'Nobody, arrived alone');

    expect(setFieldValue).toHaveBeenCalledWith(
      `attributes.${admissionInformantAttributeTypeUuid}`,
      impersonalInformantConceptUuids.nobody,
    );
  });

  it('warns that the alert stays until a person is registered', () => {
    renderInformant({
      ...unidentified,
      [admissionInformantAttributeTypeUuid]: impersonalInformantConceptUuids.police,
    });

    expect(screen.getByRole('combobox')).toHaveDisplayValue('National Police (PNP)');
    expect(screen.getByText(/alert stays until a person is registered/)).toBeInTheDocument();
  });

  it('shows the relatives recorded in Emergency as a relative', () => {
    renderInformant({ ...unidentified, [admissionInformantAttributeTypeUuid]: 'mother-or-father-concept' });

    expect(screen.getByRole('combobox')).toHaveDisplayValue('A relative or companion (add them below)');
  });

  it.each([
    ['the name is known', {}, [dniType]],
    ['the server does not have the Peruvian data', unidentified, []],
  ])('does not ask when %s', (_case, attributes, identifierTypes) => {
    renderInformant(attributes, identifierTypes);

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
