import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import dayjs from 'dayjs';

import { esmPatientRegistrationSchema, type RegistrationConfig } from '../../config-schema';
import type { FormValues } from '../patient-registration.types';
import { PatientRegistrationContext, type PatientRegistrationContextProps } from '../patient-registration-context';
import { getEffectiveRegistrationConfig } from '../peru-registration-config';
import { FiliationSection } from './filiation-section.component';

vi.mock('../field/field.component', () => ({
  Field: ({ name }: { name: string }) => <p>{name}</p>,
}));

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const config = getDefaultsFromConfigSchema(esmPatientRegistrationSchema) as RegistrationConfig;
const sectionDefinition = getEffectiveRegistrationConfig(config).sectionDefinitions.find(
  ({ id }) => id === 'filiation',
);
const religionAttributeTypeUuid = getEffectiveRegistrationConfig(config).fieldDefinitions.find(
  ({ id }) => id === 'religion',
)?.uuid;

function renderSection(values: Partial<FormValues>) {
  render(
    <PatientRegistrationContext.Provider value={{ values } as PatientRegistrationContextProps}>
      <FiliationSection sectionDefinition={sectionDefinition} />
    </PatientRegistrationContext.Provider>,
  );
}

describe('FiliationSection', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue(config);
  });

  it('folds what NTS 139 does not ask for a child', () => {
    renderSection({ birthdate: dayjs().subtract(11, 'years').toDate() });

    expect(screen.getByText('ethnicity')).toBeVisible();
    expect(screen.getByText('Marital status, occupation and religion')).toBeVisible();
    for (const field of ['civilStatus', 'occupation', 'religion']) {
      expect(screen.getByText(field)).not.toBeVisible();
    }
  });

  it('never folds recorded data', () => {
    renderSection({
      attributes: { [religionAttributeTypeUuid]: 'catholic-concept' },
      birthdate: dayjs().subtract(3, 'years').toDate(),
    });

    expect(screen.getByText('religion')).toBeVisible();
  });

  it.each([
    ['from the age of 12', dayjs().subtract(12, 'years').toDate()],
    ['while the birth date is not known', null],
  ])('shows every field %s', (_case, birthdate) => {
    renderSection({ birthdate });

    expect(screen.queryByText('Marital status, occupation and religion')).not.toBeInTheDocument();
    expect(sectionDefinition.fields.every((field) => screen.getByText(field))).toBe(true);
  });
});
